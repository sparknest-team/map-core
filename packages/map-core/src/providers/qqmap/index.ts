/**
 * 腾讯地图 2D V2 (`qq.maps`) 薄驱动。
 * - 原生坐标系：`'gcj02'`（默认对外 `'gcj02'`）
 * - 注意：qq.maps 的 LatLng 构造参数为 `(lat, lng)`
 */
import { MapError } from '../../core/errors'
import type { LngLat } from '../../core/geo'
import { cleanStr, resolveChineseCity } from '../../core/geocoder-pipeline'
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
  RawGeocodeResult,
  ServiceDriver,
} from '../../driver/types'
import { loadVendorScript } from '../../loader/script-loader'
import {
  getCallbackName,
  globalRef,
  mergeUniqueStrings,
  readNativeLngLat,
  readNativePoint,
  requireGlobal,
} from '../shared'
import { ensureOverlayInfoWindowCtor } from './overlay-info-window'

export const DEFAULT_QQMAP_LIBRARIES = ['place', 'geometry'] as const

export interface QqmapProviderOptions {
  apiKey: string
  libraries?: string[]
  sdkUrl?: string
  loader?: MapLoaderOptions
}

function toQqLatLng(ns: Record<string, any>, pt: LngLat): any {
  return ns.LatLng ? new ns.LatLng(pt.lat, pt.lng) : { lat: pt.lat, lng: pt.lng }
}

function createQqmapIcon(ns: Record<string, any>, icon: NormalizedMarkerIcon): any {
  if (typeof icon === 'string') return icon
  if (!ns.MarkerImage) return icon.url
  const size = icon.size && ns.Size ? new ns.Size(icon.size.width, icon.size.height) : null
  const origin = icon.origin && ns.Point ? new ns.Point(icon.origin.x, icon.origin.y) : null
  const anchor = icon.anchor && ns.Point ? new ns.Point(icon.anchor.x, icon.anchor.y) : null
  return new ns.MarkerImage(icon.url, size, origin, anchor, size)
}

