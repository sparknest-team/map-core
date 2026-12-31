/**
 * Glass Pill 地图控件插件（`@sparknest/map-core/controls`）。
 *
 * 零外部 CSS 引入，挂载时按需单次注入中立 CSS 变量样式，
 * 仅依赖标准 `MapInstance` 公共 API（不侵入任何厂商 Driver）。
 */
import type { LocateResult, MapError, MapInstance, MapPlugin } from '../index'
import { ensureControlsStyle } from './style'

export type MapControlPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
export type MapControlTheme = 'auto' | 'light' | 'dark'

export interface MapLocateControlOptions {
  enabled?: boolean
  position?: MapControlPosition
  timeoutMs?: number
  enableHighAccuracy?: boolean
  maximumAge?: number
  onSuccess?: (result: LocateResult) => void
  onError?: (error: MapError) => void
}

export interface MapZoomControlOptions {
  enabled?: boolean
  position?: MapControlPosition
  step?: number
  minZoom?: number
  maxZoom?: number
}

export interface MapScaleControlOptions {
  enabled?: boolean
  position?: MapControlPosition
}

export interface MapFullscreenControlOptions {
  enabled?: boolean
  position?: MapControlPosition
}

export interface ControlsPluginOptions {
  /** 明暗皮肤模式，默认 `'auto'` */
  theme?: MapControlTheme
  /** 四角安全边距 [x, y]（px），默认 `[14, 24]` */
  offset?: number | readonly [number, number]
  /** 是否全部禁用（便于 UI 组件响应式切换） */
  enabled?: boolean
  /** 定位控件，默认开启 */
  locate?: boolean | MapLocateControlOptions
  /** 缩放控件，默认开启 */
  zoom?: boolean | MapZoomControlOptions
  /** 比例尺控件，默认关闭 */
  scale?: boolean | MapScaleControlOptions
  /** 全屏控件，默认关闭 */
  fullscreen?: boolean | MapFullscreenControlOptions
  /** CSP nonce */
  nonce?: string
}

export interface ControlsPlugin extends MapPlugin {
  /** 运行时动态更新控件配置（如 disabled / readonly 切换），无需重建地图实例 */
  update(next: boolean | ControlsPluginOptions): void
}

interface ResolvedControls {
  theme: MapControlTheme
  offsetX: number
  offsetY: number
  offsetBottom: number
  nonce?: string
  locate: Required<Omit<MapLocateControlOptions, 'onSuccess' | 'onError'>> & {
    onSuccess?: (result: LocateResult) => void
    onError?: (error: MapError) => void
  }
  zoom: Required<MapZoomControlOptions>
  scale: Required<MapScaleControlOptions>
  fullscreen: Required<MapFullscreenControlOptions>
}

const POSITIONS: readonly MapControlPosition[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]

const SCALE_STEPS = [
  5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000,
  1000000, 2000000, 5000000,
]

const STOP_EVENTS = [
  'click',
  'dblclick',
  'mousedown',
  'mouseup',
  'mousemove',
  'pointerdown',
  'pointerup',
  'pointermove',
  'touchstart',
  'touchend',
  'touchmove',
  'wheel',
  'contextmenu',
] as const

const LOCATE_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>'
const LOCATE_SPINNER_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>'
const ZOOM_IN_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>'
const ZOOM_OUT_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>'
const FULLSCREEN_ENTER_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>'
const FULLSCREEN_EXIT_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>'

