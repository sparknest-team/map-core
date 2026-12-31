import type { AdcodeResolver } from './adcode-resolver'
import { CoordCodec } from './coord-codec'
import { createAbortError, MapError, type MapErrorCode } from './errors'
import {
  TypedEventEmitter,
  type EventListenerOptions,
  type OnceOptions,
  type Unsubscribe,
} from './events'
import {
  boundsFromCircle,
  getBoundsFromPointsSafe,
  normalizeIcon,
  normalizePadding,
} from './overlay-helpers'
import {
  normalizeLngLat,
  normalizePoint,
  transformTuple,
  type Bounds,
  type BoundsInput,
  type CoordinateSystem,
  type LngLat,
  type LngLatInput,
  type Point,
  type PointInput,
} from './geo'
import { buildMapServices, createGeocoderConfigForInstance } from './services'
import type {
  CameraOptions,
  CameraState,
  CircleHandle,
  CircleOptions,
  CirclePatch,
  FitBoundsOptions,
  GeocoderConfig,
  InfoWindowHandle,
  InfoWindowOptions,
  InfoWindowPatch,
  InteractionSource,
  LocateOptions,
  LocateResult,
  Locator,
  LocatorRawPosition,
  MapEventMap,
  MapEventName,
  MapInstance,
  MapPlugin,
  MarkerHandle,
  MarkerLayerHandle,
  MarkerLayerItem,
  MarkerLayerOptions,
  MarkerOptions,
  MarkerPatch,
  MarkerEventMap,
  OverlayClickEvent,
  PolygonEventMap,
  PolygonHandle,
  PolygonOptions,
  PolygonPatch,
  PolylineEventMap,
  PolylineHandle,
  PolylineOptions,
  PolylinePatch,
  SearchHandler,
} from './types'
import type {
  DriverMarkerLayerItem,
  MapDriver,
  MapProvider,
  ServiceDriver,
} from '../driver/types'

const DEFAULT_LOCATE_TIMEOUT_MS = 10_000
const PROGRAMMATIC_GRACE_MS = 180
const CONTAINER_CLASS = 'sparknest-map-container'
const FULLSCREEN_CLASS = 'sparknest-map-container--fullscreen'

export interface CreateMapOptions {
  /** 地图挂载容器：元素 ID 字符串或 HTMLElement */
  container: string | HTMLElement
  /** 厂商驱动实例（例如 `amap({ apiKey })`、`google({ apiKey })`） */
  provider: MapProvider
  /** 初始中心点（支持 `{ lng, lat }` 或 `[lng, lat]`） */
  center?: LngLatInput
  /** 初始缩放级别，默认 15 */
  zoom?: number
  pitch?: number
  rotation?: number
  mapStyle?: string | unknown[]
  /** 对外交互坐标系（严格实例级隔离，绝不污染其他实例） */
  coordinateType?: CoordinateSystem
  /** 交互开关 */
  dragEnable?: boolean
  zoomEnable?: boolean
  scrollWheelZoom?: boolean
  doubleClickZoom?: boolean
  keyboardEnable?: boolean
  /** 自动监听容器尺寸变化并调用 `resize()`，默认 true */
  autoResize?: boolean
  /** 自定义逆地理解析配置（同时作用于 `map.reverseGeocode` 与内置管线） */
  geocoder?: GeocoderConfig
  /** 自定义关键词搜索函数 */
  search?: SearchHandler
  /** 实例级 6 位 adcode 解析补齐器 */
  adcodeResolver?: AdcodeResolver
  /** 自定义定位器（适配微信 JS-SDK / 小程序 WebView / App 原生定位桥） */
  locator?: Locator
  /** 挂载插件列表（例如 `controls()`） */
  plugins?: readonly MapPlugin[]
  /** 取消 SDK 加载的 AbortSignal */
  signal?: AbortSignal
}

