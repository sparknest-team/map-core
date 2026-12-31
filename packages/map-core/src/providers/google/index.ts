/**
 * Google Maps JavaScript API 现代版薄驱动（v1.3 全面迁移）：
 * - 采用官方现代 `loading=async` + `google.maps.importLibrary(...)` 按需加载机制；
 * - 标记采用 **`AdvancedMarkerElement`**（原生支持 `HTMLElement` / 自定义图标 / 拖拽 / 无障碍；默认 `mapId: 'DEMO_MAP_ID'`）；
 * - 检索采用 **Places API (New)**：`AutocompleteSuggestion.fetchAutocompleteSuggestions` + `PlacePrediction.toPlace().fetchFields(...)`
 *   （内置 `AutocompleteSessionToken` 降低计费，并返回不可变 `PoiItem`，彻底移除旧版 `AutocompleteService` 与原地 mutate！）；
 * - 原生坐标系：`'wgs84'`（默认对外 `'wgs84'`，海外零偏移）。
 */
import { MapError } from '../../core/errors'
import type { LngLat } from '../../core/geo'
import { cleanStr } from '../../core/geocoder-pipeline'
import type { MapLoaderOptions, PoiItem } from '../../core/types'
import type {
  DriverCircle,
  DriverCircleInit,
  DriverEventCallbacks,
  DriverInfoWindow,
  DriverInfoWindowInit,
  DriverMapInit,
  DriverMarker,
  DriverMarkerCallbacks,
  DriverMarkerInit,
  DriverPolygon,
  DriverPolygonInit,
  DriverPolyline,
  DriverPolylineInit,
  MapDriver,
  MapProvider,
  NormalizedMarkerIcon,
  ServiceDriver,
} from '../../driver/types'
import { loadVendorScript } from '../../loader/script-loader'
import { getCallbackName, globalRef, mergeUniqueStrings, readNativePoint, requireGlobal } from '../shared'

export const DEFAULT_GOOGLE_LIBRARIES = ['maps', 'marker', 'places', 'geocoding', 'geometry'] as const
export const DEFAULT_GOOGLE_MAP_ID = 'DEMO_MAP_ID'

export interface GoogleProviderOptions {
  /** Google Maps API Key（必填；请在 Google Cloud Console 启用 Maps JavaScript API / Places API (New) / Geocoding API） */
  apiKey: string
  /** Vector Map ID（`AdvancedMarkerElement` 必需；默认使用官方测试占位 `'DEMO_MAP_ID'`，生产建议配置 Cloud Styling Map ID） */
  mapId?: string
  /** 语言偏好（如 `'zh-CN'` / `'en-US'`） */
  language?: string
  /** 区域偏置（ISO-3166-1 alpha-2，如 `'US'` / `'CN'` / `'JP'`） */
  region?: string
  /** 额外通过 `importLibrary` 加载的库 */
  libraries?: string[]
  sdkUrl?: string
  loader?: MapLoaderOptions
}

function readGoogleLatLng(raw: any): LngLat | undefined {
  if (!raw) return undefined
  const lng = typeof raw.lng === 'function' ? raw.lng() : raw.lng
  const lat = typeof raw.lat === 'function' ? raw.lat() : raw.lat
  if (typeof lng === 'number' && Number.isFinite(lng) && typeof lat === 'number' && Number.isFinite(lat)) {
    return { lng, lat }
  }
  return undefined
}

function buildAdvancedMarkerContent(opts: {
  element?: HTMLElement
  icon?: NormalizedMarkerIcon
  label?: string
  angle?: number
  offset?: { x: number; y: number }
}): HTMLElement | undefined {
  if (typeof document === 'undefined') return opts.element
  if (opts.element) {
    if (opts.angle) opts.element.style.transform = `rotate(${opts.angle}deg)`
    return opts.element
  }
  if (opts.icon) {
    const wrap = document.createElement('div')
    wrap.style.position = 'relative'
    wrap.style.display = 'inline-flex'
    wrap.style.alignItems = 'center'
    wrap.style.justifyContent = 'center'
    const img = document.createElement('img')
    img.src = typeof opts.icon === 'string' ? opts.icon : opts.icon.url
    img.alt = opts.label ?? ''
    if (typeof opts.icon !== 'string' && opts.icon.size) {
      img.style.width = `${opts.icon.size.width}px`
      img.style.height = `${opts.icon.size.height}px`
    }
    if (opts.angle) {
      wrap.style.transform = `rotate(${opts.angle}deg)`
    }
    wrap.appendChild(img)
    return wrap
  }
  if (opts.label) {
    const el = document.createElement('div')
    el.className = 'sparknest-google-marker-label'
    el.textContent = opts.label
    el.style.padding = '2px 8px'
    el.style.borderRadius = '999px'
    el.style.background = '#ffffff'
    el.style.color = '#1e293b'
    el.style.fontSize = '12px'
    el.style.boxShadow = '0 2px 8px rgba(15, 23, 42, 0.18)'
    return el
  }
  return undefined
}