function normalizeConfig(input?: boolean | ControlsPluginOptions): ResolvedControls {
  const allOff = input === false || (typeof input === 'object' && input?.enabled === false)
  const cfg: ControlsPluginOptions = typeof input === 'object' && input !== null ? input : {}

  let offsetX = 14
  let offsetY = 14
  let offsetBottom = 24
  if (typeof cfg.offset === 'number' && Number.isFinite(cfg.offset)) {
    offsetX = cfg.offset
    offsetY = cfg.offset
    offsetBottom = cfg.offset
  } else if (Array.isArray(cfg.offset) && cfg.offset.length >= 2) {
    offsetX = cfg.offset[0]
    offsetY = cfg.offset[1]
    offsetBottom = cfg.offset[1]
  }

  const locateRaw = typeof cfg.locate === 'object' && cfg.locate !== null ? cfg.locate : undefined
  const zoomRaw = typeof cfg.zoom === 'object' && cfg.zoom !== null ? cfg.zoom : undefined
  const scaleRaw = typeof cfg.scale === 'object' && cfg.scale !== null ? cfg.scale : undefined
  const fsRaw = typeof cfg.fullscreen === 'object' && cfg.fullscreen !== null ? cfg.fullscreen : undefined

  return {
    theme: cfg.theme ?? 'auto',
    offsetX,
    offsetY,
    offsetBottom,
    nonce: cfg.nonce,
    locate: {
      enabled: allOff
        ? false
        : typeof cfg.locate === 'boolean'
          ? cfg.locate
          : (locateRaw?.enabled ?? true),
      position: locateRaw?.position ?? 'bottom-right',
      timeoutMs: locateRaw?.timeoutMs ?? 10_000,
      enableHighAccuracy: locateRaw?.enableHighAccuracy ?? true,
      maximumAge: locateRaw?.maximumAge ?? 30_000,
      onSuccess: locateRaw?.onSuccess,
      onError: locateRaw?.onError,
    },
    zoom: {
      enabled: allOff
        ? false
        : typeof cfg.zoom === 'boolean'
          ? cfg.zoom
          : (zoomRaw?.enabled ?? true),
      position: zoomRaw?.position ?? 'bottom-right',
      step: zoomRaw?.step && zoomRaw.step > 0 ? zoomRaw.step : 1,
      minZoom: zoomRaw?.minZoom ?? 3,
      maxZoom: zoomRaw?.maxZoom ?? 20,
    },
    scale: {
      enabled: allOff
        ? false
        : typeof cfg.scale === 'boolean'
          ? cfg.scale
          : (scaleRaw?.enabled ?? false),
      position: scaleRaw?.position ?? 'bottom-left',
    },
    fullscreen: {
      enabled: allOff
        ? false
        : typeof cfg.fullscreen === 'boolean'
          ? cfg.fullscreen
          : (fsRaw?.enabled ?? false),
      position: fsRaw?.position ?? 'top-right',
    },
  }
}

function stopMapPropagation(el: HTMLElement): void {
  const stop = (ev: Event) => ev.stopPropagation()
  for (const name of STOP_EVENTS) {
    el.addEventListener(name, stop)
  }
}

