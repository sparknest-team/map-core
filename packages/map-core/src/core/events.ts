/**
 * 一等公民强类型事件发射器（内建于 MapInstance 与所有 OverlayHandle）。
 * - `on()` 返回幂等 `Unsubscribe` 函数，并支持 `AbortSignal` 自动随组件卸载清理；
 * - 同一 `(event, listener)` 自动去重；
 * - `once()` 返回 Promise，支持 `timeoutMs` 与 `signal`；
 * - `destroy()` 幂等清理全部监听并拒绝未决 `once()`。
 */
import { createAbortError, MapError } from './errors'

export type Unsubscribe = () => void

export interface EventListenerOptions {
  signal?: AbortSignal
}

export interface OnceOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

type AnyListener = (payload: any) => void

export class TypedEventEmitter<TMap extends Record<string, any>> {
  private readonly bindings = new Map<keyof TMap, Map<AnyListener, () => void>>()
  private readonly pendingOnces = new Set<(reason: Error) => void>()
  private destroyed = false

  public on<K extends keyof TMap>(
    event: K,
    listener: (payload: TMap[K]) => void,
    options?: EventListenerOptions,
  ): Unsubscribe {
    this.assertAlive()
    if (options?.signal?.aborted) {
      return () => {}
    }

    let eventMap = this.bindings.get(event)
    if (!eventMap) {
      eventMap = new Map()
      this.bindings.set(event, eventMap)
    }

    if (!eventMap.has(listener as AnyListener)) {
      let detachAbort = () => {}
      if (options?.signal) {
        const onAbort = () => {
          this.off(event, listener)
        }
        options.signal.addEventListener('abort', onAbort, { once: true })
        detachAbort = () => {
          options.signal?.removeEventListener('abort', onAbort)
        }
      }
      eventMap.set(listener as AnyListener, detachAbort)
    }

    return () => {
      this.off(event, listener)
    }
  }

  public off<K extends keyof TMap>(event: K, listener: (payload: TMap[K]) => void): void {
    const eventMap = this.bindings.get(event)
    if (!eventMap) return
    const detachAbort = eventMap.get(listener as AnyListener)
    if (!detachAbort) return
    eventMap.delete(listener as AnyListener)
    detachAbort()
    if (eventMap.size === 0) {
      this.bindings.delete(event)
    }
  }

  public once<K extends keyof TMap>(event: K, options?: OnceOptions): Promise<TMap[K]> {
    this.assertAlive()
    const signal = options?.signal
    if (signal?.aborted) {
      return Promise.reject(createAbortError(`once("${String(event)}") was aborted`))
    }

    return new Promise<TMap[K]>((resolve, reject) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      let unsub: Unsubscribe | undefined

      const cleanup = () => {
        if (timer !== undefined) {
          clearTimeout(timer)
          timer = undefined
        }
        if (signal) {
          signal.removeEventListener('abort', onAbort)
        }
        this.pendingOnces.delete(rejectPending)
        unsub?.()
      }

      const rejectPending = (reason: Error) => {
        if (settled) return
        settled = true
        cleanup()
        reject(reason)
      }

      const onAbort = () => {
        rejectPending(createAbortError(`once("${String(event)}") was aborted`))
      }

      const listener = (payload: TMap[K]) => {
        if (settled) return
        settled = true
        cleanup()
        resolve(payload)
      }

      this.pendingOnces.add(rejectPending)
      unsub = this.on(event, listener)

      if (signal) {
        signal.addEventListener('abort', onAbort, { once: true })
      }
      if (typeof options?.timeoutMs === 'number') {
        timer = setTimeout(() => {
          rejectPending(
            new MapError(
              'TIMEOUT',
              `once("${String(event)}") timed out after ${options.timeoutMs}ms`,
              { retriable: true },
            ),
          )
        }, options.timeoutMs)
      }
    })
  }

  public emit<K extends keyof TMap>(event: K, payload: TMap[K]): void {
    if (this.destroyed) return
    const eventMap = this.bindings.get(event)
    if (!eventMap || eventMap.size === 0) return
    const snapshot = Array.from(eventMap.keys())
    for (const listener of snapshot) {
      if (this.destroyed) break
      listener(payload)
    }
  }

  public destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const eventMap of this.bindings.values()) {
      for (const detachAbort of eventMap.values()) {
        detachAbort()
      }
      eventMap.clear()
    }
    this.bindings.clear()
    const err = new MapError('DISPOSED', 'event target has been destroyed')
    for (const rejectPending of Array.from(this.pendingOnces)) {
      rejectPending(err)
    }
    this.pendingOnces.clear()
  }

  public isDestroyed(): boolean {
    return this.destroyed
  }

  private assertAlive(): void {
    if (this.destroyed) {
      throw new MapError('DISPOSED', 'event target has been destroyed')
    }
  }
}
