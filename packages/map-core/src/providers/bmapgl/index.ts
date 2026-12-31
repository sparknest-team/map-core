/**
 * 百度地图 WebGL (`BMapGL`) 薄驱动。
 * - 原生坐标系：`'bd09'`（默认对外 `'gcj02'`，由 Core `CoordCodec` 自动双向转换）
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
  ServiceDriver,
} from '../../driver/types'
import { loadVendorScript } from '../../loader/script-loader'
import { getCallbackName, globalRef, readNativeLngLat, readNativePoint, requireGlobal } from '../shared'

export interface BmapglProviderOptions {
  apiKey: string
  sdkUrl?: string
  loader?: MapLoaderOptions
}

function toBmapPoint(ns: Record<string, any>, pt: LngLat): any {
  return ns.Point ? new ns.Point(pt.lng, pt.lat) : { lng: pt.lng, lat: pt.lat }
}

function buildBmapIcon(ns: Record<string, any>, icon: NormalizedMarkerIcon): any {
  if (!ns.Icon) return typeof icon === 'string' ? icon : icon.url
  if (typeof icon === 'string') {
    return new ns.Icon(icon, ns.Size ? new ns.Size(32, 32) : undefined)
  }
  const size = icon.size && ns.Size ? new ns.Size(icon.size.width, icon.size.height) : ns.Size ? new ns.Size(32, 32) : undefined
  const opts: Record<string, any> = {}
  if (icon.anchor && ns.Size) opts.anchor = new ns.Size(icon.anchor.x, icon.anchor.y)
  return new ns.Icon(icon.url, size, opts)
}

function createBmapglMapDriver(container: HTMLElement, init: DriverMapInit): MapDriver {
  const ns = requireGlobal('bmapgl', () => globalRef().BMapGL)
  let fallbackCenter = init.center
  let fallbackZoom = init.zoom

  const nativeMap = new ns.Map(container, { resizeEnable: true })
  nativeMap.centerAndZoom?.(toBmapPoint(ns, init.center), init.zoom)
  if (init.pitch !== undefined) nativeMap.setTilt?.(init.pitch)
  if (init.rotation !== undefined) nativeMap.setHeading?.(init.rotation)
  if (init.dragEnable) nativeMap.enableDragging?.()
  else nativeMap.disableDragging?.()
  if (init.keyboardEnable) nativeMap.enableKeyboard?.()
  else nativeMap.disableKeyboard?.()
  if (init.zoomEnable && init.scrollWheelZoom) nativeMap.enableScrollWheelZoom?.()
  else nativeMap.disableScrollWheelZoom?.()
  if (init.zoomEnable && init.doubleClickZoom) nativeMap.enableDoubleClickZoom?.()
  else nativeMap.disableDoubleClickZoom?.()

  const readCenter = (): LngLat => readNativeLngLat(nativeMap.getCenter?.()) ?? fallbackCenter
  const readZoom = (): number => {
    const z = nativeMap.getZoom?.()
    return typeof z === 'number' && Number.isFinite(z) ? z : fallbackZoom
  }

  return {
    bindEvents(cb: DriverEventCallbacks): () => void {
      const bindings: Array<[string, (e: any) => void]> = [
        ['tilesloaded', () => cb.onTilesLoaded()],
        [
          'click',
          (e: any) => {
            const loc = readNativeLngLat(e?.latlng ?? e?.point) ?? readCenter()
            cb.onClick({ location: loc, pixel: readNativePoint(e?.pixel), originalEvent: e })
          },
        ],
        ['movestart', () => cb.onMoveStart(readCenter())],
        [
          'moveend',
          () => {
            const c = readCenter()
            fallbackCenter = c
            cb.onMoveEnd(c, readZoom())
          },
        ],
        [
          'zoomend',
          () => {
            const z = readZoom()
            fallbackZoom = z
            cb.onZoomEnd(z, readCenter())
          },
        ],
      ]
      for (const [ev, fn] of bindings) nativeMap.addEventListener?.(ev, fn)
      return () => {
        for (const [ev, fn] of bindings) nativeMap.removeEventListener?.(ev, fn)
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
      const noAnimation = !opts.animate
      if (opts.center && typeof opts.zoom === 'number') {
        fallbackCenter = opts.center
        fallbackZoom = opts.zoom
        nativeMap.centerAndZoom?.(toBmapPoint(ns, opts.center), opts.zoom)
      } else if (opts.center) {
        fallbackCenter = opts.center
        nativeMap.setCenter?.(toBmapPoint(ns, opts.center), { noAnimation })
      } else if (typeof opts.zoom === 'number') {
        fallbackZoom = opts.zoom
        const prev = readCenter()
        nativeMap.setZoom?.(opts.zoom, { noAnimation })
        nativeMap.setCenter?.(toBmapPoint(ns, prev), { noAnimation })
      }
      if (typeof opts.pitch === 'number') nativeMap.setTilt?.(opts.pitch)
      if (typeof opts.rotation === 'number') nativeMap.setHeading?.(opts.rotation)
    },

    getBounds() {
      const b = nativeMap.getBounds?.()
      return {
        southWest: readNativeLngLat(b?.getSouthWest?.()) ?? fallbackCenter,
        northEast: readNativeLngLat(b?.getNorthEast?.()) ?? fallbackCenter,
      }
    },

    fitBounds(bounds, opts) {
      const pts = [toBmapPoint(ns, bounds.southWest), toBmapPoint(ns, bounds.northEast)]
      const margins = Array.isArray(opts.padding) ? [...opts.padding] : undefined
      nativeMap.setViewport?.(pts, margins ? { margins } : undefined)
    },

    resize() {
      if (typeof nativeMap.checkResize === 'function') nativeMap.checkResize()
      else nativeMap.resize?.()
    },

    project(lngLat) {
      const pt = toBmapPoint(ns, lngLat)
      const raw = typeof nativeMap.pointToPixel === 'function' ? nativeMap.pointToPixel(pt) : undefined
      return readNativePoint(raw) ?? { x: 0, y: 0 }
    },

    unproject(point) {
      const px = ns.Pixel ? new ns.Pixel(point.x, point.y) : point
      const raw = typeof nativeMap.pixelToPoint === 'function' ? nativeMap.pixelToPoint(px) : undefined
      return readNativeLngLat(raw) ?? fallbackCenter
    },

    setInteraction(opts) {
      if (opts.dragEnable !== undefined) {
        if (opts.dragEnable) nativeMap.enableDragging?.()
        else nativeMap.disableDragging?.()
      }
      if (opts.keyboardEnable !== undefined) {
        if (opts.keyboardEnable) nativeMap.enableKeyboard?.()
        else nativeMap.disableKeyboard?.()
      }
      if (opts.zoomEnable !== undefined) {
        if (opts.zoomEnable) {
          nativeMap.enableScrollWheelZoom?.()
          nativeMap.enableDoubleClickZoom?.()
        } else {
          nativeMap.disableScrollWheelZoom?.()
          nativeMap.disableDoubleClickZoom?.()
        }
      }
      if (opts.scrollWheelZoom !== undefined) {
        if (opts.scrollWheelZoom) nativeMap.enableScrollWheelZoom?.()
        else nativeMap.disableScrollWheelZoom?.()
      }
      if (opts.doubleClickZoom !== undefined) {
        if (opts.doubleClickZoom) nativeMap.enableDoubleClickZoom?.()
        else nativeMap.disableDoubleClickZoom?.()
      }
    },

    createMarker(mInit: DriverMarkerInit, callbacks: DriverMarkerCallbacks): DriverMarker {
      const nativePos = toBmapPoint(ns, mInit.position)
      const markerOpts: Record<string, any> = {}
      if (mInit.offset && ns.Size) markerOpts.offset = new ns.Size(mInit.offset.x, mInit.offset.y)
      if (typeof mInit.angle === 'number') markerOpts.rotation = mInit.angle
      if (mInit.icon) markerOpts.icon = buildBmapIcon(ns, mInit.icon)

      let overlay: any
      if (mInit.element && !mInit.icon && ns.Label) {
        overlay = new ns.Label(mInit.element.outerHTML, { position: nativePos, offset: markerOpts.offset })
      } else {
        overlay = new ns.Marker(nativePos, markerOpts)
        if (mInit.label && ns.Label) overlay.setLabel?.(new ns.Label(mInit.label))
        if (mInit.draggable) overlay.enableDragging?.()
      }
      if (typeof mInit.zIndex === 'number') overlay.setZIndex?.(mInit.zIndex)
      if (!mInit.visible) overlay.hide?.()
      nativeMap.addOverlay?.(overlay)

      const onClick = (e: any) => {
        const loc = readNativeLngLat(e?.latlng ?? e?.point ?? overlay.getPosition?.()) ?? mInit.position
        callbacks.onClick({ location: loc, pixel: readNativePoint(e?.pixel), originalEvent: e })
      }
      const onDragEnd = (e: any) => {
        const loc = readNativeLngLat(e?.latlng ?? e?.point ?? overlay.getPosition?.()) ?? mInit.position
        callbacks.onDragEnd({ location: loc, originalEvent: e })
      }
      overlay.addEventListener?.('click', onClick)
      overlay.addEventListener?.('dragend', onDragEnd)

      return {
        update(patch) {
          if (patch.position) overlay.setPosition?.(toBmapPoint(ns, patch.position))
          if (patch.icon) overlay.setIcon?.(buildBmapIcon(ns, patch.icon))
          if (patch.angle !== undefined) overlay.setRotation?.(patch.angle)
          if (patch.zIndex !== undefined) overlay.setZIndex?.(patch.zIndex)
          if (patch.element !== undefined) overlay.setContent?.(patch.element.outerHTML)
          if (patch.label !== undefined && ns.Label) overlay.setLabel?.(new ns.Label(patch.label))
          if (patch.draggable !== undefined) {
            if (patch.draggable) overlay.enableDragging?.()
            else overlay.disableDragging?.()
          }
          if (patch.visible !== undefined) {
            if (patch.visible) overlay.show?.()
            else overlay.hide?.()
          }
        },
        remove() {
          overlay.removeEventListener?.('click', onClick)
          overlay.removeEventListener?.('dragend', onDragEnd)
          nativeMap.removeOverlay?.(overlay)
        },
        getNativeInstance: () => overlay,
      }
    },

    createPolyline(pInit: DriverPolylineInit): DriverPolyline {
      const line = new ns.Polyline(
        pInit.path.map((pt) => toBmapPoint(ns, pt)),
        {
          strokeColor: pInit.strokeColor,
          strokeWeight: pInit.strokeWeight,
          strokeOpacity: pInit.strokeOpacity,
          strokeStyle: pInit.strokeStyle === 'dash' ? 'dashed' : 'solid',
        },
      )
      if (!pInit.visible) line.hide?.()
      nativeMap.addOverlay?.(line)
      return {
        update(patch) {
          if (patch.path) line.setPath?.(patch.path.map((pt) => toBmapPoint(ns, pt)))
          if (patch.strokeColor !== undefined) line.setStrokeColor?.(patch.strokeColor)
          if (patch.strokeWeight !== undefined) line.setStrokeWeight?.(patch.strokeWeight)
          if (patch.strokeOpacity !== undefined) line.setStrokeOpacity?.(patch.strokeOpacity)
          if (patch.strokeStyle !== undefined) {
            line.setStrokeStyle?.(patch.strokeStyle === 'dash' ? 'dashed' : 'solid')
          }
          if (patch.visible !== undefined) {
            if (patch.visible) line.show?.()
            else line.hide?.()
          }
        },
        onClick(cb) {
          const handler = (e: any) => {
            cb({
              location: readNativeLngLat(e?.latlng ?? e?.point) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.pixel),
              originalEvent: e,
            })
          }
          line.addEventListener?.('click', handler)
          return () => line.removeEventListener?.('click', handler)
        },
        remove() {
          nativeMap.removeOverlay?.(line)
        },
        getNativeInstance: () => line,
      }
    },

    createPolygon(pInit: DriverPolygonInit): DriverPolygon {
      const poly = new ns.Polygon(
        pInit.path.map((pt) => toBmapPoint(ns, pt)),
        {
          strokeColor: pInit.strokeColor,
          strokeWeight: pInit.strokeWeight,
          strokeOpacity: pInit.strokeOpacity,
          strokeStyle: pInit.strokeStyle === 'dash' ? 'dashed' : 'solid',
          fillColor: pInit.fillColor,
          fillOpacity: pInit.fillOpacity,
        },
      )
      if (!pInit.visible) poly.hide?.()
      nativeMap.addOverlay?.(poly)
      return {
        update(patch) {
          if (patch.path) poly.setPath?.(patch.path.map((pt) => toBmapPoint(ns, pt)))
          if (patch.strokeColor !== undefined) poly.setStrokeColor?.(patch.strokeColor)
          if (patch.strokeWeight !== undefined) poly.setStrokeWeight?.(patch.strokeWeight)
          if (patch.strokeOpacity !== undefined) poly.setStrokeOpacity?.(patch.strokeOpacity)
          if (patch.fillColor !== undefined) poly.setFillColor?.(patch.fillColor)
          if (patch.fillOpacity !== undefined) poly.setFillOpacity?.(patch.fillOpacity)
          if (patch.visible !== undefined) {
            if (patch.visible) poly.show?.()
            else poly.hide?.()
          }
        },
        onClick(cb) {
          const handler = (e: any) => {
            cb({
              location: readNativeLngLat(e?.latlng ?? e?.point) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.pixel),
              originalEvent: e,
            })
          }
          poly.addEventListener?.('click', handler)
          return () => poly.removeEventListener?.('click', handler)
        },
        remove() {
          nativeMap.removeOverlay?.(poly)
        },
        getNativeInstance: () => poly,
      }
    },

    createCircle(cInit: DriverCircleInit): DriverCircle {
      const circle = new ns.Circle(toBmapPoint(ns, cInit.center), cInit.radius, {
        strokeColor: cInit.strokeColor,
        strokeWeight: cInit.strokeWeight,
        strokeOpacity: cInit.strokeOpacity,
        strokeStyle: cInit.strokeStyle === 'dash' ? 'dashed' : 'solid',
        fillColor: cInit.fillColor,
        fillOpacity: cInit.fillOpacity,
      })
      if (!cInit.visible) circle.hide?.()
      nativeMap.addOverlay?.(circle)
      return {
        update(patch) {
          if (patch.center) circle.setCenter?.(toBmapPoint(ns, patch.center))
          if (patch.radius !== undefined) circle.setRadius?.(patch.radius)
          if (patch.strokeColor !== undefined) circle.setStrokeColor?.(patch.strokeColor)
          if (patch.strokeWeight !== undefined) circle.setStrokeWeight?.(patch.strokeWeight)
          if (patch.fillColor !== undefined) circle.setFillColor?.(patch.fillColor)
          if (patch.fillOpacity !== undefined) circle.setFillOpacity?.(patch.fillOpacity)
          if (patch.visible !== undefined) {
            if (patch.visible) circle.show?.()
            else circle.hide?.()
          }
        },
        remove() {
          nativeMap.removeOverlay?.(circle)
        },
        getNativeInstance: () => circle,
      }
    },

    createInfoWindow(iInit: DriverInfoWindowInit): DriverInfoWindow {
      let currentPos = iInit.position
      const iw = new ns.InfoWindow(iInit.content, {
        enableAutoPan: iInit.autoPan,
        offset: iInit.offset && ns.Size ? new ns.Size(iInit.offset.x, iInit.offset.y) : undefined,
      })
      if (iInit.open) {
        nativeMap.openInfoWindow?.(iw, toBmapPoint(ns, currentPos))
      }
      return {
        open() {
          nativeMap.openInfoWindow?.(iw, toBmapPoint(ns, currentPos))
        },
        close() {
          nativeMap.closeInfoWindow?.()
        },
        update(patch) {
          if (patch.content !== undefined) iw.setContent?.(patch.content)
          if (patch.position) {
            currentPos = patch.position
            iw.setPosition?.(toBmapPoint(ns, currentPos))
          }
        },
        remove() {
          nativeMap.closeInfoWindow?.()
        },
        getNativeInstance: () => iw,
      }
    },

    destroy() {
      nativeMap.destroy?.()
    },

    getNativeInstance: () => nativeMap,
  }
}

function createBmapglServiceDriver(mapDriver?: MapDriver): ServiceDriver {
  return {
    async search(keyword, options) {
      const ns = requireGlobal('bmapgl', () => globalRef().BMapGL)
      if (!ns.LocalSearch) {
        throw new MapError('PROVIDER_NOT_READY', 'BMapGL.LocalSearch is unavailable', {
          vendor: 'bmapgl',
        })
      }
      const target = options.city || mapDriver?.getNativeInstance() || '全国'
      return new Promise((resolve) => {
        const localSearch = new ns.LocalSearch(target, {
          onSearchComplete(results: any) {
            const count = results?.getCurrentNumPois?.() ?? 0
            const items: PoiItem[] = []
            for (let i = 0; i < count; i++) {
              const poi = results.getPoi(i)
              const loc = readNativeLngLat(poi?.point)
              items.push({
                id: cleanStr(poi?.uid) || undefined,
                name: cleanStr(poi?.title),
                address: cleanStr(poi?.address) || cleanStr(poi?.title),
                city: cleanStr(poi?.city) || undefined,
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
        })
        localSearch.setPageCapacity?.(options.pageSize ?? 10)
        localSearch.setPageIndex?.(Math.max(0, (options.page ?? 1) - 1))
        localSearch.search(keyword, { forceLocal: Boolean(options.cityLimit) })
      })
    },

    async reverseGeocode(nativePos) {
      const ns = requireGlobal('bmapgl', () => globalRef().BMapGL)
      if (!ns.Geocoder) {
        throw new MapError('PROVIDER_NOT_READY', 'BMapGL.Geocoder is unavailable', {
          vendor: 'bmapgl',
        })
      }
      return new Promise((resolve, reject) => {
        const geocoder = new ns.Geocoder()
        geocoder.getLocation(toBmapPoint(ns, nativePos), (res: any) => {
          const comp = res?.addressComponents ?? res?.content?.address_detail
          const detail = res?.content?.address_detail
          const address = cleanStr(res?.address)
          if (res && (address || comp)) {
            const province = cleanStr(comp?.province)
            const district = cleanStr(comp?.district)
            const adcode = cleanStr(detail?.adcode ?? comp?.adcode)
            const city = resolveChineseCity(province, comp?.city, district, adcode)
            const streetFull = `${cleanStr(comp?.street)}${cleanStr(comp?.streetNumber ?? comp?.street_number)}`
            const name =
              cleanStr(res?.surroundingPois?.[0]?.title) ||
              cleanStr(res?.content?.poi_desc) ||
              streetFull ||
              address
            const country = cleanStr(detail?.country ?? comp?.country) || (province || adcode ? '中国' : '')
            const countryCode = country === '中国' ? 'CN' : undefined
            resolve({ address, name, adcode, country, countryCode, province, city, district })
          } else {
            reject(
              new MapError('GEOCODE_FAILED', 'BMapGL geocoder returned empty result', {
                vendor: 'bmapgl',
              }),
            )
          }
        })
      })
    },
  }
}

export function bmapgl(options: BmapglProviderOptions): MapProvider {
  const cbName = getCallbackName('bmapgl')
  const baseSignature = JSON.stringify(['bmapgl', options.apiKey, options.sdkUrl ?? ''])
  const url =
    options.sdkUrl ??
    `https://api.map.baidu.com/api?v=1.0&type=webgl&ak=${encodeURIComponent(options.apiKey)}&callback=${cbName}`

  return {
    vendor: 'bmapgl',
    nativeCrs: 'bd09',
    defaultCrs: 'gcj02',
    capabilities: {
      pitch: true,
      rotation: true,
      nativeAdcode: false,
      domMarker: false,
      batchMarkerLayer: false,
      vectorCircle: true,
    },

    async load(signal) {
      await loadVendorScript({
        vendor: 'bmapgl',
        apiKey: options.apiKey,
        url,
        signature: baseSignature,
        baseSignature,
        callbackName: cbName,
        loader: options.loader,
        signal,
        isReady: () => Boolean(globalRef().BMapGL?.Map),
      })
    },

    createMapDriver: createBmapglMapDriver,
    createServiceDriver: (mapDriver) => createBmapglServiceDriver(mapDriver),
  }
}
