import { MapLocateError, type MapLocateErrorCode } from '../../errors'
import { ensureMapCoreStyle } from '../../style/inject-style'
import type { VendorId } from '../../types'
import type {
  ILngLat,
  IMap,
  MapControlPosition,
  MapControlsConfig,
  MapControlTheme,
  MapFullscreenChangeEvent,
  MapFullscreenControlOptions,
  MapLocateControlOptions,
  MapLocateEvent,
  MapLocateRequestOptions,
  MapScaleControlOptions,
  MapZoomControlOptions,
} from '../interface'
import { transform } from './location'
import { getVendorCoordinateType } from './vendor-coord'

type ControlEventName = 'locate' | 'locateError' | 'fullscreenChange'

interface ControlListenerRecord {
  event: ControlEventName
  callback: (payload: any) => void
  context: any
}

interface ResolvedControls {
  theme: MapControlTheme
  offsetX: number
  offsetY: number
  offsetBottom: number
  locate: Required<Omit<MapLocateControlOptions, 'onSuccess' | 'onError'>> & {
    onSuccess?: (event: MapLocateEvent) => void
    onError?: (error: MapLocateError) => void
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

function normalizeControlsConfig(input?: boolean | MapControlsConfig): ResolvedControls {
  const allOff = input === false
  const cfg: MapControlsConfig = typeof input === 'object' && input !== null ? input : {}

  let offsetX = 14
  let offsetY = 14
  let offsetBottom = 24
  if (typeof cfg.offset === 'number' && Number.isFinite(cfg.offset)) {
    offsetX = cfg.offset
    offsetY = cfg.offset
    offsetBottom = cfg.offset
  } else if (Array.isArray(cfg.offset) && cfg.offset.length >= 2) {
    if (Number.isFinite(cfg.offset[0])) offsetX = cfg.offset[0]
    if (Number.isFinite(cfg.offset[1])) {
      offsetY = cfg.offset[1]
      offsetBottom = cfg.offset[1]
    }
  }

  const locateRaw = typeof cfg.locate === 'object' && cfg.locate !== null ? cfg.locate : undefined
  const locateEnabled = allOff
    ? false
    : typeof cfg.locate === 'boolean'
      ? cfg.locate
      : (locateRaw?.enabled ?? true)

  const zoomRaw = typeof cfg.zoom === 'object' && cfg.zoom !== null ? cfg.zoom : undefined
  const zoomEnabled = allOff
    ? false
    : typeof cfg.zoom === 'boolean'
      ? cfg.zoom
      : (zoomRaw?.enabled ?? true)

  const scaleRaw = typeof cfg.scale === 'object' && cfg.scale !== null ? cfg.scale : undefined
  const scaleEnabled = allOff
    ? false
    : typeof cfg.scale === 'boolean'
      ? cfg.scale
      : (scaleRaw?.enabled ?? false)

  const fsRaw =
    typeof cfg.fullscreen === 'object' && cfg.fullscreen !== null ? cfg.fullscreen : undefined
  const fsEnabled = allOff
    ? false
    : typeof cfg.fullscreen === 'boolean'
      ? cfg.fullscreen
      : (fsRaw?.enabled ?? false)

  return {
    theme: cfg.theme ?? 'auto',
    offsetX,
    offsetY,
    offsetBottom,
    locate: {
      enabled: locateEnabled,
      position: locateRaw?.position ?? 'bottom-right',
      timeoutMs: locateRaw?.timeoutMs ?? 10_000,
      enableHighAccuracy: locateRaw?.enableHighAccuracy ?? true,
      maximumAge: locateRaw?.maximumAge ?? 30_000,
      onSuccess: locateRaw?.onSuccess,
      onError: locateRaw?.onError,
    },
    zoom: {
      enabled: zoomEnabled,
      position: zoomRaw?.position ?? 'bottom-right',
      step: zoomRaw?.step && zoomRaw.step > 0 ? zoomRaw.step : 1,
      minZoom: zoomRaw?.minZoom ?? 3,
      maxZoom: zoomRaw?.maxZoom ?? 20,
    },
    scale: {
      enabled: scaleEnabled,
      position: scaleRaw?.position ?? 'bottom-left',
    },
    fullscreen: {
      enabled: fsEnabled,
      position: fsRaw?.position ?? 'top-right',
    },
  }
}

const STOP_PROPAGATION_EVENTS = [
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

function stopMapPropagation(el: HTMLElement): void {
  const stop = (ev: Event) => ev.stopPropagation()
  for (const name of STOP_PROPAGATION_EVENTS) {
    el.addEventListener(name, stop)
  }
}

export function resolveContainerElement(container?: string | HTMLElement): HTMLElement | undefined {
  if (typeof container === 'string') {
    const dom = typeof document !== 'undefined' ? document.getElementById(container) : null
    dom?.classList.add('sparknest-map-wrapper')
    return dom ?? undefined
  }
  if (typeof HTMLElement !== 'undefined' && container instanceof HTMLElement) {
    container.classList.add('sparknest-map-wrapper')
    return container
  }
  return undefined
}

export function isControlEventName(event: string): event is ControlEventName {
  return event === 'locate' || event === 'locateError' || event === 'fullscreenChange'
}

export class MapControlsManager {
  private resolved: ResolvedControls
  private readonly listeners: ControlListenerRecord[] = []
  private rootEl?: HTMLDivElement
  private zoomInBtn?: HTMLButtonElement
  private zoomOutBtn?: HTMLButtonElement
  private locateSurface?: HTMLDivElement
  private locateBtn?: HTMLButtonElement
  private scaleLabelEl?: HTMLSpanElement
  private scaleBarEl?: HTMLDivElement
  private fullscreenBtn?: HTMLButtonElement
  private locating = false
  private locateSeq = 0
  private locateErrorTimer?: ReturnType<typeof setTimeout>
  private zoomAnchor?: { center: ILngLat; timer: ReturnType<typeof setTimeout> }
  private fallbackFullscreen = false
  private mapListenersBound = false
  private destroyed = false

  private clearZoomAnchor(): void {
    if (this.zoomAnchor) {
      clearTimeout(this.zoomAnchor.timer)
      this.zoomAnchor = undefined
    }
  }

  private readonly handleMapZoomEnd = () => {
    if (this.zoomAnchor) {
      const locked = this.zoomAnchor.center
      this.clearZoomAnchor()
      const centerAfter = this.safeGetCenter()
      if (
        !centerAfter ||
        Math.abs(centerAfter.getLng() - locked.getLng()) > 1e-7 ||
        Math.abs(centerAfter.getLat() - locked.getLat()) > 1e-7
      ) {
        this.map.setCenter(locked)
      }
    }
    this.syncZoomState()
    this.syncScaleState()
  }

  private readonly handleMapMoveEnd = () => {
    this.syncZoomState()
    this.syncScaleState()
  }

  private readonly handleDocumentFullscreenChange = () => {
    if (this.destroyed) return
    this.syncFullscreenButton()
    this.emit('fullscreenChange', { fullscreen: this.isFullscreen() } satisfies MapFullscreenChangeEvent)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('resize'))
    }
  }

  constructor(
    private readonly map: IMap,
    private readonly vendor: VendorId,
    private readonly containerEl: HTMLElement | undefined,
    private readonly createLngLat: (lng: number, lat: number) => ILngLat,
    private zoomInteractive: boolean,
    initialControls?: boolean | MapControlsConfig,
  ) {
    this.resolved = normalizeControlsConfig(initialControls)
    if (typeof document !== 'undefined') {
      ensureMapCoreStyle()
      document.addEventListener('fullscreenchange', this.handleDocumentFullscreenChange)
    }
    this.render()
  }

  public on(event: ControlEventName, callback: (payload: any) => void, context?: any): void {
    this.listeners.push({ event, callback, context })
  }

  public off(event: ControlEventName, callback: (payload: any) => void, context?: any): void {
    for (let i = this.listeners.length - 1; i >= 0; i--) {
      const item = this.listeners[i]
      if (
        item.event === event &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      ) {
        this.listeners.splice(i, 1)
      }
    }
  }

  public setControls(controls: boolean | MapControlsConfig): void {
    if (this.destroyed) return
    this.resolved = normalizeControlsConfig(controls)
    this.render()
  }

  public getControls(): MapControlsConfig {
    const r = this.resolved
    return {
      theme: r.theme,
      offset: [r.offsetX, r.offsetBottom],
      locate: { ...r.locate },
      zoom: { ...r.zoom },
      scale: { ...r.scale },
      fullscreen: { ...r.fullscreen },
    }
  }

  public isFullscreen(): boolean {
    if (this.fallbackFullscreen) return true
    if (typeof document !== 'undefined' && this.containerEl) {
      return document.fullscreenElement === this.containerEl
    }
    return false
  }

  public async setFullscreen(fullscreen: boolean): Promise<void> {
    if (this.destroyed || !this.containerEl || typeof document === 'undefined') return
    const current = this.isFullscreen()
    if (fullscreen === current) return

    if (fullscreen) {
      if (typeof this.containerEl.requestFullscreen === 'function') {
        try {
          await this.containerEl.requestFullscreen()
          return
        } catch {
          // Fall back to CSS fixed fullscreen when blocked by iframe / mobile Safari
        }
      }
      this.fallbackFullscreen = true
      this.containerEl.classList.add('sparknest-map-wrapper--fullscreen')
      this.handleDocumentFullscreenChange()
      return
    }

    if (this.fallbackFullscreen) {
      this.fallbackFullscreen = false
      this.containerEl.classList.remove('sparknest-map-wrapper--fullscreen')
      this.handleDocumentFullscreenChange()
      return
    }
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen()
    }
  }

