/**
 * 统一纯 JS 球面插值轨迹动画器（跨 5 家厂商 + 自定义 DOM Marker 100% 行为一致）。
 *
 * 彻底告别各厂商原生 `moveAlong` 参数割裂、Google 抛 `not supported` 以及 DOM Marker 无法运动的问题。
 * 每帧通过球面距离累计与方位角计算插值坐标，统一调用 `marker.update({ position, angle })`。
 */
import { createAbortError } from './errors'
import {
  computeBearing,
  computeDistance,
  normalizeLngLat,
  type LngLat,
  type LngLatInput,
} from './geo'
import type { MarkerHandle } from './types'

export interface MarkerAnimationProgress {
  readonly position: LngLat
  readonly angle: number
  /** 归一化进度 `[0, 1]` */
  readonly progress: number
  readonly passedPath: readonly LngLat[]
}

export interface MarkerAnimationOptions {
  /** 移动速度（米/秒），若同时传入 `durationMs` 则以 `durationMs` 为准 */
  speedMetersPerSec?: number
  /** 总动画时长（ms） */
  durationMs?: number
  /** 是否根据行进方向自动旋转 Marker 角度，默认 false */
  autoRotation?: boolean
  /** 是否循环播放，默认 false */
  loop?: boolean
  /** 支持通过 AbortSignal 取消动画 */
  signal?: AbortSignal
  /** 每帧进度回调 */
  onProgress?: (info: MarkerAnimationProgress) => void
}

export interface MarkerAnimationHandle {
  pause(): void
  resume(): void
  stop(): void
  readonly finished: Promise<void>
}

function scheduleFrame(cb: (now: number) => void): () => void {
  if (typeof requestAnimationFrame === 'function' && typeof cancelAnimationFrame === 'function') {
    const id = requestAnimationFrame(cb)
    return () => cancelAnimationFrame(id)
  }
  const timer = setTimeout(() => cb(Date.now()), 16)
  return () => clearTimeout(timer)
}

function getNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now()
}

export function animateMarker(
  marker: MarkerHandle,
  rawPath: readonly LngLatInput[],
  options: MarkerAnimationOptions = {},
): MarkerAnimationHandle {
  const path = rawPath.map((pt) => normalizeLngLat(pt))
  if (path.length === 0) {
    return {
      pause() {},
      resume() {},
      stop() {},
      finished: Promise.resolve(),
    }
  }
  if (path.length === 1) {
    marker.update({ position: path[0] })
    options.onProgress?.({
      position: path[0],
      angle: 0,
      progress: 1,
      passedPath: [path[0]],
    })
    return {
      pause() {},
      resume() {},
      stop() {},
      finished: Promise.resolve(),
    }
  }

  // 预计算每段累计距离与航向角
  const cumulative: number[] = [0]
  const bearings: number[] = []
  let totalDistance = 0
  for (let i = 1; i < path.length; i++) {
    const dist = computeDistance(path[i - 1], path[i])
    totalDistance += dist
    cumulative.push(totalDistance)
    bearings.push(computeBearing(path[i - 1], path[i]))
  }

  const speed =
    typeof options.speedMetersPerSec === 'number' && options.speedMetersPerSec > 0
      ? options.speedMetersPerSec
      : 50
  const durationMs =
    typeof options.durationMs === 'number' && options.durationMs > 0
      ? options.durationMs
      : totalDistance > 0
        ? (totalDistance / speed) * 1000
        : 0

  let cancelScheduled: (() => void) | undefined
  let paused = false
  let stopped = false
  let elapsedMs = 0
  let lastTick = getNow()

  let resolveFinished!: () => void
  let rejectFinished!: (err: unknown) => void
  const finished = new Promise<void>((resolve, reject) => {
    resolveFinished = resolve
    rejectFinished = reject
  })

  const cleanupSignal = () => {
    if (options.signal) {
      options.signal.removeEventListener('abort', onAbort)
    }
  }

  const finish = () => {
    if (stopped) return
    stopped = true
    cancelScheduled?.()
    cancelScheduled = undefined
    cleanupSignal()
    resolveFinished()
  }

  const abort = () => {
    if (stopped) return
    stopped = true
    cancelScheduled?.()
    cancelScheduled = undefined
    cleanupSignal()
    rejectFinished(createAbortError('Marker animation aborted'))
  }

  const onAbort = () => abort()

  if (options.signal?.aborted) {
    abort()
    return { pause() {}, resume() {}, stop() {}, finished }
  }
  if (options.signal) {
    options.signal.addEventListener('abort', onAbort, { once: true })
  }

  const sampleAt = (progress: number): MarkerAnimationProgress => {
    if (progress <= 0 || totalDistance <= 0) {
      const angle = bearings[0] ?? 0
      return { position: path[0], angle, progress: 0, passedPath: [path[0]] }
    }
    if (progress >= 1) {
      const lastAngle = bearings[bearings.length - 1] ?? 0
      return { position: path[path.length - 1], angle: lastAngle, progress: 1, passedPath: [...path] }
    }
    const targetDist = totalDistance * progress
    let segIdx = 0
    while (segIdx < cumulative.length - 2 && cumulative[segIdx + 1] < targetDist) {
      segIdx++
    }
    const segStart = cumulative[segIdx]
    const segEnd = cumulative[segIdx + 1]
    const segLen = segEnd - segStart
    const t = segLen > 0 ? (targetDist - segStart) / segLen : 0
    const a = path[segIdx]
    const b = path[segIdx + 1]
    const position: LngLat = {
      lng: a.lng + (b.lng - a.lng) * t,
      lat: a.lat + (b.lat - a.lat) * t,
    }
    const passedPath = [...path.slice(0, segIdx + 1), position]
    return {
      position,
      angle: bearings[segIdx] ?? 0,
      progress,
      passedPath,
    }
  }

  const applySample = (sample: MarkerAnimationProgress) => {
    if (options.autoRotation) {
      marker.update({ position: sample.position, angle: sample.angle })
    } else {
      marker.update({ position: sample.position })
    }
    options.onProgress?.(sample)
  }

  if (durationMs <= 0) {
    applySample(sampleAt(1))
    finish()
    return {
      pause() {},
      resume() {},
      stop() {
        finish()
      },
      finished,
    }
  }

  const tick = (now: number) => {
    if (stopped || paused) return
    const delta = Math.max(0, now - lastTick)
    lastTick = now
    elapsedMs += delta

    let progress = elapsedMs / durationMs
    if (progress >= 1) {
      if (options.loop) {
        elapsedMs %= durationMs
        progress = elapsedMs / durationMs
      } else {
        applySample(sampleAt(1))
        finish()
        return
      }
    }

    applySample(sampleAt(progress))
    cancelScheduled = scheduleFrame(tick)
  }

  applySample(sampleAt(0))
  lastTick = getNow()
  cancelScheduled = scheduleFrame(tick)

  return {
    pause() {
      if (stopped || paused) return
      paused = true
      cancelScheduled?.()
      cancelScheduled = undefined
    },
    resume() {
      if (stopped || !paused) return
      paused = false
      lastTick = getNow()
      cancelScheduled = scheduleFrame(tick)
    },
    stop() {
      finish()
    },
    finished,
  }
}