function createQqmapMapDriver(container: HTMLElement, init: DriverMapInit, nonce?: string): MapDriver {
  const ns = requireGlobal('qqmap', () => globalRef().qq?.maps)
  let fallbackCenter = init.center
  let fallbackZoom = init.zoom
  let lastIdleCenter = init.center

  const nativeMap = new ns.Map(container, {
    center: toQqLatLng(ns, init.center),
    zoom: init.zoom,
    mapStyleId: typeof init.mapStyle === 'string' ? init.mapStyle : undefined,
    draggable: init.dragEnable,
    keyboardShortcuts: init.keyboardEnable,
    zoomEnable: init.zoomEnable,
    scrollwheel: init.zoomEnable && init.scrollWheelZoom,
    disableDoubleClickZoom: !(init.zoomEnable && init.doubleClickZoom),
    zoomControl: false,
    panControl: false,
    scaleControl: false,
    mapTypeControl: false,
  })

  const readCenter = (): LngLat => readNativeLngLat(nativeMap.getCenter?.()) ?? fallbackCenter
  const readZoom = (): number => {
    const z = nativeMap.getZoom?.()
    return typeof z === 'number' && Number.isFinite(z) ? z : fallbackZoom
  }

  return {
    bindEvents(cb: DriverEventCallbacks): () => void {
      const addListener = ns.event?.addListener
      const removeListener = ns.event?.removeListener
      if (typeof addListener !== 'function') return () => {}

      const handles = [
        addListener(nativeMap, 'tilesloaded', () => cb.onTilesLoaded()),
        addListener(nativeMap, 'click', (e: any) => {
          const loc = readNativeLngLat(e?.latLng) ?? readCenter()
          cb.onClick({ location: loc, pixel: readNativePoint(e?.pixel), originalEvent: e })
        }),
        addListener(nativeMap, 'dragstart', () => cb.onMoveStart(readCenter())),
        addListener(nativeMap, 'idle', () => {
          const c = readCenter()
          if (Math.abs(c.lng - lastIdleCenter.lng) < 1e-9 && Math.abs(c.lat - lastIdleCenter.lat) < 1e-9) {
            return
          }
          lastIdleCenter = c
          fallbackCenter = c
          cb.onMoveEnd(c, readZoom())
        }),
        addListener(nativeMap, 'zoom_changed', () => {
          const z = readZoom()
          fallbackZoom = z
          cb.onZoomEnd(z, readCenter())
        }),
      ]
      return () => {
        if (typeof removeListener !== 'function') return
        for (const h of handles) {
          if (h) removeListener(h)
        }
      }
    },

    getCamera() {
      return { center: readCenter(), zoom: readZoom(), pitch: 0, rotation: 0 }
    },

    setCamera(opts) {
      if (typeof opts.zoom === 'number') {
        fallbackZoom = opts.zoom
        const prevCenter = opts.center ?? readCenter()
        nativeMap.setZoom?.(opts.zoom)
        nativeMap.setCenter?.(toQqLatLng(ns, prevCenter))
        fallbackCenter = prevCenter
        lastIdleCenter = prevCenter
      } else if (opts.center) {
        fallbackCenter = opts.center
        lastIdleCenter = opts.center
        nativeMap.setCenter?.(toQqLatLng(ns, opts.center))
      }
    },

    getBounds() {
      const b = nativeMap.getBounds?.()
      return {
        southWest: readNativeLngLat(b?.getSouthWest?.()) ?? fallbackCenter,
        northEast: readNativeLngLat(b?.getNorthEast?.()) ?? fallbackCenter,
      }
    },

    fitBounds(bounds, opts) {
      const nativeBounds = ns.LatLngBounds
        ? new ns.LatLngBounds(toQqLatLng(ns, bounds.southWest), toQqLatLng(ns, bounds.northEast))
        : undefined
      const pad = Array.isArray(opts.padding) ? Math.max(...opts.padding) : 0
      if (nativeBounds) nativeMap.fitBounds?.(nativeBounds, pad)
    },

    resize() {
      ns.event?.trigger?.(nativeMap, 'resize')
    },

    project(lngLat) {
      const proj = nativeMap.getProjection?.()
      const pt = toQqLatLng(ns, lngLat)
      const raw = proj?.fromLatLngToContainerPixel
        ? proj.fromLatLngToContainerPixel(pt)
        : proj?.fromLatLngToPoint?.(pt)
      return readNativePoint(raw) ?? { x: 0, y: 0 }
    },

    unproject(point) {
      const proj = nativeMap.getProjection?.()
      const px = ns.Point ? new ns.Point(point.x, point.y) : point
      const raw = proj?.fromContainerPixelToLatLng
        ? proj.fromContainerPixelToLatLng(px)
        : proj?.fromPointToLatLng?.(px)
      return readNativeLngLat(raw) ?? fallbackCenter
    },

    setInteraction(opts) {
      const patch: Record<string, any> = {}
      if (opts.dragEnable !== undefined) patch.draggable = opts.dragEnable
      if (opts.keyboardEnable !== undefined) patch.keyboardShortcuts = opts.keyboardEnable
      if (opts.zoomEnable !== undefined) {
        patch.zoomEnable = opts.zoomEnable
        patch.scrollwheel = opts.zoomEnable
        patch.disableDoubleClickZoom = !opts.zoomEnable
      }
      if (opts.scrollWheelZoom !== undefined) patch.scrollwheel = opts.scrollWheelZoom
      if (opts.doubleClickZoom !== undefined) patch.disableDoubleClickZoom = !opts.doubleClickZoom
      nativeMap.setOptions?.(patch)
    },

    createMarker(mInit: DriverMarkerInit, callbacks: DriverMarkerCallbacks): DriverMarker {
      const markerOpts: Record<string, any> = {
        map: mInit.visible ? nativeMap : null,
        position: toQqLatLng(ns, mInit.position),
        zIndex: mInit.zIndex,
        draggable: mInit.draggable,
        rotation: mInit.angle,
      }
      if (mInit.icon) markerOpts.icon = createQqmapIcon(ns, mInit.icon)
      if (mInit.label) markerOpts.title = mInit.label
      const marker = new ns.Marker(markerOpts)

      const addListener = ns.event?.addListener
      const removeListener = ns.event?.removeListener
      const handles: any[] = []
      if (typeof addListener === 'function') {
        handles.push(
          addListener(marker, 'click', (e: any) => {
            const loc = readNativeLngLat(e?.latLng) ?? readNativeLngLat(marker.getPosition?.()) ?? mInit.position
            callbacks.onClick({ location: loc, pixel: readNativePoint(e?.pixel), originalEvent: e })
          }),
          addListener(marker, 'dragend', (e: any) => {
            const loc = readNativeLngLat(e?.latLng) ?? readNativeLngLat(marker.getPosition?.()) ?? mInit.position
            callbacks.onDragEnd({ location: loc, originalEvent: e })
          }),
        )
      }

      return {
        update(patch) {
          if (patch.position) marker.setPosition?.(toQqLatLng(ns, patch.position))
          if (patch.icon) marker.setIcon?.(createQqmapIcon(ns, patch.icon))
          if (patch.zIndex !== undefined) marker.setZIndex?.(patch.zIndex)
          if (patch.angle !== undefined) marker.setRotation?.(patch.angle)
          if (patch.draggable !== undefined) marker.setDraggable?.(patch.draggable)
          if (patch.label !== undefined) marker.setTitle?.(patch.label)
          if (patch.visible !== undefined) marker.setMap?.(patch.visible ? nativeMap : null)
        },
        remove() {
          if (typeof removeListener === 'function') {
            for (const h of handles) if (h) removeListener(h)
          }
          marker.setMap?.(null)
        },
        getNativeInstance: () => marker,
      }
    },

    createPolyline(pInit: DriverPolylineInit): DriverPolyline {
      const line = new ns.Polyline({
        map: pInit.visible ? nativeMap : null,
        path: pInit.path.map((pt) => toQqLatLng(ns, pt)),
        strokeColor: pInit.strokeColor,
        strokeWeight: pInit.strokeWeight,
        strokeDashStyle: pInit.strokeStyle === 'dash' ? 'dash' : 'solid',
      })
      return {
        update(patch) {
          if (patch.path) line.setPath?.(patch.path.map((pt) => toQqLatLng(ns, pt)))
          if (patch.strokeColor !== undefined) line.setStrokeColor?.(patch.strokeColor)
          if (patch.strokeWeight !== undefined) line.setStrokeWeight?.(patch.strokeWeight)
          if (patch.strokeStyle !== undefined) {
            line.setStrokeDashStyle?.(patch.strokeStyle === 'dash' ? 'dash' : 'solid')
          }
          if (patch.visible !== undefined) line.setMap?.(patch.visible ? nativeMap : null)
        },
        onClick(cb) {
          const add = ns.event?.addListener
          const rem = ns.event?.removeListener
          if (typeof add !== 'function') return () => {}
          const h = add(line, 'click', (e: any) => {
            cb({
              location: readNativeLngLat(e?.latLng) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.pixel),
              originalEvent: e,
            })
          })
          return () => rem?.(h)
        },
        remove() {
          line.setMap?.(null)
        },
        getNativeInstance: () => line,
      }
    },

    createPolygon(pInit: DriverPolygonInit): DriverPolygon {
      const poly = new ns.Polygon({
        map: pInit.visible ? nativeMap : null,
        path: pInit.path.map((pt) => toQqLatLng(ns, pt)),
        strokeColor: pInit.strokeColor,
        strokeWeight: pInit.strokeWeight,
        strokeDashStyle: pInit.strokeStyle === 'dash' ? 'dash' : 'solid',
        fillColor: pInit.fillColor,
      })
      return {
        update(patch) {
          if (patch.path) poly.setPath?.(patch.path.map((pt) => toQqLatLng(ns, pt)))
          if (patch.strokeColor !== undefined) poly.setStrokeColor?.(patch.strokeColor)
          if (patch.strokeWeight !== undefined) poly.setStrokeWeight?.(patch.strokeWeight)
          if (patch.fillColor !== undefined) poly.setFillColor?.(patch.fillColor)
          if (patch.visible !== undefined) poly.setVisible?.(patch.visible)
        },
        onClick(cb) {
          const add = ns.event?.addListener
          const rem = ns.event?.removeListener
          if (typeof add !== 'function') return () => {}
          const h = add(poly, 'click', (e: any) => {
            cb({
              location: readNativeLngLat(e?.latLng) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.pixel),
              originalEvent: e,
            })
          })
          return () => rem?.(h)
        },
        remove() {
          poly.setMap?.(null)
        },
        getNativeInstance: () => poly,
      }
    },

    createCircle(cInit: DriverCircleInit): DriverCircle {
      const circle = new ns.Circle({
        map: cInit.visible ? nativeMap : null,
        center: toQqLatLng(ns, cInit.center),
        radius: cInit.radius,
        strokeColor: cInit.strokeColor,
        strokeWeight: cInit.strokeWeight,
        fillColor: cInit.fillColor,
      })
      return {
        update(patch) {
          if (patch.center) circle.setCenter?.(toQqLatLng(ns, patch.center))
          if (patch.radius !== undefined) circle.setRadius?.(patch.radius)
          if (patch.strokeColor !== undefined) circle.setStrokeColor?.(patch.strokeColor)
          if (patch.strokeWeight !== undefined) circle.setStrokeWeight?.(patch.strokeWeight)
          if (patch.fillColor !== undefined) circle.setFillColor?.(patch.fillColor)
          if (patch.visible !== undefined) circle.setVisible?.(patch.visible)
        },
        remove() {
          circle.setMap?.(null)
        },
        getNativeInstance: () => circle,
      }
    },

    createInfoWindow(iInit: DriverInfoWindowInit): DriverInfoWindow {
      const OverlayCtor = ensureOverlayInfoWindowCtor(ns, nonce)
      const iw = new OverlayCtor({
        position: toQqLatLng(ns, iInit.position),
        content: iInit.content,
        offset: iInit.offset,
        autoAdjust: iInit.autoPan,
        open: iInit.open,
      })
      iw.setMap?.(nativeMap)
      return {
        open: () => iw.open?.(),
        close: () => iw.close?.(),
        update(patch) {
          if (patch.position) iw.setPosition?.(toQqLatLng(ns, patch.position))
          if (patch.content !== undefined) iw.setContent?.(patch.content)
          if (patch.offset !== undefined) iw.setOffset?.(patch.offset)
        },
        remove() {
          iw.close?.()
          iw.setMap?.(null)
          iw.destroy?.()
        },
        getNativeInstance: () => iw,
      }
    },

    destroy() {
      // qq.maps V2 无 destroy 方法，事件与覆盖物已由 Core 清理
    },

    getNativeInstance: () => nativeMap,
  }
}