export function controls(initialOptions?: boolean | ControlsPluginOptions): ControlsPlugin {
  let resolved = normalizeConfig(initialOptions)
  let mountedMap: MapInstance | undefined
  let rootEl: HTMLDivElement | undefined
  let zoomInBtn: HTMLButtonElement | undefined
  let zoomOutBtn: HTMLButtonElement | undefined
  let locateSurface: HTMLDivElement | undefined
  let locateBtn: HTMLButtonElement | undefined
  let scaleLabelEl: HTMLSpanElement | undefined
  let scaleBarEl: HTMLDivElement | undefined
  let fullscreenBtn: HTMLButtonElement | undefined
  let locating = false
  let errorTimer: ReturnType<typeof setTimeout> | undefined
  let unsubs: Array<() => void> = []

  const syncZoomState = (overrideZoom?: number) => {
    if (!mountedMap || !zoomInBtn || !zoomOutBtn) return
    const zoom = overrideZoom ?? mountedMap.getCamera().zoom
    zoomInBtn.disabled = zoom >= resolved.zoom.maxZoom
    zoomOutBtn.disabled = zoom <= resolved.zoom.minZoom
  }

  const syncScaleState = (overrideZoom?: number) => {
    if (!mountedMap || !scaleLabelEl || !scaleBarEl) return
    const cam = mountedMap.getCamera()
    const zoom = overrideZoom ?? cam.zoom
    const lat = Math.max(-85, Math.min(85, cam.center.lat))
    const metersPerPx = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
    if (!Number.isFinite(metersPerPx) || metersPerPx <= 0) return

    const targetMeters = metersPerPx * 76
    let niceMeters = SCALE_STEPS[0]
    for (const step of SCALE_STEPS) {
      if (step <= targetMeters * 1.25) niceMeters = step
    }
    const widthPx = Math.max(44, Math.min(104, Math.round(niceMeters / metersPerPx)))
    scaleLabelEl.textContent = niceMeters >= 1000 ? `${niceMeters / 1000} km` : `${niceMeters} m`
    scaleBarEl.style.width = `${widthPx}px`
  }

  const syncFullscreenButton = () => {
    if (!mountedMap || !fullscreenBtn) return
    const active = mountedMap.isFullscreen()
    fullscreenBtn.innerHTML = active ? FULLSCREEN_EXIT_SVG : FULLSCREEN_ENTER_SVG
    fullscreenBtn.setAttribute('aria-pressed', String(active))
  }

  const setLocateVisual = (state: 'idle' | 'busy' | 'error') => {
    locating = state === 'busy'
    if (errorTimer) {
      clearTimeout(errorTimer)
      errorTimer = undefined
    }
    if (locateSurface) locateSurface.dataset.state = state
    if (locateBtn) {
      locateBtn.disabled = locating
      locateBtn.innerHTML = locating ? LOCATE_SPINNER_SVG : LOCATE_ICON_SVG
    }
    if (state === 'error') {
      errorTimer = setTimeout(() => {
        if (locateSurface) locateSurface.dataset.state = 'idle'
      }, 1500)
    }
  }

  const unmountDom = () => {
    if (errorTimer) {
      clearTimeout(errorTimer)
      errorTimer = undefined
    }
    rootEl?.remove()
    rootEl = undefined
    zoomInBtn = undefined
    zoomOutBtn = undefined
    locateSurface = undefined
    locateBtn = undefined
    scaleLabelEl = undefined
    scaleBarEl = undefined
    fullscreenBtn = undefined
  }

  const render = () => {
    unmountDom()
    if (!mountedMap || typeof document === 'undefined') return
    const map = mountedMap
    const anyEnabled =
      resolved.locate.enabled ||
      resolved.zoom.enabled ||
      resolved.scale.enabled ||
      resolved.fullscreen.enabled
    if (!anyEnabled) return

    ensureControlsStyle(resolved.nonce)

    const root = document.createElement('div')
    root.className = 'sparknest-map-controls'
    root.dataset.theme = resolved.theme

    const slots = new Map<MapControlPosition, HTMLDivElement>()
    const getSlot = (pos: MapControlPosition) => {
      let slot = slots.get(pos)
      if (!slot) {
        slot = document.createElement('div')
        slot.className = 'sparknest-map-control-slot'
        slot.dataset.position = pos
        if (pos.startsWith('top')) slot.style.top = `${resolved.offsetY}px`
        else slot.style.bottom = `${resolved.offsetBottom}px`
        if (pos.endsWith('left')) slot.style.left = `${resolved.offsetX}px`
        else slot.style.right = `${resolved.offsetX}px`
        root.appendChild(slot)
        slots.set(pos, slot)
      }
      return slot
    }

    if (resolved.fullscreen.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-fullscreen'
      stopMapPropagation(surface)

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sparknest-map-control-button'
      btn.setAttribute('aria-label', 'Toggle fullscreen')
      btn.addEventListener('click', () => {
        void map.setFullscreen(!map.isFullscreen())
      })
      surface.appendChild(btn)
      fullscreenBtn = btn
      syncFullscreenButton()
      getSlot(resolved.fullscreen.position).appendChild(surface)
    }

    if (resolved.locate.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-locate'
      surface.dataset.state = locating ? 'busy' : 'idle'
      stopMapPropagation(surface)

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sparknest-map-control-button'
      btn.setAttribute('aria-label', 'Locate current position')
      btn.innerHTML = locating ? LOCATE_SPINNER_SVG : LOCATE_ICON_SVG
      btn.disabled = locating
      btn.addEventListener('click', () => {
        if (locating) return
        setLocateVisual('busy')
        void map
          .locate({
            timeoutMs: resolved.locate.timeoutMs,
            enableHighAccuracy: resolved.locate.enableHighAccuracy,
            maximumAge: resolved.locate.maximumAge,
          })
          .then(
            (res) => {
              setLocateVisual('idle')
              resolved.locate.onSuccess?.(res)
            },
            (err: MapError) => {
              if (err?.code === 'ABORTED') {
                setLocateVisual('idle')
              } else {
                setLocateVisual('error')
                resolved.locate.onError?.(err)
              }
            },
          )
      })
      surface.appendChild(btn)
      locateSurface = surface
      locateBtn = btn
      getSlot(resolved.locate.position).appendChild(surface)
    }

    if (resolved.zoom.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-zoom'
      stopMapPropagation(surface)

      const applyZoom = (targetZoom: number) => {
        const cam = map.getCamera()
        const nextZoom = Math.max(resolved.zoom.minZoom, Math.min(resolved.zoom.maxZoom, targetZoom))
        if (nextZoom === cam.zoom) {
          syncZoomState(nextZoom)
          return
        }
        // 原子设置 center + zoom，彻底告别缩放中心漂移与 450ms anchor 补丁
        map.setCamera({ center: cam.center, zoom: nextZoom, animate: false })
        syncZoomState(nextZoom)
        syncScaleState(nextZoom)
      }

      const inBtn = document.createElement('button')
      inBtn.type = 'button'
      inBtn.className = 'sparknest-map-control-button sparknest-map-control-zoom-in'
      inBtn.setAttribute('aria-label', 'Zoom in')
      inBtn.innerHTML = ZOOM_IN_SVG
      inBtn.addEventListener('click', () => applyZoom(map.getCamera().zoom + resolved.zoom.step))

      const divider = document.createElement('div')
      divider.className = 'sparknest-map-control-divider'
      divider.setAttribute('aria-hidden', 'true')

      const outBtn = document.createElement('button')
      outBtn.type = 'button'
      outBtn.className = 'sparknest-map-control-button sparknest-map-control-zoom-out'
      outBtn.setAttribute('aria-label', 'Zoom out')
      outBtn.innerHTML = ZOOM_OUT_SVG
      outBtn.addEventListener('click', () => applyZoom(map.getCamera().zoom - resolved.zoom.step))

      surface.append(inBtn, divider, outBtn)
      zoomInBtn = inBtn
      zoomOutBtn = outBtn
      getSlot(resolved.zoom.position).appendChild(surface)
    }

    if (resolved.scale.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-scale'
      stopMapPropagation(surface)

      const label = document.createElement('span')
      label.className = 'sparknest-map-control-scale-label'
      const bar = document.createElement('div')
      bar.className = 'sparknest-map-control-scale-bar'
      surface.append(label, bar)
      scaleLabelEl = label
      scaleBarEl = bar
      getSlot(resolved.scale.position).appendChild(surface)
    }

    // 保留空槽顺序，方便调试 DOM 结构
    void POSITIONS
    map.container.appendChild(root)
    rootEl = root

    syncZoomState()
    syncScaleState()
  }

  return {
    name: 'controls',
    setup(map: MapInstance) {
      mountedMap = map
      unsubs = [
        map.on('zoomEnd', () => {
          syncZoomState()
          syncScaleState()
        }),
        map.on('moveEnd', () => {
          syncZoomState()
          syncScaleState()
        }),
        map.on('fullscreenChange', () => {
          syncFullscreenButton()
        }),
      ]
      render()
      return () => {
        for (const off of unsubs) off()
        unsubs = []
        unmountDom()
        mountedMap = undefined
      }
    },
    update(next: boolean | ControlsPluginOptions) {
      resolved = normalizeConfig(next)
      render()
    },
  }
}
