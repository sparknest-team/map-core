/**
 * 高德地图（AMap JSAPI v2）薄驱动。
 * - 原生坐标系：`'gcj02'`（默认对外 `'gcj02'`）
 * - 支持开发期 `securityJsCode` 与生产推荐的 Nginx 代理模式 `serviceHost`
 * - 支持运行时 `AMap.plugin` 增量补载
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
import { globalRef, mergeUniqueStrings, readNativeLngLat, readNativePoint, requireGlobal } from '../shared'

export const DEFAULT_AMAP_PLUGINS = ['Geocoder', 'AutoComplete', 'PlaceSearch'] as const

export interface AmapProviderOptions {
  /** 高德 JSAPI Key（必填） */
  apiKey: string
  /** 开发期安全密钥（与 `serviceHost` 二选一；生产环境推荐 `serviceHost`） */
  securityJsCode?: string
  /** 官方生产推荐：Nginx 反向代理地址（如 `'https://your-domain.com/_AMapService'`） */
  serviceHost?: string
  /** 额外加载的高德插件（自动与默认内置 `Geocoder/AutoComplete/PlaceSearch` 并集去重） */
  plugins?: string[]
  /** 完整覆盖 SDK 地址 */
  sdkUrl?: string
  /** 脚本加载策略 */
  loader?: MapLoaderOptions
}

function normalizeAmapPlugins(extras?: readonly string[]): string[] {
  const norm = (list: readonly string[]) =>
    list
      .filter((n) => typeof n === 'string' && n.trim().length > 0)
      .map((n) => {
        const t = n.trim()
        return t.startsWith('AMap.') ? t : `AMap.${t}`
      })
  return mergeUniqueStrings(norm(DEFAULT_AMAP_PLUGINS), norm(extras ?? []))
}

async function waitForAmapPlugins(plugins: string[], timeoutMs: number): Promise<void> {
  const amap = () => globalRef().AMap
  const missing = () => plugins.filter((name) => !amap()?.[name.slice('AMap.'.length)])
  const initial = missing()
  if (!initial.length) return

  let done = false
  try {
    amap()?.plugin?.(initial, () => {
      done = true
    })
  } catch {
    for (const name of initial) {
      amap()?.plugin?.(name)
    }
  }
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (done || !missing().length) return
    await new Promise((r) => setTimeout(r, 50))
  }
}

function buildAmapIcon(ns: Record<string, any>, icon: NormalizedMarkerIcon): {
  icon: any
  offset?: any
  anchor?: string
} {
  if (typeof icon === 'string') {
    return { icon }
  }
  const size = icon.size && ns.Size ? new ns.Size(icon.size.width, icon.size.height) : undefined
  const origin = icon.origin && ns.Pixel ? new ns.Pixel(icon.origin.x, icon.origin.y) : ns.Pixel ? new ns.Pixel(0, 0) : undefined
  const built = ns.Icon
    ? new ns.Icon({
        image: icon.url,
        size,
        imageSize: size,
        imageOffset: origin,
      })
    : icon.url
  // 修复 v1.2 中只取 anchor.x 导致 anchor.y 被写死为 0 的缺陷
  if (icon.anchor && ns.Pixel) {
    return {
      icon: built,
      offset: new ns.Pixel(-icon.anchor.x, -icon.anchor.y),
      anchor: 'top-left',
    }
  }
  return { icon: built }
}