function defaultBrowserLocator(options: LocateOptions): Promise<LocatorRawPosition> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(
      new MapError('LOCATE_UNSUPPORTED', 'Geolocation API is not available in this environment'),
    )
  }
  return new Promise<LocatorRawPosition>((resolve, reject) => {
    let settled = false
    const signal = options.signal
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      if (signal) signal.removeEventListener('abort', onAbort)
      fn()
    }
    const onAbort = () => {
      finish(() => reject(new MapError('ABORTED', 'Geolocation request was aborted')))
    }
    if (signal?.aborted) {
      onAbort()
      return
    }
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true })
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        finish(() =>
          resolve({
            lng: pos.coords.longitude,
            lat: pos.coords.latitude,
            accuracy: typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : undefined,
            coordinateType: 'wgs84',
          }),
        )
      },
      (geoErr) => {
        const codeMap: Record<number, MapErrorCode> = {
          1: 'LOCATE_PERMISSION_DENIED',
          2: 'LOCATE_UNAVAILABLE',
          3: 'LOCATE_TIMEOUT',
        }
        const code = codeMap[geoErr.code] ?? 'UNKNOWN'
        finish(() =>
          reject(
            new MapError(code, geoErr.message || 'Failed to determine current position', {
              cause: geoErr,
            }),
          ),
        )
      },
      {
        enableHighAccuracy: options.enableHighAccuracy ?? true,
        timeout: options.timeoutMs ?? DEFAULT_LOCATE_TIMEOUT_MS,
        maximumAge: options.maximumAge ?? 30_000,
      },
    )
  })
}

function toClickEvent(
  location: LngLat,
  pixel?: Point,
  originalEvent?: unknown,
): OverlayClickEvent {
  return {
    location,
    lng: location.lng,
    lat: location.lat,
    pixel,
    originalEvent,
  }
}

export function resolveContainer(container: string | HTMLElement): HTMLElement {
  if (typeof container === 'string') {
    const el = typeof document !== 'undefined' ? document.getElementById(container) : null
    if (!el) {
      throw new MapError('CONFIG_INVALID', `map container element "#${container}" not found`)
    }
    return el
  }
  if (typeof HTMLElement !== 'undefined' && container instanceof HTMLElement) {
    return container
  }
  throw new MapError('CONFIG_INVALID', 'container must be a valid element id or HTMLElement')
}