function createQqmapServiceDriver(): ServiceDriver {
  return {
    async search(keyword, options) {
      const ns = requireGlobal('qqmap', () => globalRef().qq?.maps)
      if (!ns.SearchService) {
        throw new MapError('PROVIDER_NOT_READY', 'qq.maps.SearchService is unavailable', {
          vendor: 'qqmap',
        })
      }
      return new Promise((resolve, reject) => {
        let settled = false
        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          reject(
            new MapError('TIMEOUT', 'qqmap SearchService request timed out', {
              vendor: 'qqmap',
              retriable: true,
            }),
          )
        }, 10_000)

        const svc = new ns.SearchService({
          location: options.city,
          autoExtend: typeof options.cityLimit === 'boolean' ? !options.cityLimit : undefined,
          pageCapacity: options.pageSize ?? 10,
          pageIndex: Math.max(0, (options.page ?? 1) - 1),
          complete(results: any) {
            if (settled) return
            if (results?.type === 'CITY_LIST') {
              const firstCity = results.detail?.cities?.[0]?.cityName
              if (firstCity) {
                svc.setLocation?.(firstCity)
                svc.search?.(keyword)
                return
              }
            }
            settled = true
            clearTimeout(timer)
            const pois: any[] = results?.detail?.pois ?? []
            const items: PoiItem[] = []
            for (const poi of pois) {
              const loc = readNativeLngLat(poi?.latLng)
              if (!loc) continue
              items.push({
                id: cleanStr(poi.id) || undefined,
                name: cleanStr(poi.name),
                address: cleanStr(poi.address) || cleanStr(poi.name),
                location: loc,
                raw: poi,
              })
            }
            resolve({
              items,
              page: options.page ?? 1,
              pageSize: options.pageSize ?? 10,
            })
          },
          error(err: unknown) {
            if (settled) return
            settled = true
            clearTimeout(timer)
            reject(
              new MapError('SEARCH_FAILED', `qqmap SearchService failed: ${String(err ?? '')}`, {
                vendor: 'qqmap',
                cause: err,
              }),
            )
          },
        })
        svc.search(keyword)
      })
    },

    async reverseGeocode(nativePos): Promise<RawGeocodeResult> {
      const ns = requireGlobal('qqmap', () => globalRef().qq?.maps)
      if (!ns.Geocoder) {
        throw new MapError('PROVIDER_NOT_READY', 'qq.maps.Geocoder is unavailable', {
          vendor: 'qqmap',
        })
      }
      return new Promise((resolve, reject) => {
        const geocoder = new ns.Geocoder({
          complete(result: any) {
            const detail = result?.detail
            if (detail && (detail.address || detail.addressComponents)) {
              const comp = detail.addressComponents ?? {}
              const province = cleanStr(comp.province)
              const district = cleanStr(comp.district)
              const adcode = cleanStr(detail.ad_info?.adcode ?? comp.adcode)
              const city = resolveChineseCity(province, comp.city, district, adcode)
              const address = cleanStr(detail.address)
              const streetFull = `${cleanStr(comp.street)}${cleanStr(comp.streetNumber)}`
              const name =
                cleanStr(detail.nearPois?.[0]?.name) ||
                cleanStr(detail.formattedAddresses?.recommend) ||
                streetFull ||
                address
              const country = cleanStr(comp.country || comp.nation) || (province || adcode ? '中国' : '')
              const countryCode = country === '中国' ? 'CN' : undefined
              resolve({ address, name, adcode, country, countryCode, province, city, district })
            } else {
              reject(new MapError('GEOCODE_FAILED', 'qqmap geocoder returned empty detail', { vendor: 'qqmap' }))
            }
          },
          error(err: unknown) {
            reject(
              new MapError('GEOCODE_FAILED', `qqmap geocoder failed: ${String(err ?? '')}`, {
                vendor: 'qqmap',
                cause: err,
              }),
            )
          },
        })
        geocoder.getAddress(toQqLatLng(ns, nativePos))
      })
    },
  }
}