function parseAddressComponents(components: readonly any[] | undefined): {
  country: string
  countryCode?: string
  province: string
  city: string
  district: string
} {
  const list = Array.isArray(components) ? components : []
  const find = (...types: string[]) =>
    list.find((c) => Array.isArray(c?.types) && types.some((t) => c.types.includes(t)))

  const readLong = (c: any) => cleanStr(c?.longText ?? c?.long_name)
  const readShort = (c: any) => cleanStr(c?.shortText ?? c?.short_name)

  const countryComp = find('country')
  const provinceComp = find('administrative_area_level_1')
  const cityComp =
    find('locality') ??
    find('postal_town') ??
    find('administrative_area_level_2') ??
    find('sublocality_level_1', 'sublocality')
  const districtComp =
    find('sublocality_level_1', 'sublocality') ?? find('administrative_area_level_3')

  const province = readLong(provinceComp)
  const city = readLong(cityComp) || province
  const district = readLong(districtComp)
  const country = readLong(countryComp)
  const countryCode = readShort(countryComp) || undefined

  return { country, countryCode, province, city, district }
}

interface LoadedGoogleLibs {
  Map?: any
  Polyline?: any
  Polygon?: any
  Circle?: any
  InfoWindow?: any
  AdvancedMarkerElement?: any
  AutocompleteSuggestion?: any
  AutocompleteSessionToken?: any
  Place?: any
  Geocoder?: any
}

function readLibsFromGlobals(ns: Record<string, any>, cache: LoadedGoogleLibs): LoadedGoogleLibs {
  return {
    Map: cache.Map ?? ns.Map,
    Polyline: cache.Polyline ?? ns.Polyline,
    Polygon: cache.Polygon ?? ns.Polygon,
    Circle: cache.Circle ?? ns.Circle,
    InfoWindow: cache.InfoWindow ?? ns.InfoWindow,
    AdvancedMarkerElement: cache.AdvancedMarkerElement ?? ns.marker?.AdvancedMarkerElement,
    AutocompleteSuggestion: cache.AutocompleteSuggestion ?? ns.places?.AutocompleteSuggestion,
    AutocompleteSessionToken: cache.AutocompleteSessionToken ?? ns.places?.AutocompleteSessionToken,
    Place: cache.Place ?? ns.places?.Place,
    Geocoder: cache.Geocoder ?? ns.Geocoder,
  }
}

function formatGooglePlacesError(rawErr: unknown, code: 'SEARCH_FAILED' | 'GEOCODE_FAILED'): MapError {
  const msg = rawErr instanceof Error ? rawErr.message : String(rawErr ?? 'unknown Google Maps error')
  if (/REQUEST_DENIED|PERMISSION_DENIED|not enabled|403|ApiNotActivated|LegacyApi/i.test(msg)) {
    return new MapError(
      'PERMISSION_DENIED',
      `Google Places API (New) error: ${msg}. Ensure "Places API (New)" is enabled for this API key in Google Cloud Console.`,
      { vendor: 'google', cause: rawErr },
    )
  }
  return new MapError(code, `Google Maps error: ${msg}`, { vendor: 'google', cause: rawErr })
}