export function createMapInstance(
  containerEl: HTMLElement,
  provider: MapProvider,
  driver: MapDriver,
  serviceDriver: ServiceDriver | undefined,
  codec: CoordCodec,
  options: CreateMapOptions,
): MapInstance {
  containerEl.classList.add(CONTAINER_CLASS)

  const emitter = new TypedEventEmitter<MapEventMap>()
  const overlays = new Set<{ remove(): void }>()
  const infoWindows = new Set<InfoWindowHandle>()
  const pluginCleanups: Array<() => void> = []

  let destroyed = false
  let fallbackFullscreen = false
  let locateSeq = 0

  // ---- 精准的交互来源追踪（user vs programmatic）----
  let programmaticDepth = 0
  let programmaticGraceTimer: ReturnType<typeof setTimeout> | undefined
  let lastPointerDownAt = 0

  const clearProgrammaticGrace = () => {
    if (programmaticGraceTimer !== undefined) {
      clearTimeout(programmaticGraceTimer)
      programmaticGraceTimer = undefined
    }
  }

  const beginProgrammatic = () => {
    programmaticDepth++
    clearProgrammaticGrace()
    lastPointerDownAt = 0
  }

  const endProgrammatic = () => {
    if (programmaticDepth > 0) programmaticDepth--
    if (programmaticDepth === 0) {
      clearProgrammaticGrace()
      programmaticGraceTimer = setTimeout(() => {
        programmaticGraceTimer = undefined
      }, PROGRAMMATIC_GRACE_MS)
    }
  }

  const currentSource = (): InteractionSource => {
    if (programmaticDepth > 0) return 'programmatic'
    if (programmaticGraceTimer !== undefined && lastPointerDownAt === 0) {
      return 'programmatic'
    }
    return 'user'
  }

  const onUserInteractionStart = () => {
    lastPointerDownAt = Date.now()
    if (programmaticDepth === 0) {
      clearProgrammaticGrace()
    }
  }

  containerEl.addEventListener('pointerdown', onUserInteractionStart, { passive: true })
  containerEl.addEventListener('touchstart', onUserInteractionStart, { passive: true })
  containerEl.addEventListener('wheel', onUserInteractionStart, { passive: true })

  // ---- 绑定驱动事件 ----
  const unbindDriverEvents = driver.bindEvents({
    onTilesLoaded: () => {
      emitter.emit('tilesLoaded', undefined)
    },
    onClick: ({ location, pixel, originalEvent }) => {
      const ext = codec.fromNative(location)
      emitter.emit('click', toClickEvent(ext, pixel, originalEvent))
    },
    onMoveStart: (center) => {
      emitter.emit('moveStart', {
        center: codec.fromNative(center),
        source: currentSource(),
      })
    },
    onMoveEnd: (center, zoom) => {
      const source = currentSource()
      emitter.emit('moveEnd', {
        center: codec.fromNative(center),
        zoom,
        source,
      })
      if (source === 'programmatic' && programmaticDepth === 0) {
        clearProgrammaticGrace()
      } else {
        lastPointerDownAt = 0
      }
    },
    onZoomEnd: (zoom, center) => {
      const source = currentSource()
      emitter.emit('zoomEnd', {
        zoom,
        center: codec.fromNative(center),
        source,
      })
    },
  })

  // ---- 自动视口 ResizeObserver ----
  let resizeObserver: ResizeObserver | undefined
  let resizeRafId: number | undefined
  const scheduleResize = () => {
    if (destroyed) return
    if (resizeRafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(resizeRafId)
    }
    const run = () => {
      resizeRafId = undefined
      if (destroyed) return
      mapInstance.resize()
    }
    if (typeof requestAnimationFrame === 'function') {
      resizeRafId = requestAnimationFrame(run)
    } else {
      run()
    }
  }

  if (options.autoResize !== false && typeof ResizeObserver === 'function') {
    let lastW = containerEl.clientWidth
    let lastH = containerEl.clientHeight
    try {
      resizeObserver = new ResizeObserver((entries) => {
        const rect = entries[0]?.contentRect
        const nextW = rect ? Math.round(rect.width) : containerEl.clientWidth
        const nextH = rect ? Math.round(rect.height) : containerEl.clientHeight
        if (nextW > 0 && nextH > 0 && (nextW !== lastW || nextH !== lastH)) {
          lastW = nextW
          lastH = nextH
          scheduleResize()
        }
      })
      resizeObserver.observe(containerEl)
    } catch {
      resizeObserver = undefined
    }
  }

  // ---- 全屏监听 ----
  const handleFullscreenChange = () => {
    if (destroyed) return
    mapInstance.resize()
    emitter.emit('fullscreenChange', { fullscreen: mapInstance.isFullscreen() })
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('fullscreenchange', handleFullscreenChange)
  }

  const services = buildMapServices({
    vendor: provider.vendor,
    codec,
    capabilities: provider.capabilities,
    serviceDriver,
    geocoderConfig: createGeocoderConfigForInstance(options.geocoder, options.adcodeResolver),
    searchHandler: options.search,
    isDestroyed: () => destroyed,
  })

  const assertAlive = () => {
    if (destroyed) {
      throw new MapError('DISPOSED', `map instance for "${provider.vendor}" has been destroyed`, {
        vendor: provider.vendor,
      })
    }
  }

  const mapInstance: MapInstance = {
    ...services,
    container: containerEl,

    getCamera(): CameraState {
      const cam = driver.getCamera()
      return {
        center: codec.fromNative(cam.center),
        zoom: cam.zoom,
        pitch: cam.pitch,
        rotation: cam.rotation,
      }
    },

    setCamera(camOpts: CameraOptions): void {
      assertAlive()
      beginProgrammatic()
      try {
        driver.setCamera({
          ...camOpts,
          center: camOpts.center !== undefined ? codec.toNative(camOpts.center) : undefined,
        })
      } finally {
        endProgrammatic()
      }
    },

    getBounds(): Bounds {
      return codec.fromNativeBounds(driver.getBounds())
    },

    fitBounds(bounds: BoundsInput, fitOpts: FitBoundsOptions = {}): void {
      assertAlive()
      beginProgrammatic()
      try {
        const nativeBounds = codec.toNativeBounds(bounds)
        const normalizedPadding =
          fitOpts.padding !== undefined ? normalizePadding(fitOpts.padding) : undefined
        driver.fitBounds(nativeBounds, {
          ...fitOpts,
          padding: normalizedPadding,
        })
      } finally {
        endProgrammatic()
      }
    },

    resize(): void {
      if (destroyed) return
      beginProgrammatic()
      try {
        driver.resize()
      } finally {
        endProgrammatic()
      }
      emitter.emit('resize', {
        width: containerEl.clientWidth,
        height: containerEl.clientHeight,
      })
    },

    project(lngLat: LngLatInput): Point {
      return driver.project(codec.toNative(lngLat))
    },

    unproject(point: PointInput): LngLat {
      return codec.fromNative(driver.unproject(normalizePoint(point)))
    },

    setInteraction(interactionOpts): void {
      assertAlive()
      driver.setInteraction(interactionOpts)
    },

    on<K extends MapEventName>(
      event: K,
      listener: (payload: MapEventMap[K]) => void,
      listenerOpts?: EventListenerOptions,
    ): Unsubscribe {
      return emitter.on(event, listener, listenerOpts)
    },

    off<K extends MapEventName>(event: K, listener: (payload: MapEventMap[K]) => void): void {
      emitter.off(event, listener)
    },

    once<K extends MapEventName>(event: K, onceOpts?: OnceOptions): Promise<MapEventMap[K]> {
      return emitter.once(event, onceOpts)
    },

    async locate(locateOpts: LocateOptions = {}): Promise<LocateResult> {
      assertAlive()
      const signal = locateOpts.signal
      if (signal?.aborted) {
        throw createAbortError('Locate request was aborted', provider.vendor)
      }
      const seq = ++locateSeq
      const locatorFn = options.locator ?? defaultBrowserLocator
      try {
        const raw = await locatorFn(locateOpts)
        if (destroyed || seq !== locateSeq) {
          throw new MapError('ABORTED', 'Locate request was superseded or map destroyed', {
            vendor: provider.vendor,
          })
        }
        const sourceCrs = raw.coordinateType ?? 'wgs84'
        const [lng, lat] =
          sourceCrs === codec.externalCrs
            ? [raw.lng, raw.lat]
            : transformTuple(raw.lng, raw.lat, sourceCrs, codec.externalCrs)
        const result: LocateResult = {
          location: { lng, lat },
          lng,
          lat,
          coordinateType: codec.externalCrs,
          accuracy: raw.accuracy,
        }
        mapInstance.setCamera({ center: result.location, animate: false })
        emitter.emit('locate', result)
        return result
      } catch (err) {
        const mapErr =
          err instanceof MapError
            ? err
            : new MapError('UNKNOWN', err instanceof Error ? err.message : String(err), {
                vendor: provider.vendor,
                cause: err,
              })
        if (!destroyed && seq === locateSeq && mapErr.code !== 'ABORTED') {
          emitter.emit('locateError', mapErr)
        }
        throw mapErr
      }
    },

    async setFullscreen(fullscreen: boolean): Promise<void> {
      if (destroyed || typeof document === 'undefined') return
      if (fullscreen === mapInstance.isFullscreen()) return
      if (fullscreen) {
        if (typeof containerEl.requestFullscreen === 'function') {
          try {
            await containerEl.requestFullscreen()
            return
          } catch {
            // iframe / iOS Safari 回退至 CSS 全屏
          }
        }
        fallbackFullscreen = true
        containerEl.classList.add(FULLSCREEN_CLASS)
        handleFullscreenChange()
        return
      }
      if (fallbackFullscreen) {
        fallbackFullscreen = false
        containerEl.classList.remove(FULLSCREEN_CLASS)
        handleFullscreenChange()
        return
      }
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen()
      }
    },

    isFullscreen(): boolean {
      if (fallbackFullscreen) return true
      if (typeof document !== 'undefined') {
        return document.fullscreenElement === containerEl
      }
      return false
    },

    addMarker(markerOpts: MarkerOptions): MarkerHandle {
      assertAlive()
      const markerEmitter = new TypedEventEmitter<MarkerEventMap>()
      let position = normalizeLngLat(markerOpts.position)
      let visible = markerOpts.visible ?? true
      let removed = false

      const nativeMarker = driver.createMarker(
        {
          position: codec.toNative(position),
          icon: normalizeIcon(markerOpts.icon),
          label: markerOpts.label,
          element: markerOpts.element,
          offset: markerOpts.offset !== undefined ? normalizePoint(markerOpts.offset) : undefined,
          zIndex: markerOpts.zIndex,
          angle: markerOpts.angle,
          draggable: markerOpts.draggable,
          visible,
        },
        {
          onClick: ({ location, pixel, originalEvent }) => {
            markerEmitter.emit('click', toClickEvent(codec.fromNative(location), pixel, originalEvent))
          },
          onDragEnd: ({ location, originalEvent }) => {
            const ext = codec.fromNative(location)
            position = ext
            markerEmitter.emit('dragEnd', { location: ext, lng: ext.lng, lat: ext.lat, originalEvent })
          },
        },
      )

      if (markerOpts.onClick) {
        markerEmitter.on('click', markerOpts.onClick)
      }

      const handle: MarkerHandle = {
        getPosition: () => position,
        isVisible: () => visible,
        update(patch: MarkerPatch) {
          if (removed) return
          if (patch.position !== undefined) {
            position = normalizeLngLat(patch.position)
          }
          if (patch.visible !== undefined) {
            visible = patch.visible
          }
          nativeMarker.update({
            position: patch.position !== undefined ? codec.toNative(position) : undefined,
            icon: patch.icon !== undefined ? normalizeIcon(patch.icon) : undefined,
            label: patch.label,
            element: patch.element,
            offset: patch.offset !== undefined ? normalizePoint(patch.offset) : undefined,
            zIndex: patch.zIndex,
            angle: patch.angle,
            draggable: patch.draggable,
            visible: patch.visible,
          })
        },
        on: (event, listener, opts) => markerEmitter.on(event, listener, opts),
        off: (event, listener) => markerEmitter.off(event, listener),
        once: (event, opts) => markerEmitter.once(event, opts),
        remove() {
          if (removed) return
          removed = true
          overlays.delete(handle)
          markerEmitter.destroy()
          nativeMarker.remove()
        },
        getNativeInstance: <T = unknown>() => nativeMarker.getNativeInstance() as T,
      }

      overlays.add(handle)
      return handle
    },

    addMarkerLayer(layerOpts: MarkerLayerOptions = {}): MarkerLayerHandle {
      assertAlive()
      let items: readonly MarkerLayerItem[] = [...(layerOpts.items ?? [])]
      let visible = layerOpts.visible ?? true
      let removed = false
      const itemById = new Map<string, MarkerLayerItem>()
      const syncItemMap = (next: readonly MarkerLayerItem[]) => {
        itemById.clear()
        for (const item of next) itemById.set(item.id, item)
      }
      syncItemMap(items)

      const toDriverItems = (list: readonly MarkerLayerItem[]): DriverMarkerLayerItem[] =>
        list.map((item) => ({
          id: item.id,
          position: codec.toNative(item.position),
          icon: normalizeIcon(item.icon),
          offset: item.offset !== undefined ? normalizePoint(item.offset) : undefined,
          angle: item.angle,
          zIndex: item.zIndex,
        }))

      if (driver.createMarkerLayer) {
        const nativeLayer = driver.createMarkerLayer({
          items: toDriverItems(items),
          zIndex: layerOpts.zIndex ?? 0,
          visible,
          onClick: (id, { location, pixel, originalEvent }) => {
            const hit = itemById.get(id)
            if (hit && layerOpts.onClick) {
              layerOpts.onClick(hit, toClickEvent(codec.fromNative(location), pixel, originalEvent))
            }
          },
        })

        const handle: MarkerLayerHandle = {
          setItems(nextItems) {
            if (removed) return
            items = [...nextItems]
            syncItemMap(items)
            nativeLayer.setItems(toDriverItems(items))
          },
          getItems: () => items,
          setVisible(nextVisible) {
            if (removed) return
            visible = nextVisible
            nativeLayer.setVisible(nextVisible)
          },
          remove() {
            if (removed) return
            removed = true
            overlays.delete(handle)
            itemById.clear()
            nativeLayer.remove()
          },
          getNativeInstance: <T = unknown>() => nativeLayer.getNativeInstance() as T,
        }
        overlays.add(handle)
        return handle
      }

      // 回退实现：为不支持合批图层的厂商统一维护单 Marker 映射池
      const markerMap = new Map<string, MarkerHandle>()
      const reconcile = () => {
        const nextIds = new Set(items.map((i) => i.id))
        for (const [id, m] of Array.from(markerMap.entries())) {
          if (!nextIds.has(id)) {
            m.remove()
            markerMap.delete(id)
          }
        }
        for (const item of items) {
          const existing = markerMap.get(item.id)
          if (existing) {
            existing.update({
              position: item.position,
              icon: item.icon,
              offset: item.offset,
              angle: item.angle,
              zIndex: item.zIndex ?? layerOpts.zIndex,
              visible,
            })
          } else {
            const m = mapInstance.addMarker({
              position: item.position,
              icon: item.icon,
              offset: item.offset,
              angle: item.angle,
              zIndex: item.zIndex ?? layerOpts.zIndex,
              visible,
              onClick: (ev) => {
                const hit = itemById.get(item.id)
                if (hit) layerOpts.onClick?.(hit, ev)
              },
            })
            markerMap.set(item.id, m)
          }
        }
      }
      reconcile()

      const handle: MarkerLayerHandle = {
        setItems(nextItems) {
          if (removed) return
          items = [...nextItems]
          syncItemMap(items)
          reconcile()
        },
        getItems: () => items,
        setVisible(nextVisible) {
          if (removed) return
          visible = nextVisible
          for (const m of markerMap.values()) m.update({ visible })
        },
        remove() {
          if (removed) return
          removed = true
          overlays.delete(handle)
          for (const m of markerMap.values()) m.remove()
          markerMap.clear()
          itemById.clear()
        },
        getNativeInstance: <T = unknown>() => Array.from(markerMap.values()) as unknown as T,
      }
      overlays.add(handle)
      return handle
    },

    addPolyline(lineOpts: PolylineOptions): PolylineHandle {
      assertAlive()
      const lineEmitter = new TypedEventEmitter<PolylineEventMap>()
      let path = lineOpts.path.map((pt) => normalizeLngLat(pt))
      let visible = lineOpts.visible ?? true
      let removed = false

      const nativeLine = driver.createPolyline({
        path: codec.toNativePath(path),
        strokeColor: lineOpts.strokeColor ?? '#165dff',
        strokeWeight: lineOpts.strokeWeight ?? 3,
        strokeOpacity: lineOpts.strokeOpacity ?? 1,
        strokeStyle: lineOpts.strokeStyle ?? 'solid',
        visible,
      })
      const unbindClick = nativeLine.onClick(({ location, pixel, originalEvent }) => {
        lineEmitter.emit('click', toClickEvent(codec.fromNative(location), pixel, originalEvent))
      })
      if (lineOpts.onClick) {
        lineEmitter.on('click', lineOpts.onClick)
      }

      const handle: PolylineHandle = {
        getPath: () => path,
        getBounds: () => getBoundsFromPointsSafe(path),
        isVisible: () => visible,
        update(patch: PolylinePatch) {
          if (removed) return
          if (patch.path !== undefined) {
            path = patch.path.map((pt) => normalizeLngLat(pt))
          }
          if (patch.visible !== undefined) visible = patch.visible
          nativeLine.update({
            ...patch,
            path: patch.path !== undefined ? codec.toNativePath(path) : undefined,
          })
        },
        on: (event, listener, opts) => lineEmitter.on(event, listener, opts),
        off: (event, listener) => lineEmitter.off(event, listener),
        once: (event, opts) => lineEmitter.once(event, opts),
        remove() {
          if (removed) return
          removed = true
          overlays.delete(handle)
          unbindClick()
          lineEmitter.destroy()
          nativeLine.remove()
        },
        getNativeInstance: <T = unknown>() => nativeLine.getNativeInstance() as T,
      }

      overlays.add(handle)
      return handle
    },

    addPolygon(polyOpts: PolygonOptions): PolygonHandle {
      assertAlive()
      const polyEmitter = new TypedEventEmitter<PolygonEventMap>()
      let path = polyOpts.path.map((pt) => normalizeLngLat(pt))
      let visible = polyOpts.visible ?? true
      let removed = false

      const nativePoly = driver.createPolygon({
        path: codec.toNativePath(path),
        strokeColor: polyOpts.strokeColor ?? '#165dff',
        strokeWeight: polyOpts.strokeWeight ?? 2,
        strokeOpacity: polyOpts.strokeOpacity ?? 1,
        strokeStyle: polyOpts.strokeStyle ?? 'solid',
        fillColor: polyOpts.fillColor ?? '#165dff',
        fillOpacity: polyOpts.fillOpacity ?? 0.25,
        visible,
      })
      const unbindClick = nativePoly.onClick(({ location, pixel, originalEvent }) => {
        polyEmitter.emit('click', toClickEvent(codec.fromNative(location), pixel, originalEvent))
      })
      if (polyOpts.onClick) {
        polyEmitter.on('click', polyOpts.onClick)
      }

      const handle: PolygonHandle = {
        getPath: () => path,
        getBounds: () => getBoundsFromPointsSafe(path),
        isVisible: () => visible,
        update(patch: PolygonPatch) {
          if (removed) return
          if (patch.path !== undefined) {
            path = patch.path.map((pt) => normalizeLngLat(pt))
          }
          if (patch.visible !== undefined) visible = patch.visible
          nativePoly.update({
            ...patch,
            path: patch.path !== undefined ? codec.toNativePath(path) : undefined,
          })
        },
        on: (event, listener, opts) => polyEmitter.on(event, listener, opts),
        off: (event, listener) => polyEmitter.off(event, listener),
        once: (event, opts) => polyEmitter.once(event, opts),
        remove() {
          if (removed) return
          removed = true
          overlays.delete(handle)
          unbindClick()
          polyEmitter.destroy()
          nativePoly.remove()
        },
        getNativeInstance: <T = unknown>() => nativePoly.getNativeInstance() as T,
      }

      overlays.add(handle)
      return handle
    },

    addCircle(circleOpts: CircleOptions): CircleHandle {
      assertAlive()
      let center = normalizeLngLat(circleOpts.center)
      let radius = circleOpts.radius
      let visible = circleOpts.visible ?? true
      let removed = false

      const nativeCircle = driver.createCircle({
        center: codec.toNative(center),
        radius,
        strokeColor: circleOpts.strokeColor ?? '#165dff',
        strokeWeight: circleOpts.strokeWeight ?? 2,
        strokeOpacity: circleOpts.strokeOpacity ?? 1,
        strokeStyle: circleOpts.strokeStyle ?? 'solid',
        fillColor: circleOpts.fillColor ?? '#165dff',
        fillOpacity: circleOpts.fillOpacity ?? 0.2,
        visible,
      })

      const handle: CircleHandle = {
        getCenter: () => center,
        getRadius: () => radius,
        getBounds: () => boundsFromCircle(center, radius),
        isVisible: () => visible,
        update(patch: CirclePatch) {
          if (removed) return
          if (patch.center !== undefined) center = normalizeLngLat(patch.center)
          if (patch.radius !== undefined) radius = patch.radius
          if (patch.visible !== undefined) visible = patch.visible
          nativeCircle.update({
            ...patch,
            center: patch.center !== undefined ? codec.toNative(center) : undefined,
          })
        },
        remove() {
          if (removed) return
          removed = true
          overlays.delete(handle)
          nativeCircle.remove()
        },
        getNativeInstance: <T = unknown>() => nativeCircle.getNativeInstance() as T,
      }

      overlays.add(handle)
      return handle
    },

    addInfoWindow(infoOpts: InfoWindowOptions): InfoWindowHandle {
      assertAlive()
      let position = normalizeLngLat(infoOpts.position)
      let content = infoOpts.content
      let open = infoOpts.open ?? true
      let removed = false

      const nativeInfo = driver.createInfoWindow({
        position: codec.toNative(position),
        content,
        offset: infoOpts.offset !== undefined ? normalizePoint(infoOpts.offset) : undefined,
        autoPan: infoOpts.autoPan ?? true,
        open,
      })

      const handle: InfoWindowHandle = {
        open() {
          if (removed) return
          open = true
          nativeInfo.open()
        },
        close() {
          if (removed) return
          open = false
          nativeInfo.close()
        },
        isOpen: () => open,
        getPosition: () => position,
        getContent: () => content,
        update(patch: InfoWindowPatch) {
          if (removed) return
          if (patch.position !== undefined) position = normalizeLngLat(patch.position)
          if (patch.content !== undefined) content = patch.content
          nativeInfo.update({
            position: patch.position !== undefined ? codec.toNative(position) : undefined,
            content: patch.content,
            offset: patch.offset !== undefined ? normalizePoint(patch.offset) : undefined,
            autoPan: patch.autoPan,
          })
        },
        remove() {
          if (removed) return
          removed = true
          infoWindows.delete(handle)
          nativeInfo.remove()
        },
        getNativeInstance: <T = unknown>() => nativeInfo.getNativeInstance() as T,
      }

      infoWindows.add(handle)
      return handle
    },

    clearInfoWindows(): void {
      for (const iw of Array.from(infoWindows)) {
        iw.close()
      }
    },

    clearOverlays(): void {
      for (const ov of Array.from(overlays)) {
        ov.remove()
      }
      overlays.clear()
      for (const iw of Array.from(infoWindows)) {
        iw.remove()
      }
      infoWindows.clear()
    },

    use(plugin: MapPlugin): () => void {
      assertAlive()
      const cleanup = plugin.setup(mapInstance)
      let done = false
      const teardown = () => {
        if (done) return
        done = true
        cleanup?.()
      }
      if (cleanup) {
        pluginCleanups.push(teardown)
      }
      return teardown
    },

    getNativeInstance<T = unknown>(): T {
      return driver.getNativeInstance() as T
    },

    destroy(): void {
      if (destroyed) return
      emitter.emit('destroy', undefined)
      destroyed = true
      locateSeq++
      clearProgrammaticGrace()
      if (resizeRafId !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(resizeRafId)
        resizeRafId = undefined
      }
      resizeObserver?.disconnect()
      resizeObserver = undefined
      containerEl.removeEventListener('pointerdown', onUserInteractionStart)
      containerEl.removeEventListener('touchstart', onUserInteractionStart)
      containerEl.removeEventListener('wheel', onUserInteractionStart)
      if (typeof document !== 'undefined') {
        document.removeEventListener('fullscreenchange', handleFullscreenChange)
      }
      for (const teardown of pluginCleanups.splice(0).reverse()) {
        try {
          teardown()
        } catch {
          // 插件清理异常不阻断宿主销毁
        }
      }
      unbindDriverEvents()
      mapInstance.clearOverlays()
      serviceDriver?.destroy?.()
      driver.destroy()
      emitter.destroy()
      if (fallbackFullscreen) {
        fallbackFullscreen = false
        containerEl.classList.remove(FULLSCREEN_CLASS)
      }
    },
  }

  // 安装初始插件
  if (options.plugins?.length) {
    for (const plugin of options.plugins) {
      mapInstance.use(plugin)
    }
  }

  return mapInstance
}