export function qqmap(options: QqmapProviderOptions): MapProvider {
  const libraries = mergeUniqueStrings(DEFAULT_QQMAP_LIBRARIES, options.libraries)
  const cbName = getCallbackName('qqmap')
  const baseSignature = JSON.stringify(['qqmap', options.apiKey, options.sdkUrl ?? ''])
  const signature = JSON.stringify([baseSignature, libraries])
  const url =
    options.sdkUrl ??
    `https://map.qq.com/api/js?v=2.exp&callback=${cbName}&libraries=${libraries.join(',')}&key=${encodeURIComponent(options.apiKey)}`

  return {
    vendor: 'qqmap',
    nativeCrs: 'gcj02',
    defaultCrs: 'gcj02',
    capabilities: {
      pitch: false,
      rotation: false,
      nativeAdcode: false,
      domMarker: false,
      batchMarkerLayer: false,
      vectorCircle: true,
    },

    async load(signal) {
      await loadVendorScript({
        vendor: 'qqmap',
        apiKey: options.apiKey,
        url,
        signature,
        baseSignature,
        callbackName: cbName,
        loader: options.loader,
        signal,
        isReady: () => Boolean(globalRef().qq?.maps?.Map),
        afterReady: () => {
          const ns = globalRef().qq?.maps
          if (ns) ensureOverlayInfoWindowCtor(ns, options.loader?.nonce)
        },
      })
    },

    createMapDriver: (container, init) => createQqmapMapDriver(container, init, options.loader?.nonce),
    createServiceDriver: () => createQqmapServiceDriver(),
  }
}