export function google(options: GoogleProviderOptions): MapProvider {
  const libraries = mergeUniqueStrings(DEFAULT_GOOGLE_LIBRARIES, options.libraries)
  const cbName = getCallbackName('google')
  const mapId = options.mapId ?? DEFAULT_GOOGLE_MAP_ID
  const baseSignature = JSON.stringify([
    'google',
    options.apiKey,
    options.sdkUrl ?? '',
    options.language ?? '',
    options.region ?? '',
    mapId,
  ])
  const signature = JSON.stringify([baseSignature, libraries])

  const buildUrl = () => {
    if (options.sdkUrl) return options.sdkUrl
    const params = new URLSearchParams()
    params.set('key', options.apiKey)
    params.set('v', 'weekly')
    params.set('loading', 'async')
    params.set('callback', cbName)
    if (options.language) params.set('language', options.language)
    if (options.region) params.set('region', options.region)
    return `https://maps.googleapis.com/maps/api/js?${params.toString()}`
  }

  let loadedLibs: LoadedGoogleLibs = {}

  const ensureModernLibraries = async () => {
    const ns = globalRef().google?.maps
    if (!ns || typeof ns.importLibrary !== 'function') return
    for (const libName of libraries) {
      try {
        const mod = await ns.importLibrary(libName)
        if (libName === 'maps' && mod) {
          loadedLibs.Map = mod.Map ?? loadedLibs.Map
          loadedLibs.Polyline = mod.Polyline ?? loadedLibs.Polyline
          loadedLibs.Polygon = mod.Polygon ?? loadedLibs.Polygon
          loadedLibs.Circle = mod.Circle ?? loadedLibs.Circle
          loadedLibs.InfoWindow = mod.InfoWindow ?? loadedLibs.InfoWindow
        } else if (libName === 'marker' && mod) {
          loadedLibs.AdvancedMarkerElement = mod.AdvancedMarkerElement ?? loadedLibs.AdvancedMarkerElement
        } else if (libName === 'places' && mod) {
          loadedLibs.AutocompleteSuggestion = mod.AutocompleteSuggestion ?? loadedLibs.AutocompleteSuggestion
          loadedLibs.AutocompleteSessionToken = mod.AutocompleteSessionToken ?? loadedLibs.AutocompleteSessionToken
          loadedLibs.Place = mod.Place ?? loadedLibs.Place
        } else if (libName === 'geocoding' && mod) {
          loadedLibs.Geocoder = mod.Geocoder ?? loadedLibs.Geocoder
        }
      } catch {
        // 个别库在受限/测试环境下允许回退全局命名空间
      }
    }
  }

  const createGoogleMapDriver = (container: HTMLElement, init: DriverMapInit): MapDriver => {
    const ns = requireGlobal('google', () => globalRef().google?.maps)
    const libs = readLibsFromGlobals(ns, loadedLibs)
    let fallbackCenter = init.center
    let lastIdleCenter = init.center
    let fallbackZoom = init.zoom

    const MapCtor = libs.Map
    const nativeMap = new MapCtor(container, {
      center: { lat: init.center.lat, lng: init.center.lng },
      zoom: init.zoom,
      mapId,
      tilt: init.pitch,
      heading: init.rotation,
      disableDefaultUI: true,
      zoomControl: false,
      mapTypeControl: false,
      scaleControl: false,
      streetViewControl: false,
      rotateControl: false,
      fullscreenControl: false,
      gestureHandling: init.dragEnable ? 'auto' : 'none',
      keyboardShortcuts: init.keyboardEnable,
      scrollwheel: init.zoomEnable && init.scrollWheelZoom,
      disableDoubleClickZoom: !(init.zoomEnable && init.doubleClickZoom),
    })

    const readCenter = (): LngLat => {
      const c = readGoogleLatLng(nativeMap.getCenter?.())
      if (c) {
        fallbackCenter = c
        return c
      }
      return fallbackCenter
    }
    const readZoom = (): number => {
      const z = nativeMap.getZoom?.()
      return typeof z === 'number' && Number.isFinite(z) ? z : fallbackZoom
    }

    return {
      bindEvents(cb: DriverEventCallbacks): () => void {
        if (typeof nativeMap.addListener !== 'function') return () => {}
        const handles = [
          nativeMap.addListener('tilesloaded', () => cb.onTilesLoaded()),
          nativeMap.addListener('click', (e: any) => {
            const loc = readGoogleLatLng(e?.latLng) ?? readCenter()
            cb.onClick({ location: loc, pixel: readNativePoint(e?.pixel), originalEvent: e })
          }),
          nativeMap.addListener('dragstart', () => cb.onMoveStart(readCenter())),
          nativeMap.addListener('idle', () => {
            const next = readCenter()
            if (Math.abs(next.lng - lastIdleCenter.lng) < 1e-9 && Math.abs(next.lat - lastIdleCenter.lat) < 1e-9) {
              return
            }
            lastIdleCenter = next
            cb.onMoveEnd(next, readZoom())
          }),
          nativeMap.addListener('zoom_changed', () => {
            const z = readZoom()
            fallbackZoom = z
            cb.onZoomEnd(z, readCenter())
          }),
        ]
        return () => {
          for (const h of handles) {
            if (h?.remove) h.remove()
            else ns.event?.removeListener?.(h)
          }
        }
      },

      getCamera() {
        return {
          center: readCenter(),
          zoom: readZoom(),
          pitch: typeof nativeMap.getTilt === 'function' ? Number(nativeMap.getTilt()) || 0 : 0,
          rotation: typeof nativeMap.getHeading === 'function' ? Number(nativeMap.getHeading()) || 0 : 0,
        }
      },

      setCamera(opts) {
        if (typeof opts.zoom === 'number') {
          fallbackZoom = opts.zoom
          const targetCenter = opts.center ?? readCenter()
          nativeMap.setZoom?.(opts.zoom)
          nativeMap.setCenter?.({ lat: targetCenter.lat, lng: targetCenter.lng })
          fallbackCenter = targetCenter
          lastIdleCenter = targetCenter
        } else if (opts.center) {
          fallbackCenter = opts.center
          lastIdleCenter = opts.center
          if (opts.animate && typeof nativeMap.panTo === 'function') {
            nativeMap.panTo({ lat: opts.center.lat, lng: opts.center.lng })
          } else {
            nativeMap.setCenter?.({ lat: opts.center.lat, lng: opts.center.lng })
          }
        }
        if (typeof opts.pitch === 'number') nativeMap.setTilt?.(opts.pitch)
        if (typeof opts.rotation === 'number') nativeMap.setHeading?.(opts.rotation)
      },

      getBounds() {
        const b = nativeMap.getBounds?.()
        return {
          southWest: readGoogleLatLng(b?.getSouthWest?.()) ?? fallbackCenter,
          northEast: readGoogleLatLng(b?.getNorthEast?.()) ?? fallbackCenter,
        }
      },

      fitBounds(bounds, opts) {
        const nativeBounds = {
          south: bounds.southWest.lat,
          west: bounds.southWest.lng,
          north: bounds.northEast.lat,
          east: bounds.northEast.lng,
        }
        const pad = Array.isArray(opts.padding)
          ? { top: opts.padding[0], right: opts.padding[1], bottom: opts.padding[2], left: opts.padding[3] }
          : undefined
        nativeMap.fitBounds?.(nativeBounds, pad)
      },

      resize() {
        ns.event?.trigger?.(nativeMap, 'resize')
      },

      project(lngLat) {
        const proj = nativeMap.getProjection?.()
        const bounds = nativeMap.getBounds?.()
        const zoom = readZoom()
        if (proj && bounds) {
          const topRight = proj.fromLatLngToPoint(bounds.getNorthEast())
          const bottomLeft = proj.fromLatLngToPoint(bounds.getSouthWest())
          const scale = 2 ** zoom
          const wp = proj.fromLatLngToPoint({ lat: lngLat.lat, lng: lngLat.lng })
          return { x: (wp.x - bottomLeft.x) * scale, y: (wp.y - topRight.y) * scale }
        }
        throw new MapError('PROVIDER_NOT_READY', 'google map projection is not ready yet (wait for tilesLoaded)', {
          vendor: 'google',
        })
      },

      unproject(point) {
        const proj = nativeMap.getProjection?.()
        const bounds = nativeMap.getBounds?.()
        const zoom = readZoom()
        if (proj && bounds) {
          const topRight = proj.fromLatLngToPoint(bounds.getNorthEast())
          const bottomLeft = proj.fromLatLngToPoint(bounds.getSouthWest())
          const scale = 2 ** zoom
          const wp = ns.Point
            ? new ns.Point(point.x / scale + bottomLeft.x, point.y / scale + topRight.y)
            : { x: point.x / scale + bottomLeft.x, y: point.y / scale + topRight.y }
          return readGoogleLatLng(proj.fromPointToLatLng(wp)) ?? fallbackCenter
        }
        throw new MapError('PROVIDER_NOT_READY', 'google map projection is not ready yet (wait for tilesLoaded)', {
          vendor: 'google',
        })
      },

      setInteraction(opts) {
        const patch: Record<string, any> = {}
        if (opts.dragEnable !== undefined) patch.gestureHandling = opts.dragEnable ? 'auto' : 'none'
        if (opts.keyboardEnable !== undefined) patch.keyboardShortcuts = opts.keyboardEnable
        if (opts.zoomEnable !== undefined) {
          patch.scrollwheel = opts.zoomEnable
          patch.disableDoubleClickZoom = !opts.zoomEnable
        }
        if (opts.scrollWheelZoom !== undefined) patch.scrollwheel = opts.scrollWheelZoom
        if (opts.doubleClickZoom !== undefined) patch.disableDoubleClickZoom = !opts.doubleClickZoom
        nativeMap.setOptions?.(patch)
      },

      createMarker(mInit: DriverMarkerInit, callbacks: DriverMarkerCallbacks): DriverMarker {
        const AdvancedCtor = libs.AdvancedMarkerElement
        if (!AdvancedCtor) {
          throw new MapError(
            'PROVIDER_NOT_READY',
            'google.maps.marker.AdvancedMarkerElement is unavailable; ensure "marker" library is loaded',
            { vendor: 'google' },
          )
        }
        let icon = mInit.icon
        let label = mInit.label
        let element = mInit.element
        let angle = mInit.angle
        let offset = mInit.offset

        const content = buildAdvancedMarkerContent({ element, icon, label, angle, offset })
        const marker = new AdvancedCtor({
          map: mInit.visible ? nativeMap : null,
          position: { lat: mInit.position.lat, lng: mInit.position.lng },
          zIndex: mInit.zIndex,
          gmpDraggable: Boolean(mInit.draggable),
          ...(content ? { content } : {}),
        })

        const onClick = (e: any) => {
          const loc = readGoogleLatLng(e?.latLng ?? marker.position) ?? mInit.position
          callbacks.onClick({ location: loc, originalEvent: e })
        }
        const onDragEnd = (e: any) => {
          const loc = readGoogleLatLng(e?.latLng ?? marker.position) ?? mInit.position
          callbacks.onDragEnd({ location: loc, originalEvent: e })
        }

        const handles: any[] = []
        if (typeof marker.addEventListener === 'function') {
          marker.addEventListener('gmp-click', onClick)
        }
        if (typeof marker.addListener === 'function') {
          handles.push(marker.addListener('click', onClick))
          handles.push(marker.addListener('dragend', onDragEnd))
        }

        return {
          update(patch) {
            if (patch.position) {
              marker.position = { lat: patch.position.lat, lng: patch.position.lng }
            }
            if (patch.zIndex !== undefined) marker.zIndex = patch.zIndex
            if (patch.draggable !== undefined) marker.gmpDraggable = patch.draggable
            if (patch.visible !== undefined) marker.map = patch.visible ? nativeMap : null
            if (
              patch.element !== undefined ||
              patch.icon !== undefined ||
              patch.label !== undefined ||
              patch.angle !== undefined ||
              patch.offset !== undefined
            ) {
              element = patch.element !== undefined ? patch.element : element
              icon = patch.icon !== undefined ? patch.icon : icon
              label = patch.label !== undefined ? patch.label : label
              angle = patch.angle !== undefined ? patch.angle : angle
              offset = patch.offset !== undefined ? patch.offset : offset
              const nextContent = buildAdvancedMarkerContent({ element, icon, label, angle, offset })
              if (nextContent) marker.content = nextContent
            }
          },
          remove() {
            marker.removeEventListener?.('gmp-click', onClick)
            for (const h of handles) h?.remove?.()
            marker.map = null
          },
          getNativeInstance: () => marker,
        }
      },

      createPolyline(pInit: DriverPolylineInit): DriverPolyline {
        const line = new libs.Polyline({
          map: pInit.visible ? nativeMap : null,
          path: pInit.path.map((pt) => ({ lat: pt.lat, lng: pt.lng })),
          strokeColor: pInit.strokeColor,
          strokeWeight: pInit.strokeWeight,
          strokeOpacity: pInit.strokeOpacity,
        })
        return {
          update(patch) {
            if (patch.path) line.setPath?.(patch.path.map((pt) => ({ lat: pt.lat, lng: pt.lng })))
            const opts: Record<string, any> = {}
            if (patch.strokeColor !== undefined) opts.strokeColor = patch.strokeColor
            if (patch.strokeWeight !== undefined) opts.strokeWeight = patch.strokeWeight
            if (patch.strokeOpacity !== undefined) opts.strokeOpacity = patch.strokeOpacity
            if (Object.keys(opts).length) line.setOptions?.(opts)
            if (patch.visible !== undefined) line.setMap?.(patch.visible ? nativeMap : null)
          },
          onClick(cb) {
            const h = line.addListener?.('click', (e: any) => {
              cb({
                location: readGoogleLatLng(e?.latLng) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
                originalEvent: e,
              })
            })
            return () => h?.remove?.()
          },
          remove() {
            line.setMap?.(null)
          },
          getNativeInstance: () => line,
        }
      },

      createPolygon(pInit: DriverPolygonInit): DriverPolygon {
        const poly = new libs.Polygon({
          map: pInit.visible ? nativeMap : null,
          paths: pInit.path.map((pt) => ({ lat: pt.lat, lng: pt.lng })),
          strokeColor: pInit.strokeColor,
          strokeWeight: pInit.strokeWeight,
          strokeOpacity: pInit.strokeOpacity,
          fillColor: pInit.fillColor,
          fillOpacity: pInit.fillOpacity,
        })
        return {
          update(patch) {
            if (patch.path) poly.setPaths?.(patch.path.map((pt) => ({ lat: pt.lat, lng: pt.lng })))
            const opts: Record<string, any> = {}
            if (patch.strokeColor !== undefined) opts.strokeColor = patch.strokeColor
            if (patch.strokeWeight !== undefined) opts.strokeWeight = patch.strokeWeight
            if (patch.strokeOpacity !== undefined) opts.strokeOpacity = patch.strokeOpacity
            if (patch.fillColor !== undefined) opts.fillColor = patch.fillColor
            if (patch.fillOpacity !== undefined) opts.fillOpacity = patch.fillOpacity
            if (Object.keys(opts).length) poly.setOptions?.(opts)
            if (patch.visible !== undefined) poly.setVisible?.(patch.visible)
          },
          onClick(cb) {
            const h = poly.addListener?.('click', (e: any) => {
              cb({
                location: readGoogleLatLng(e?.latLng) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
                originalEvent: e,
              })
            })
            return () => h?.remove?.()
          },
          remove() {
            poly.setMap?.(null)
          },
          getNativeInstance: () => poly,
        }
      },

      createCircle(cInit: DriverCircleInit): DriverCircle {
        const circle = new libs.Circle({
          map: cInit.visible ? nativeMap : null,
          center: { lat: cInit.center.lat, lng: cInit.center.lng },
          radius: cInit.radius,
          strokeColor: cInit.strokeColor,
          strokeWeight: cInit.strokeWeight,
          strokeOpacity: cInit.strokeOpacity,
          fillColor: cInit.fillColor,
          fillOpacity: cInit.fillOpacity,
        })
        return {
          update(patch) {
            if (patch.center) circle.setCenter?.({ lat: patch.center.lat, lng: patch.center.lng })
            if (patch.radius !== undefined) circle.setRadius?.(patch.radius)
            const opts: Record<string, any> = {}
            if (patch.strokeColor !== undefined) opts.strokeColor = patch.strokeColor
            if (patch.strokeWeight !== undefined) opts.strokeWeight = patch.strokeWeight
            if (patch.strokeOpacity !== undefined) opts.strokeOpacity = patch.strokeOpacity
            if (patch.fillColor !== undefined) opts.fillColor = patch.fillColor
            if (patch.fillOpacity !== undefined) opts.fillOpacity = patch.fillOpacity
            if (Object.keys(opts).length) circle.setOptions?.(opts)
            if (patch.visible !== undefined) circle.setVisible?.(patch.visible)
          },
          remove() {
            circle.setMap?.(null)
          },
          getNativeInstance: () => circle,
        }
      },

      createInfoWindow(iInit: DriverInfoWindowInit): DriverInfoWindow {
        const iw = new libs.InfoWindow({
          content: iInit.content,
          position: { lat: iInit.position.lat, lng: iInit.position.lng },
          disableAutoPan: !iInit.autoPan,
          pixelOffset: iInit.offset && ns.Size ? new ns.Size(iInit.offset.x, iInit.offset.y) : undefined,
        })
        if (iInit.open) iw.open?.({ map: nativeMap })
        return {
          open: () => iw.open?.({ map: nativeMap }),
          close: () => iw.close?.(),
          update(patch) {
            if (patch.position) iw.setPosition?.({ lat: patch.position.lat, lng: patch.position.lng })
            if (patch.content !== undefined) iw.setContent?.(patch.content)
            if (patch.offset && ns.Size) iw.setOptions?.({ pixelOffset: new ns.Size(patch.offset.x, patch.offset.y) })
          },
          remove() {
            iw.close?.()
          },
          getNativeInstance: () => iw,
        }
      },

      destroy() {
        // Google Maps 无 destroy() 方法，监听与覆盖物已由 Core 清理
      },

      getNativeInstance: () => nativeMap,
    }
  }

  const createGoogleServiceDriver = (): ServiceDriver => {
    const predictionCache = new Map<string, any>()
    let sessionToken: any

    const getOrCreateSessionToken = (libs: LoadedGoogleLibs) => {
      if (!sessionToken && libs.AutocompleteSessionToken) {
        sessionToken = new libs.AutocompleteSessionToken()
      }
      return sessionToken
    }

    return {
      async search(keyword, searchOpts) {
        const ns = requireGlobal('google', () => globalRef().google?.maps)
        const libs = readLibsFromGlobals(ns, loadedLibs)
        const AutoSug = libs.AutocompleteSuggestion
        if (!AutoSug?.fetchAutocompleteSuggestions) {
          throw new MapError(
            'PROVIDER_NOT_READY',
            'Google Places API (New) AutocompleteSuggestion is unavailable; ensure "places" library is loaded and Places API (New) is enabled.',
            { vendor: 'google' },
          )
        }
        const region = searchOpts.region ?? options.region
        const req: Record<string, any> = {
          input: keyword,
          sessionToken: getOrCreateSessionToken(libs),
          ...(options.language ? { language: options.language } : {}),
          ...(region ? { includedRegionCodes: [region.toUpperCase()] } : {}),
        }
        let resp: any
        try {
          resp = await AutoSug.fetchAutocompleteSuggestions(req)
        } catch (err) {
          throw formatGooglePlacesError(err, 'SEARCH_FAILED')
        }
        const suggestions: any[] = resp?.suggestions ?? []
        const items: PoiItem[] = []
        for (const s of suggestions) {
          const pred = s?.placePrediction
          if (!pred) continue
          const id = cleanStr(pred.placeId)
          if (id) predictionCache.set(id, pred)
          const mainText = cleanStr(pred.mainText?.text)
          const fullText = cleanStr(pred.text?.text)
          items.push({
            id: id || undefined,
            name: mainText || fullText,
            address: fullText || mainText,
            needsDetail: true,
            raw: pred,
          })
        }
        return {
          items,
          page: searchOpts.page ?? 1,
          pageSize: searchOpts.pageSize ?? 10,
        }
      },

      async resolvePoiDetail(poi) {
        const ns = requireGlobal('google', () => globalRef().google?.maps)
        const libs = readLibsFromGlobals(ns, loadedLibs)
        const cached = poi.id ? predictionCache.get(poi.id) : undefined
        const place =
          cached && typeof cached.toPlace === 'function'
            ? cached.toPlace()
            : libs.Place && poi.id
              ? new libs.Place({ id: poi.id })
              : undefined

        if (!place || typeof place.fetchFields !== 'function') {
          throw new MapError(
            'PROVIDER_NOT_READY',
            'Google Places API (New) Place.fetchFields is unavailable',
            { vendor: 'google' },
          )
        }
        try {
          await place.fetchFields({
            fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
          })
        } catch (err) {
          throw formatGooglePlacesError(err, 'SEARCH_FAILED')
        } finally {
          // 官方推荐：选择一次候选并拉取详情后重置 sessionToken，开启新计费会话
          sessionToken = undefined
          if (poi.id) predictionCache.delete(poi.id)
        }
        const comps = parseAddressComponents(place.addressComponents)
        const loc = readGoogleLatLng(place.location)
        return {
          ...poi,
          name: cleanStr(place.displayName) || poi.name,
          address: cleanStr(place.formattedAddress) || poi.address,
          location: loc ?? poi.location,
          country: comps.country || poi.country,
          countryCode: comps.countryCode ?? poi.countryCode,
          province: comps.province || poi.province,
          city: comps.city || poi.city,
          district: comps.district || poi.district,
          needsDetail: false,
        }
      },

      async reverseGeocode(nativePos) {
        const ns = requireGlobal('google', () => globalRef().google?.maps)
        const libs = readLibsFromGlobals(ns, loadedLibs)
        const GeocoderCtor = libs.Geocoder
        if (!GeocoderCtor) {
          throw new MapError('PROVIDER_NOT_READY', 'google.maps.Geocoder is unavailable', {
            vendor: 'google',
          })
        }
        const geocoder = new GeocoderCtor()
        const location = { lat: nativePos.lat, lng: nativePos.lng }

        const results: any[] = await new Promise((resolve, reject) => {
          const maybePromise = geocoder.geocode({ location }, (res: any[], status: string) => {
            if (status === 'OK' && Array.isArray(res) && res.length > 0) {
              resolve(res)
            } else {
              reject(new MapError('GEOCODE_FAILED', `Google geocoder failed: ${status || 'UNKNOWN'}`, { vendor: 'google' }))
            }
          })
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(
              (r: any) => resolve(r?.results ?? []),
              (e: unknown) => reject(formatGooglePlacesError(e, 'GEOCODE_FAILED')),
            )
          }
        })

        const primary = results[0]
        if (!primary) {
          throw new MapError('GEOCODE_FAILED', 'Google geocoder returned empty results', {
            vendor: 'google',
          })
        }
        const comps = parseAddressComponents(primary.address_components)
        const addrComps: any[] = primary.address_components ?? []
        const find = (...types: string[]) =>
          addrComps.find((c) => Array.isArray(c?.types) && types.some((t) => c.types.includes(t)))
        const poiComp = find('point_of_interest', 'establishment', 'premise', 'natural_feature')
        const routeComp = find('route')
        const streetNumComp = find('street_number')
        const routeFull = routeComp
          ? `${cleanStr(routeComp.long_name)}${streetNumComp ? ` ${cleanStr(streetNumComp.long_name)}` : ''}`
          : ''
        const address = cleanStr(primary.formatted_address)
        const firstSeg = address.split(/[,，]/)[0]?.trim() ?? ''
        const name = cleanStr(poiComp?.long_name) || routeFull || firstSeg || address
        return {
          address,
          name,
          adcode: '',
          country: comps.country,
          countryCode: comps.countryCode,
          province: comps.province,
          city: comps.city,
          district: comps.district,
        }
      },

      destroy() {
        predictionCache.clear()
        sessionToken = undefined
      },
    }
  }

  return {
    vendor: 'google',
    nativeCrs: 'wgs84',
    defaultCrs: 'wgs84',
    capabilities: {
      pitch: true,
      rotation: true,
      nativeAdcode: false,
      domMarker: true,
      batchMarkerLayer: false,
      vectorCircle: true,
    },

    async load(signal) {
      await loadVendorScript({
        vendor: 'google',
        apiKey: options.apiKey,
        url: buildUrl(),
        signature,
        baseSignature,
        callbackName: cbName,
        loader: options.loader,
        signal,
        isReady: () => Boolean(globalRef().google?.maps?.importLibrary || globalRef().google?.maps?.Map),
        afterReady: ensureModernLibraries,
      })
    },

    createMapDriver: createGoogleMapDriver,
    createServiceDriver: () => createGoogleServiceDriver(),
  }
}