function createAmapMapDriver(container: HTMLElement, init: DriverMapInit): MapDriver {
  const ns = requireGlobal('amap', () => globalRef().AMap)
  let fallbackCenter: LngLat = init.center
  let fallbackZoom = init.zoom

  const params: Record<string, any> = {
    viewMode: '3D',
    resizeEnable: true,
    animateEnable: false,
    expandZoomRange: true,
    zoom: init.zoom,
    center: ns.LngLat ? new ns.LngLat(init.center.lng, init.center.lat) : [init.center.lng, init.center.lat],
    dragEnable: init.dragEnable,
    keyboardEnable: init.keyboardEnable,
    zoomEnable: init.zoomEnable,
    touchZoom: init.zoomEnable,
    scrollwheel: init.zoomEnable && init.scrollWheelZoom,
    doubleClickZoom: init.zoomEnable && init.doubleClickZoom,
  }
  if (init.mapStyle !== undefined) params.mapStyle = init.mapStyle
  if (init.pitch !== undefined) params.pitch = init.pitch
  if (init.rotation !== undefined) params.rotation = init.rotation

  const nativeMap = new ns.Map(container, params)

  const readCenter = (): LngLat => readNativeLngLat(nativeMap.getCenter?.()) ?? fallbackCenter
  const readZoom = (): number => {
    const z = nativeMap.getZoom?.()
    return typeof z === 'number' && Number.isFinite(z) ? z : fallbackZoom
  }

  return {
    bindEvents(cb: DriverEventCallbacks): () => void {
      const bindings: Array<[string, (...args: any[]) => void]> = [
        ['complete', () => cb.onTilesLoaded()],
        [
          'click',
          (e: any) => {
            const loc = readNativeLngLat(e?.lnglat) ?? readCenter()
            const px = readNativePoint(e?.pixel)
            cb.onClick({ location: loc, pixel: px, originalEvent: e })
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
      for (const [ev, fn] of bindings) nativeMap.on?.(ev, fn)
      return () => {
        for (const [ev, fn] of bindings) nativeMap.off?.(ev, fn)
      }
    },

    getCamera() {
      return {
        center: readCenter(),
        zoom: readZoom(),
        pitch: typeof nativeMap.getPitch === 'function' ? Number(nativeMap.getPitch()) || 0 : 0,
        rotation: typeof nativeMap.getRotation === 'function' ? Number(nativeMap.getRotation()) || 0 : 0,
      }
    },

    setCamera(opts) {
      const immediately = !opts.animate
      if (opts.center && typeof opts.zoom === 'number') {
        fallbackCenter = opts.center
        fallbackZoom = opts.zoom
        const pt = ns.LngLat ? new ns.LngLat(opts.center.lng, opts.center.lat) : [opts.center.lng, opts.center.lat]
        if (typeof nativeMap.setZoomAndCenter === 'function') {
          nativeMap.setZoomAndCenter(opts.zoom, pt, immediately, opts.durationMs)
        } else {
          nativeMap.setZoom?.(opts.zoom, immediately)
          nativeMap.setCenter?.(pt, immediately)
        }
      } else if (opts.center) {
        fallbackCenter = opts.center
        const pt = ns.LngLat ? new ns.LngLat(opts.center.lng, opts.center.lat) : [opts.center.lng, opts.center.lat]
        nativeMap.setCenter?.(pt, immediately, opts.durationMs)
      } else if (typeof opts.zoom === 'number') {
        fallbackZoom = opts.zoom
        const cur = nativeMap.getCenter?.()
        if (cur && typeof nativeMap.setZoomAndCenter === 'function') {
          nativeMap.setZoomAndCenter(opts.zoom, cur, immediately, opts.durationMs)
        } else {
          nativeMap.setZoom?.(opts.zoom, immediately, opts.durationMs)
        }
      }
      if (typeof opts.pitch === 'number') {
        nativeMap.setPitch?.(opts.pitch, immediately, opts.durationMs)
      }
      if (typeof opts.rotation === 'number') {
        nativeMap.setRotation?.(opts.rotation, immediately, opts.durationMs)
      }
    },

    getBounds() {
      const b = nativeMap.getBounds?.()
      const sw = readNativeLngLat(b?.getSouthWest?.()) ?? fallbackCenter
      const ne = readNativeLngLat(b?.getNorthEast?.()) ?? fallbackCenter
      return { southWest: sw, northEast: ne }
    },

    fitBounds(bounds, opts) {
      const sw = ns.LngLat
        ? new ns.LngLat(bounds.southWest.lng, bounds.southWest.lat)
        : [bounds.southWest.lng, bounds.southWest.lat]
      const ne = ns.LngLat
        ? new ns.LngLat(bounds.northEast.lng, bounds.northEast.lat)
        : [bounds.northEast.lng, bounds.northEast.lat]
      const nativeBounds = ns.Bounds ? new ns.Bounds(sw, ne) : [sw, ne]
      const immediately = !opts.animate
      const pad = Array.isArray(opts.padding) ? opts.padding : undefined
      if (pad && nativeMap.setBounds?.length >= 3) {
        nativeMap.setBounds(nativeBounds, immediately, pad, opts.maxZoom)
      } else {
        nativeMap.setBounds?.(nativeBounds, immediately)
      }
    },

    resize() {
      nativeMap.resize?.()
    },

    project(lngLat) {
      const pt = ns.LngLat ? new ns.LngLat(lngLat.lng, lngLat.lat) : [lngLat.lng, lngLat.lat]
      const raw =
        typeof nativeMap.lngLatToContainer === 'function'
          ? nativeMap.lngLatToContainer(pt)
          : nativeMap.lnglatToPixel?.(pt, readZoom())
      return readNativePoint(raw) ?? { x: 0, y: 0 }
    },

    unproject(point) {
      const px = ns.Pixel ? new ns.Pixel(point.x, point.y) : [point.x, point.y]
      const raw =
        typeof nativeMap.containerToLngLat === 'function'
          ? nativeMap.containerToLngLat(px)
          : nativeMap.pixelToLngLat?.(px, readZoom())
      return readNativeLngLat(raw) ?? fallbackCenter
    },

    setInteraction(opts) {
      const status: Record<string, boolean> = {}
      if (opts.dragEnable !== undefined) status.dragEnable = opts.dragEnable
      if (opts.zoomEnable !== undefined) {
        status.zoomEnable = opts.zoomEnable
        status.touchZoom = opts.zoomEnable
        status.scrollWheel = opts.zoomEnable
        status.doubleClickZoom = opts.zoomEnable
      }
      if (opts.scrollWheelZoom !== undefined) status.scrollWheel = opts.scrollWheelZoom
      if (opts.doubleClickZoom !== undefined) status.doubleClickZoom = opts.doubleClickZoom
      if (opts.keyboardEnable !== undefined) status.keyboardEnable = opts.keyboardEnable
      nativeMap.setStatus?.(status)
    },

    createMarker(mInit: DriverMarkerInit, callbacks: DriverMarkerCallbacks): DriverMarker {
      const params: Record<string, any> = {
        map: nativeMap,
        position: ns.LngLat ? new ns.LngLat(mInit.position.lng, mInit.position.lat) : [mInit.position.lng, mInit.position.lat],
        zIndex: mInit.zIndex,
        angle: mInit.angle,
        draggable: mInit.draggable,
        visible: mInit.visible,
      }
      if (mInit.element) {
        params.content = mInit.element
      } else if (mInit.icon) {
        Object.assign(params, buildAmapIcon(ns, mInit.icon))
      }
      if (mInit.offset && ns.Pixel && !params.offset) {
        params.offset = new ns.Pixel(mInit.offset.x, mInit.offset.y)
      }
      if (mInit.label) {
        params.label = { content: mInit.label }
      }
      const marker = new ns.Marker(params)

      const onClick = (e: any) => {
        const loc = readNativeLngLat(e?.lnglat) ?? readNativeLngLat(marker.getPosition?.()) ?? mInit.position
        callbacks.onClick({ location: loc, pixel: readNativePoint(e?.pixel), originalEvent: e })
      }
      const onDragEnd = (e: any) => {
        const loc = readNativeLngLat(e?.lnglat) ?? readNativeLngLat(marker.getPosition?.()) ?? mInit.position
        callbacks.onDragEnd({ location: loc, originalEvent: e })
      }
      marker.on?.('click', onClick)
      marker.on?.('dragend', onDragEnd)

      return {
        update(patch) {
          if (patch.position) {
            marker.setPosition?.(
              ns.LngLat ? new ns.LngLat(patch.position.lng, patch.position.lat) : [patch.position.lng, patch.position.lat],
            )
          }
          if (patch.element !== undefined) marker.setContent?.(patch.element)
          if (patch.icon !== undefined) {
            const built = buildAmapIcon(ns, patch.icon)
            marker.setIcon?.(built.icon)
            if (built.offset) marker.setOffset?.(built.offset)
            if (built.anchor) marker.setAnchor?.(built.anchor)
          }
          if (patch.label !== undefined) {
            marker.setLabel?.(patch.label ? { content: patch.label } : undefined)
          }
          if (patch.offset !== undefined && ns.Pixel) {
            marker.setOffset?.(new ns.Pixel(patch.offset.x, patch.offset.y))
          }
          if (patch.zIndex !== undefined) {
            marker.setzIndex?.(patch.zIndex)
            marker.setZIndex?.(patch.zIndex)
          }
          if (patch.angle !== undefined) marker.setAngle?.(patch.angle)
          if (patch.draggable !== undefined) marker.setDraggable?.(patch.draggable)
          if (patch.visible !== undefined) {
            if (patch.visible) marker.show?.()
            else marker.hide?.()
          }
        },
        remove() {
          marker.off?.('click', onClick)
          marker.off?.('dragend', onDragEnd)
          marker.setMap?.(null)
        },
        getNativeInstance: () => marker,
      }
    },

    createPolyline(pInit: DriverPolylineInit): DriverPolyline {
      const toPath = (pts: readonly LngLat[]) =>
        pts.map((pt) => (ns.LngLat ? new ns.LngLat(pt.lng, pt.lat) : [pt.lng, pt.lat]))
      const line = new ns.Polyline({
        map: nativeMap,
        path: toPath(pInit.path),
        strokeColor: pInit.strokeColor,
        strokeWeight: pInit.strokeWeight,
        strokeOpacity: pInit.strokeOpacity,
        strokeStyle: pInit.strokeStyle === 'dash' ? 'dashed' : 'solid',
        visible: pInit.visible,
      })
      return {
        update(patch) {
          if (patch.path) line.setPath?.(toPath(patch.path))
          const opts: Record<string, any> = {}
          if (patch.strokeColor !== undefined) opts.strokeColor = patch.strokeColor
          if (patch.strokeWeight !== undefined) opts.strokeWeight = patch.strokeWeight
          if (patch.strokeOpacity !== undefined) opts.strokeOpacity = patch.strokeOpacity
          if (patch.strokeStyle !== undefined) {
            opts.strokeStyle = patch.strokeStyle === 'dash' ? 'dashed' : 'solid'
          }
          if (Object.keys(opts).length) line.setOptions?.(opts)
          if (patch.visible !== undefined) {
            if (patch.visible) line.show?.()
            else line.hide?.()
          }
        },
        onClick(cb) {
          const handler = (e: any) => {
            cb({
              location: readNativeLngLat(e?.lnglat) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.pixel),
              originalEvent: e,
            })
          }
          line.on?.('click', handler)
          return () => line.off?.('click', handler)
        },
        remove() {
          line.setMap?.(null)
        },
        getNativeInstance: () => line,
      }
    },

    createPolygon(pInit: DriverPolygonInit): DriverPolygon {
      const toPath = (pts: readonly LngLat[]) =>
        pts.map((pt) => (ns.LngLat ? new ns.LngLat(pt.lng, pt.lat) : [pt.lng, pt.lat]))
      const poly = new ns.Polygon({
        map: nativeMap,
        path: toPath(pInit.path),
        strokeColor: pInit.strokeColor,
        strokeWeight: pInit.strokeWeight,
        strokeOpacity: pInit.strokeOpacity,
        strokeStyle: pInit.strokeStyle === 'dash' ? 'dashed' : 'solid',
        fillColor: pInit.fillColor,
        fillOpacity: pInit.fillOpacity,
        visible: pInit.visible,
      })
      return {
        update(patch) {
          if (patch.path) poly.setPath?.(toPath(patch.path))
          const opts: Record<string, any> = {}
          if (patch.strokeColor !== undefined) opts.strokeColor = patch.strokeColor
          if (patch.strokeWeight !== undefined) opts.strokeWeight = patch.strokeWeight
          if (patch.strokeOpacity !== undefined) opts.strokeOpacity = patch.strokeOpacity
          if (patch.strokeStyle !== undefined) {
            opts.strokeStyle = patch.strokeStyle === 'dash' ? 'dashed' : 'solid'
          }
          if (patch.fillColor !== undefined) opts.fillColor = patch.fillColor
          if (patch.fillOpacity !== undefined) opts.fillOpacity = patch.fillOpacity
          if (Object.keys(opts).length) poly.setOptions?.(opts)
          if (patch.visible !== undefined) {
            if (patch.visible) poly.show?.()
            else poly.hide?.()
          }
        },
        onClick(cb) {
          const handler = (e: any) => {
            cb({
              location: readNativeLngLat(e?.lnglat) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.pixel),
              originalEvent: e,
            })
          }
          poly.on?.('click', handler)
          return () => poly.off?.('click', handler)
        },
        remove() {
          poly.setMap?.(null)
        },
        getNativeInstance: () => poly,
      }
    },

    createCircle(cInit: DriverCircleInit): DriverCircle {
      const circle = new ns.Circle({
        map: nativeMap,
        center: ns.LngLat ? new ns.LngLat(cInit.center.lng, cInit.center.lat) : [cInit.center.lng, cInit.center.lat],
        radius: cInit.radius,
        strokeColor: cInit.strokeColor,
        strokeWeight: cInit.strokeWeight,
        strokeOpacity: cInit.strokeOpacity,
        strokeStyle: cInit.strokeStyle === 'dash' ? 'dashed' : 'solid',
        fillColor: cInit.fillColor,
        fillOpacity: cInit.fillOpacity,
        visible: cInit.visible,
      })
      return {
        update(patch) {
          if (patch.center) {
            circle.setCenter?.(
              ns.LngLat ? new ns.LngLat(patch.center.lng, patch.center.lat) : [patch.center.lng, patch.center.lat],
            )
          }
          if (patch.radius !== undefined) circle.setRadius?.(patch.radius)
          const opts: Record<string, any> = {}
          if (patch.strokeColor !== undefined) opts.strokeColor = patch.strokeColor
          if (patch.strokeWeight !== undefined) opts.strokeWeight = patch.strokeWeight
          if (patch.strokeOpacity !== undefined) opts.strokeOpacity = patch.strokeOpacity
          if (patch.strokeStyle !== undefined) {
            opts.strokeStyle = patch.strokeStyle === 'dash' ? 'dashed' : 'solid'
          }
          if (patch.fillColor !== undefined) opts.fillColor = patch.fillColor
          if (patch.fillOpacity !== undefined) opts.fillOpacity = patch.fillOpacity
          if (Object.keys(opts).length) circle.setOptions?.(opts)
          if (patch.visible !== undefined) {
            if (patch.visible) circle.show?.()
            else circle.hide?.()
          }
        },
        remove() {
          circle.setMap?.(null)
        },
        getNativeInstance: () => circle,
      }
    },

    createInfoWindow(iInit: DriverInfoWindowInit): DriverInfoWindow {
      let currentPos = iInit.position
      const iw = new ns.InfoWindow({
        content: iInit.content,
        autoMove: iInit.autoPan,
        offset: iInit.offset && ns.Pixel ? new ns.Pixel(iInit.offset.x, iInit.offset.y) : undefined,
        position: ns.LngLat ? new ns.LngLat(iInit.position.lng, iInit.position.lat) : [iInit.position.lng, iInit.position.lat],
      })
      if (iInit.open) {
        iw.open?.(
          nativeMap,
          ns.LngLat ? new ns.LngLat(currentPos.lng, currentPos.lat) : [currentPos.lng, currentPos.lat],
        )
      }
      return {
        open() {
          iw.open?.(
            nativeMap,
            ns.LngLat ? new ns.LngLat(currentPos.lng, currentPos.lat) : [currentPos.lng, currentPos.lat],
          )
        },
        close() {
          iw.close?.()
        },
        update(patch) {
          if (patch.position) {
            currentPos = patch.position
            iw.setPosition?.(
              ns.LngLat ? new ns.LngLat(currentPos.lng, currentPos.lat) : [currentPos.lng, currentPos.lat],
            )
          }
          if (patch.content !== undefined) iw.setContent?.(patch.content)
          if (patch.offset && ns.Pixel) iw.setOffset?.(new ns.Pixel(patch.offset.x, patch.offset.y))
        },
        remove() {
          iw.close?.()
          iw.setMap?.(null)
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

function createAmapServiceDriver(): ServiceDriver {
  return {
    async search(keyword, options) {
      const ns = requireGlobal('amap', () => globalRef().AMap)
      if (!ns.AutoComplete) {
        throw new MapError(
          'PROVIDER_NOT_READY',
          'AMap.AutoComplete plugin is not loaded; include "AutoComplete" in plugins',
          { vendor: 'amap' },
        )
      }
      const ac = new ns.AutoComplete({
        ...(options.city ? { city: options.city } : {}),
        ...(typeof options.cityLimit === 'boolean' ? { citylimit: options.cityLimit } : {}),
      })
      ac.setPageCapacity?.(options.pageSize ?? 10)
      ac.setPageIndex?.((options.page ?? 1) - 1)
      return new Promise((resolve, reject) => {
        ac.search(keyword, (status: string, results: any) => {
          if (status === 'complete' && Array.isArray(results?.tips)) {
            const items: PoiItem[] = []
            for (const tip of results.tips) {
              const loc = readNativeLngLat(tip?.location)
              if (!loc) continue
              items.push({
                id: cleanStr(tip.id) || undefined,
                name: cleanStr(tip.name),
                address: cleanStr(tip.address) || cleanStr(tip.district) || cleanStr(tip.name),
                district: cleanStr(tip.district) || undefined,
                adcode: cleanStr(tip.adcode) || undefined,
                location: loc,
                raw: tip,
              })
            }
            resolve({
              items,
              page: options.page ?? 1,
              pageSize: options.pageSize ?? 10,
            })
          } else if (status === 'no_data') {
            resolve({
              items: [],
              page: options.page ?? 1,
              pageSize: options.pageSize ?? 10,
            })
          } else {
            reject(
              new MapError(
                'SEARCH_FAILED',
                `AMap AutoComplete failed (status="${status}", info="${results?.info ?? 'UNKNOWN'}")`,
                { vendor: 'amap' },
              ),
            )
          }
        })
      })
    },

    async reverseGeocode(nativePos) {
      const ns = requireGlobal('amap', () => globalRef().AMap)
      if (!ns.Geocoder) {
        throw new MapError(
          'PROVIDER_NOT_READY',
          'AMap.Geocoder plugin is not loaded; include "Geocoder" in plugins',
          { vendor: 'amap' },
        )
      }
      return new Promise((resolve, reject) => {
        const geocoder = new ns.Geocoder({ radius: 1000, extensions: 'all' })
        const target = ns.LngLat ? new ns.LngLat(nativePos.lng, nativePos.lat) : [nativePos.lng, nativePos.lat]
        geocoder.getAddress(target, (status: string, result: any) => {
          const regeo = result?.regeocode
          if (status === 'complete' && result?.info === 'OK' && regeo) {
            const comp = regeo.addressComponent ?? {}
            const province = cleanStr(comp.province)
            const district = cleanStr(comp.district)
            const adcode = cleanStr(comp.adcode)
            const city = resolveChineseCity(province, comp.city, district, adcode)
            const address = cleanStr(regeo.formattedAddress)
            const streetFull = `${cleanStr(comp.street)}${cleanStr(comp.streetNumber)}`
            const name =
              cleanStr(regeo.aois?.[0]?.name) ||
              cleanStr(regeo.pois?.[0]?.name) ||
              cleanStr(comp.building) ||
              cleanStr(comp.neighborhood) ||
              streetFull ||
              address
            const country = cleanStr(comp.country) || (province || adcode ? '中国' : '')
            const countryCode = country === '中国' ? 'CN' : undefined
            resolve({ address, name, adcode, country, countryCode, province, city, district })
          } else {
            reject(
              new MapError(
                'GEOCODE_FAILED',
                `AMap geocoder failed (status="${status}", info="${result?.info ?? 'UNKNOWN'}")`,
                { vendor: 'amap' },
              ),
            )
          }
        })
      })
    },
  }
}

export function amap(options: AmapProviderOptions): MapProvider {
  const plugins = normalizeAmapPlugins(options.plugins)
  const baseSignature = JSON.stringify([
    'amap',
    options.apiKey,
    options.sdkUrl ?? '',
    options.serviceHost ?? '',
    options.securityJsCode ?? '',
  ])
  const signature = JSON.stringify([baseSignature, plugins])
  const url =
    options.sdkUrl ??
    `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(options.apiKey)}&plugin=${plugins.join(',')}`

  return {
    vendor: 'amap',
    nativeCrs: 'gcj02',
    defaultCrs: 'gcj02',
    capabilities: {
      pitch: true,
      rotation: true,
      nativeAdcode: true,
      domMarker: true,
      batchMarkerLayer: false,
      vectorCircle: true,
    },

    async load(signal) {
      await loadVendorScript({
        vendor: 'amap',
        apiKey: options.apiKey,
        url,
        signature,
        baseSignature,
        loader: options.loader,
        signal,
        isReady: () => Boolean(globalRef().AMap?.Map),
        beforeInject: () => {
          const g = globalRef()
          if (typeof window === 'undefined') return
          if (options.serviceHost) {
            g._AMapSecurityConfig = {
              ...g._AMapSecurityConfig,
              serviceHost: options.serviceHost,
            }
          } else if (options.securityJsCode) {
            g._AMapSecurityConfig = {
              ...g._AMapSecurityConfig,
              securityJsCode: options.securityJsCode,
            }
          }
        },
        afterReady: () => waitForAmapPlugins(plugins, options.loader?.timeoutMs ?? 15_000),
        onAlreadyLoaded: async (prevBaseSig) => {
          if (prevBaseSig === baseSignature && options.plugins?.length) {
            await waitForAmapPlugins(plugins, options.loader?.timeoutMs ?? 15_000)
            return true
          }
          return false
        },
      })
    },

    createMapDriver: createAmapMapDriver,
    createServiceDriver: () => createAmapServiceDriver(),
  }
}