  public async locate(options?: MapLocateRequestOptions): Promise<MapLocateEvent> {
    if (this.destroyed) {
      throw new MapLocateError('ABORTED', 'Map instance has been destroyed')
    }
    const signal = options?.signal
    if (signal?.aborted) {
      throw new MapLocateError('ABORTED', 'Geolocation request was aborted')
    }

    const seq = ++this.locateSeq
    this.setLocateVisualState('busy')

    try {
      const coords = await this.requestBrowserPosition({
        timeoutMs: options?.timeoutMs ?? this.resolved.locate.timeoutMs,
        enableHighAccuracy: options?.enableHighAccuracy ?? this.resolved.locate.enableHighAccuracy,
        maximumAge: options?.maximumAge ?? this.resolved.locate.maximumAge,
        signal,
      })

      if (this.destroyed || seq !== this.locateSeq) {
        throw new MapLocateError('ABORTED', 'Geolocation request was superseded')
      }

      const targetCrs = getVendorCoordinateType(this.vendor)
      const [lng, lat] =
        targetCrs === 'wgs84'
          ? [coords.longitude, coords.latitude]
          : transform(coords.longitude, coords.latitude, 'wgs84', targetCrs)

      const lngLat = this.createLngLat(lng, lat)
      const payload: MapLocateEvent = {
        lngLat,
        lng,
        lat,
        coordinateType: targetCrs,
        accuracy: typeof coords.accuracy === 'number' ? coords.accuracy : undefined,
      }

      this.setLocateVisualState('idle')
      this.clearZoomAnchor()
      this.map.setCenter(lngLat)
      this.resolved.locate.onSuccess?.(payload)
      this.emit('locate', payload)
      return payload
    } catch (rawErr) {
      const err =
        rawErr instanceof MapLocateError
          ? rawErr
          : new MapLocateError('UNKNOWN', rawErr instanceof Error ? rawErr.message : String(rawErr), rawErr)

      if (!this.destroyed && seq === this.locateSeq) {
        if (err.code === 'ABORTED') {
          this.setLocateVisualState('idle')
        } else {
          this.setLocateVisualState('error')
          this.resolved.locate.onError?.(err)
          this.emit('locateError', err)
        }
      }
      throw err
    }
  }

  public destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    this.locateSeq++
    if (this.locateErrorTimer) {
      clearTimeout(this.locateErrorTimer)
      this.locateErrorTimer = undefined
    }
    this.clearZoomAnchor()
    if (this.mapListenersBound) {
      this.map.off('zoomEnd', this.handleMapZoomEnd, this)
      this.map.off('moveEnd', this.handleMapMoveEnd, this)
      this.mapListenersBound = false
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', this.handleDocumentFullscreenChange)
    }
    if (this.fallbackFullscreen && this.containerEl) {
      this.fallbackFullscreen = false
      this.containerEl.classList.remove('sparknest-map-wrapper--fullscreen')
    }
    this.rootEl?.remove()
    this.rootEl = undefined
    this.listeners.length = 0
  }

  private emit(event: ControlEventName, payload: any): void {
    const snapshot = this.listeners.slice()
    for (const item of snapshot) {
      if (item.event === event) {
        item.callback.call(item.context, payload)
      }
    }
  }

  private requestBrowserPosition(opts: {
    timeoutMs: number
    enableHighAccuracy: boolean
    maximumAge: number
    signal?: AbortSignal
  }): Promise<GeolocationCoordinates> {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return Promise.reject(
        new MapLocateError('UNSUPPORTED', 'Browser Geolocation API is unavailable'),
      )
    }
    return new Promise<GeolocationCoordinates>((resolve, reject) => {
      let settled = false
      const onAbort = () => {
        if (settled) return
        settled = true
        reject(new MapLocateError('ABORTED', 'Geolocation request was aborted'))
      }
      opts.signal?.addEventListener('abort', onAbort, { once: true })

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (settled) return
          settled = true
          opts.signal?.removeEventListener('abort', onAbort)
          if (pos?.coords) {
            resolve(pos.coords)
          } else {
            reject(new MapLocateError('POSITION_UNAVAILABLE', 'Empty geolocation coordinates'))
          }
        },
        (geoErr) => {
          if (settled) return
          settled = true
          opts.signal?.removeEventListener('abort', onAbort)
          const numCode = Number(geoErr?.code)
          const code: MapLocateErrorCode =
            numCode === 1
              ? 'PERMISSION_DENIED'
              : numCode === 2
                ? 'POSITION_UNAVAILABLE'
                : numCode === 3
                  ? 'TIMEOUT'
                  : 'UNKNOWN'
          reject(
            new MapLocateError(
              code,
              geoErr?.message || `Geolocation failed (${code})`,
              geoErr,
            ),
          )
        },
        {
          enableHighAccuracy: opts.enableHighAccuracy,
          timeout: opts.timeoutMs,
          maximumAge: opts.maximumAge,
        },
      )
    })
  }

  private setLocateVisualState(state: 'idle' | 'busy' | 'error'): void {
    this.locating = state === 'busy'
    if (this.locateErrorTimer) {
      clearTimeout(this.locateErrorTimer)
      this.locateErrorTimer = undefined
    }
    if (!this.locateSurface || !this.locateBtn) return

    this.locateSurface.classList.toggle('sparknest-map-control-locate--busy', state === 'busy')
    this.locateSurface.classList.remove('sparknest-map-control-locate--error')

    if (state === 'busy') {
      this.locateBtn.disabled = true
      this.locateBtn.setAttribute('aria-busy', 'true')
      this.locateBtn.innerHTML = LOCATE_SPINNER_SVG
    } else {
      this.locateBtn.disabled = false
      this.locateBtn.removeAttribute('aria-busy')
      this.locateBtn.innerHTML = LOCATE_ICON_SVG
      if (state === 'error') {
        void this.locateSurface.offsetWidth
        this.locateSurface.classList.add('sparknest-map-control-locate--error')
        this.locateErrorTimer = setTimeout(() => {
          this.locateErrorTimer = undefined
          this.locateSurface?.classList.remove('sparknest-map-control-locate--error')
        }, 1800)
      }
    }
  }

  private render(): void {
    this.rootEl?.remove()
    this.rootEl = undefined
    this.zoomInBtn = undefined
    this.zoomOutBtn = undefined
    this.locateSurface = undefined
    this.locateBtn = undefined
    this.scaleLabelEl = undefined
    this.scaleBarEl = undefined
    this.fullscreenBtn = undefined

    if (!this.containerEl || typeof document === 'undefined') return

    const r = this.resolved
    const anyEnabled =
      r.locate.enabled || r.zoom.enabled || r.scale.enabled || r.fullscreen.enabled
    if (!anyEnabled) {
      if (this.mapListenersBound) {
        this.map.off('zoomEnd', this.handleMapZoomEnd, this)
        this.map.off('moveEnd', this.handleMapMoveEnd, this)
        this.mapListenersBound = false
      }
      return
    }

    const root = document.createElement('div')
    root.className = 'sparknest-map-controls'
    root.setAttribute('data-theme', r.theme)
    root.style.setProperty('--_sn-offset-x', `${r.offsetX}px`)
    root.style.setProperty('--_sn-offset-y', `${r.offsetY}px`)
    root.style.setProperty('--_sn-offset-bottom', `${r.offsetBottom}px`)

    const slots = new Map<MapControlPosition, HTMLDivElement>()
    const getSlot = (pos: MapControlPosition): HTMLDivElement => {
      let el = slots.get(pos)
      if (!el) {
        el = document.createElement('div')
        el.className = `sparknest-map-control-slot sparknest-map-control-slot--${pos}`
        if (POSITIONS.includes(pos)) {
          root.appendChild(el)
        }
        slots.set(pos, el)
      }
      return el
    }

    if (r.fullscreen.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-fullscreen'
      stopMapPropagation(surface)

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sparknest-map-control-button'
      btn.setAttribute('aria-label', 'Toggle fullscreen')
      btn.addEventListener('click', () => {
        void this.setFullscreen(!this.isFullscreen())
      })
      surface.appendChild(btn)
      this.fullscreenBtn = btn
      this.syncFullscreenButton()
      getSlot(r.fullscreen.position).appendChild(surface)
    }

    if (r.locate.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-locate'
      stopMapPropagation(surface)

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'sparknest-map-control-button'
      btn.setAttribute('aria-label', 'Locate current position')
      btn.innerHTML = this.locating ? LOCATE_SPINNER_SVG : LOCATE_ICON_SVG
      btn.disabled = this.locating
      btn.addEventListener('click', () => {
        if (this.locating) return
        void this.locate().catch(() => {
          // Handled via onError callback and 'locateError' map event
        })
      })
      surface.appendChild(btn)
      this.locateSurface = surface
      this.locateBtn = btn
      getSlot(r.locate.position).appendChild(surface)
    }

    if (r.zoom.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-zoom'
      stopMapPropagation(surface)

      const applyCenterLockedZoom = (targetZoom: number) => {
        this.clearZoomAnchor()
        const cur = this.safeGetZoom()
        const next = Math.max(r.zoom.minZoom, Math.min(r.zoom.maxZoom, targetZoom))
        if (next === cur) {
          this.syncZoomState(next)
          return
        }
        const centerBefore = this.safeGetCenter()
        this.map.setZoom(next)
        if (centerBefore) {
          const centerAfter = this.safeGetCenter()
          if (
            !centerAfter ||
            Math.abs(centerAfter.getLng() - centerBefore.getLng()) > 1e-7 ||
            Math.abs(centerAfter.getLat() - centerBefore.getLat()) > 1e-7
          ) {
            this.map.setCenter(centerBefore)
          }
          this.zoomAnchor = {
            center: centerBefore,
            timer: setTimeout(() => this.clearZoomAnchor(), 450),
          }
        }
        this.syncZoomState(next)
        this.syncScaleState(next)
      }

      const inBtn = document.createElement('button')
      inBtn.type = 'button'
      inBtn.className = 'sparknest-map-control-button sparknest-map-control-zoom-in'
      inBtn.setAttribute('aria-label', 'Zoom in')
      inBtn.innerHTML = ZOOM_IN_SVG
      inBtn.addEventListener('click', () => {
        applyCenterLockedZoom(this.safeGetZoom() + r.zoom.step)
      })

      const divider = document.createElement('div')
      divider.className = 'sparknest-map-control-divider'
      divider.setAttribute('aria-hidden', 'true')

      const outBtn = document.createElement('button')
      outBtn.type = 'button'
      outBtn.className = 'sparknest-map-control-button sparknest-map-control-zoom-out'
      outBtn.setAttribute('aria-label', 'Zoom out')
      outBtn.innerHTML = ZOOM_OUT_SVG
      outBtn.addEventListener('click', () => {
        applyCenterLockedZoom(this.safeGetZoom() - r.zoom.step)
      })

      surface.append(inBtn, divider, outBtn)
      this.zoomInBtn = inBtn
      this.zoomOutBtn = outBtn
      getSlot(r.zoom.position).appendChild(surface)
    }

    if (r.scale.enabled) {
      const surface = document.createElement('div')
      surface.className = 'sparknest-map-control-surface sparknest-map-control-scale'
      stopMapPropagation(surface)

      const label = document.createElement('span')
      label.className = 'sparknest-map-control-scale-label'
      const bar = document.createElement('div')
      bar.className = 'sparknest-map-control-scale-bar'
      surface.append(label, bar)
      this.scaleLabelEl = label
      this.scaleBarEl = bar
      getSlot(r.scale.position).appendChild(surface)
    }

    this.containerEl.appendChild(root)
    this.rootEl = root

    if ((r.zoom.enabled || r.scale.enabled) && !this.mapListenersBound) {
      try {
        this.map.on('zoomEnd', this.handleMapZoomEnd, this)
        this.map.on('moveEnd', this.handleMapMoveEnd, this)
        this.mapListenersBound = true
      } catch {
        // Ignore lightweight mock maps without full native event emitters
      }
    }

    this.syncZoomState()
    this.syncScaleState()
  }

  private syncFullscreenButton(): void {
    if (!this.fullscreenBtn) return
    const active = this.isFullscreen()
    this.fullscreenBtn.innerHTML = active ? FULLSCREEN_EXIT_SVG : FULLSCREEN_ENTER_SVG
    this.fullscreenBtn.setAttribute('aria-pressed', String(active))
  }

  private safeGetZoom(): number {
    try {
      const z = this.map.getZoom()
      if (typeof z === 'number' && Number.isFinite(z)) return z
    } catch {
      // Fallback if native map has not initialized zoom getter
    }
    return 15
  }

  private safeGetCenter(): ILngLat | undefined {
    try {
      const c = this.map.getCenter()
      const lng = c?.getLng?.()
      const lat = c?.getLat?.()
      if (
        typeof lng === 'number' &&
        Number.isFinite(lng) &&
        typeof lat === 'number' &&
        Number.isFinite(lat)
      ) {
        return this.createLngLat(lng, lat)
      }
    } catch {
      // Fallback if native map has not initialized center getter
    }
    return undefined
  }

  private safeGetLat(): number {
    const center = this.safeGetCenter()
    if (center) {
      return Math.max(-85, Math.min(85, center.getLat()))
    }
    return 39.90923
  }

  private syncZoomState(overrideZoom?: number): void {
    if (!this.zoomInBtn || !this.zoomOutBtn) return
    const z = overrideZoom ?? this.safeGetZoom()
    const { minZoom, maxZoom } = this.resolved.zoom
    this.zoomInBtn.disabled = !this.zoomInteractive || z >= maxZoom
    this.zoomOutBtn.disabled = !this.zoomInteractive || z <= minZoom
  }

  private syncScaleState(overrideZoom?: number): void {
    if (!this.scaleLabelEl || !this.scaleBarEl) return
    const zoom = overrideZoom ?? this.safeGetZoom()
    const lat = this.safeGetLat()
    const metersPerPx = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
    if (!Number.isFinite(metersPerPx) || metersPerPx <= 0) return

    const targetMeters = metersPerPx * 76
    let niceMeters = SCALE_STEPS[0]
    for (const step of SCALE_STEPS) {
      if (step <= targetMeters * 1.25) {
        niceMeters = step
      }
    }
    const widthPx = Math.max(44, Math.min(104, Math.round(niceMeters / metersPerPx)))
    this.scaleLabelEl.textContent =
      niceMeters >= 1000 ? `${niceMeters / 1000} km` : `${niceMeters} m`
    this.scaleBarEl.style.width = `${widthPx}px`
  }
}
