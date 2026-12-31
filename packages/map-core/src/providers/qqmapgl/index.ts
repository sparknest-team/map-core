/**
 * 腾讯地图 WebGL (`TMap`) 薄驱动。
 * - 原生坐标系：`'gcj02'`（默认对外 `'gcj02'`）
 * - 内置共享 `TMap.MultiMarker` 图层池（并直接暴露 `createMarkerLayer` 原生合批能力）
 * - 注意：`TMap.service.*` 在腾讯底层跨域调用 WebService 接口，需在控制台开启「WebServiceAPI（域名白名单）」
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
  DriverMarkerLayer,
  DriverMarkerLayerInit,
  DriverMarkerLayerItem,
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
import {
  getCallbackName,
  globalRef,
  mergeUniqueStrings,
  readNativeLngLat,
  readNativePoint,
  requireGlobal,
} from '../shared'
import { createDomMarkerOverlay, type DomMarkerOverlayInstance } from './dom-marker-overlay'

export const DEFAULT_QQMAPGL_LIBRARIES = ['service', 'geometry'] as const

export interface QqmapglProviderOptions {
  apiKey: string
  libraries?: string[]
  sdkUrl?: string
  loader?: MapLoaderOptions
}

function toTmapLatLng(ns: Record<string, any>, pt: LngLat): any {
  return ns.LatLng ? new ns.LatLng(pt.lat, pt.lng) : { lat: pt.lat, lng: pt.lng }
}

function toRgba(color: string, opacity: number): string {
  const alpha = Math.max(0, Math.min(1, Number.isFinite(opacity) ? opacity : 1))
  const trimmed = color.trim()
  if (/^rgba?\(/i.test(trimmed)) return trimmed
  const hex = trimmed.replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    const r = parseInt(hex[0] + hex[0], 16)
    const g = parseInt(hex[1] + hex[1], 16)
    const b = parseInt(hex[2] + hex[2], 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(0, 2), 16)
    const g = parseInt(hex.slice(2, 4), 16)
    const b = parseInt(hex.slice(4, 6), 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  return trimmed
}

function formatTmapServiceError(status: unknown, message: unknown, code: 'SEARCH_FAILED' | 'GEOCODE_FAILED'): MapError {
  const num = typeof status === 'number' ? status : Number(status)
  const msg = typeof message === 'string' && message ? message : 'unknown TMap.service error'
  if (num === 110 || num === 120 || num === 121 || /WebService|未被授权|key/i.test(msg)) {
    return new MapError(
      'PERMISSION_DENIED',
      `TMap.service error (status=${String(status)}: ${msg}). Enable "WebServiceAPI (域名白名单)" for this Key in Tencent LBS Console, or provide custom search/geocoder handlers.`,
      { vendor: 'qqmapgl' },
    )
  }
  return new MapError(code, `TMap.service failed (status=${String(status)}: ${msg})`, {
    vendor: 'qqmapgl',
  })
}

let seq = 0

function buildMarkerStyleProps(icon?: NormalizedMarkerIcon, offset?: { x: number; y: number }, angle?: number): Record<string, any> | undefined {
  if (!icon && !offset && typeof angle !== 'number') return undefined
  const styleProps: Record<string, any> = {}
  let width = 34
  let height = 50
  let anchorX: number | undefined
  let anchorY: number | undefined
  if (typeof icon === 'string') {
    styleProps.src = icon
  } else if (icon) {
    styleProps.src = icon.url
    if (icon.size) {
      width = Math.max(1, Math.round(icon.size.width))
      height = Math.max(1, Math.round(icon.size.height))
      styleProps.width = width
      styleProps.height = height
    }
    if (icon.anchor) {
      anchorX = icon.anchor.x
      anchorY = icon.anchor.y
    }
  }
  if (offset) {
    anchorX = (anchorX ?? width / 2) - offset.x
    anchorY = (anchorY ?? height) - offset.y
  }
  if (anchorX !== undefined && anchorY !== undefined) {
    styleProps.anchor = { x: anchorX, y: anchorY }
  }
  if (typeof angle === 'number' && Number.isFinite(angle)) {
    styleProps.rotate = ((angle % 360) + 360) % 360
  }
  return styleProps
}

class MarkerHub {
  private readonly buckets = new Map<
    number,
    {
      layer: any
      styles: Record<string, any>
      styleKeys: Map<string, string>
      entries: Map<string, { position: LngLat; styleId?: string; onClick: (e: any) => void }>
      clickHandler: (e: any) => void
    }
  >()

  constructor(private readonly ns: Record<string, any>, private readonly nativeMap: any) {}

  private ensureBucket(zIndex: number) {
    const existing = this.buckets.get(zIndex)
    if (existing) return existing
    const layer = new this.ns.MultiMarker({
      map: this.nativeMap,
      zIndex,
      styles: {},
      geometries: [],
    })
    const entries = new Map<string, { position: LngLat; styleId?: string; onClick: (e: any) => void }>()
    const clickHandler = (e: any) => {
      const id = e?.geometry?.id
      const hit = id ? entries.get(id) : undefined
      hit?.onClick(e)
    }
    layer.on?.('click', clickHandler)
    const bucket = {
      layer,
      styles: {} as Record<string, any>,
      styleKeys: new Map<string, string>(),
      entries,
      clickHandler,
    }
    this.buckets.set(zIndex, bucket)
    return bucket
  }

  private resolveStyle(
    bucket: ReturnType<MarkerHub['ensureBucket']>,
    icon?: NormalizedMarkerIcon,
    offset?: { x: number; y: number },
    angle?: number,
  ): string | undefined {
    const props = buildMarkerStyleProps(icon, offset, angle)
    if (!props) return undefined
    const key = JSON.stringify(props)
    const cached = bucket.styleKeys.get(key)
    if (cached) return cached
    const id = `sn_ms_${++seq}`
    bucket.styles[id] = this.ns.MarkerStyle ? new this.ns.MarkerStyle(props) : props
    bucket.styleKeys.set(key, id)
    bucket.layer.setStyles?.({ ...bucket.styles })
    return id
  }

  upsert(spec: {
    id: string
    zIndex: number
    position: LngLat
    icon?: NormalizedMarkerIcon
    offset?: { x: number; y: number }
    angle?: number
    onClick: (e: any) => void
  }): any {
    const bucket = this.ensureBucket(spec.zIndex)
    const styleId = this.resolveStyle(bucket, spec.icon, spec.offset, spec.angle)
    bucket.entries.set(spec.id, { position: spec.position, styleId, onClick: spec.onClick })
    const geom = {
      id: spec.id,
      ...(styleId ? { styleId } : {}),
      position: toTmapLatLng(this.ns, spec.position),
    }
    if (typeof bucket.layer.updateGeometries === 'function') {
      bucket.layer.updateGeometries([geom])
    } else if (typeof bucket.layer.setGeometries === 'function') {
      const all = Array.from(bucket.entries.entries()).map(([id, entry]) => ({
        id,
        ...(entry.styleId ? { styleId: entry.styleId } : {}),
        position: toTmapLatLng(this.ns, entry.position),
      }))
      bucket.layer.setGeometries(all)
    }
    return bucket.layer
  }

  remove(id: string, zIndex: number): void {
    const bucket = this.buckets.get(zIndex)
    if (!bucket || !bucket.entries.has(id)) return
    bucket.entries.delete(id)
    if (typeof bucket.layer.remove === 'function') {
      bucket.layer.remove([id])
    } else if (typeof bucket.layer.setGeometries === 'function') {
      const all = Array.from(bucket.entries.entries()).map(([gid, entry]) => ({
        id: gid,
        ...(entry.styleId ? { styleId: entry.styleId } : {}),
        position: toTmapLatLng(this.ns, entry.position),
      }))
      bucket.layer.setGeometries(all)
    }
    if (bucket.entries.size === 0 && zIndex !== 0) {
      bucket.layer.off?.('click', bucket.clickHandler)
      bucket.layer.setMap?.(null)
      bucket.layer.destroy?.()
      this.buckets.delete(zIndex)
    }
  }

  destroy(): void {
    for (const bucket of this.buckets.values()) {
      bucket.layer.off?.('click', bucket.clickHandler)
      bucket.layer.setMap?.(null)
      bucket.layer.destroy?.()
    }
    this.buckets.clear()
  }
}

function createQqmapglMapDriver(container: HTMLElement, init: DriverMapInit): MapDriver {
  const ns = requireGlobal('qqmapgl', () => globalRef().TMap)
  let fallbackCenter = init.center
  let fallbackZoom = init.zoom

  const nativeMap = new ns.Map(container, {
    center: toTmapLatLng(ns, init.center),
    zoom: init.zoom,
    pitch: init.pitch,
    rotation: init.rotation,
    mapStyleId: typeof init.mapStyle === 'string' ? init.mapStyle : undefined,
    draggable: init.dragEnable,
    scrollable: init.zoomEnable && init.scrollWheelZoom,
    doubleClickZoom: init.zoomEnable && init.doubleClickZoom,
    showControl: false,
  })

  const hub = new MarkerHub(ns, nativeMap)
  const readCenter = (): LngLat => readNativeLngLat(nativeMap.getCenter?.()) ?? fallbackCenter
  const readZoom = (): number => {
    const z = nativeMap.getZoom?.()
    return typeof z === 'number' && Number.isFinite(z) ? z : fallbackZoom
  }

  return {
    bindEvents(cb: DriverEventCallbacks): () => void {
      let zoomTimer: ReturnType<typeof setTimeout> | undefined
      const onTiles = () => cb.onTilesLoaded()
      const onClick = (e: any) => {
        const loc = readNativeLngLat(e?.latLng ?? e?.lngLat) ?? readCenter()
        cb.onClick({ location: loc, pixel: readNativePoint(e?.point ?? e?.pixel), originalEvent: e })
      }
      const onMoveStart = () => cb.onMoveStart(readCenter())
      const onMoveEnd = () => {
        const c = readCenter()
        fallbackCenter = c
        cb.onMoveEnd(c, readZoom())
      }
      const onZoom = () => {
        if (zoomTimer) clearTimeout(zoomTimer)
        zoomTimer = setTimeout(() => {
          zoomTimer = undefined
          const z = readZoom()
          fallbackZoom = z
          cb.onZoomEnd(z, readCenter())
        }, 80)
      }

      nativeMap.on?.('tilesloaded', onTiles)
      nativeMap.on?.('click', onClick)
      nativeMap.on?.('dragstart', onMoveStart)
      nativeMap.on?.('moveend', onMoveEnd)
      nativeMap.on?.('zoom_changed', onZoom)

      return () => {
        if (zoomTimer) clearTimeout(zoomTimer)
        nativeMap.off?.('tilesloaded', onTiles)
        nativeMap.off?.('click', onClick)
        nativeMap.off?.('dragstart', onMoveStart)
        nativeMap.off?.('moveend', onMoveEnd)
        nativeMap.off?.('zoom_changed', onZoom)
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
      if (opts.animate && typeof nativeMap.easeTo === 'function') {
        if (opts.center) fallbackCenter = opts.center
        if (typeof opts.zoom === 'number') fallbackZoom = opts.zoom
        nativeMap.easeTo(
          {
            ...(opts.center ? { center: toTmapLatLng(ns, opts.center) } : {}),
            ...(typeof opts.zoom === 'number' ? { zoom: opts.zoom } : {}),
            ...(typeof opts.pitch === 'number' ? { pitch: opts.pitch } : {}),
            ...(typeof opts.rotation === 'number' ? { rotation: opts.rotation } : {}),
          },
          opts.durationMs ? { duration: opts.durationMs } : undefined,
        )
        return
      }
      if (typeof opts.zoom === 'number') {
        fallbackZoom = opts.zoom
        const prev = opts.center ?? readCenter()
        nativeMap.setZoom?.(opts.zoom)
        nativeMap.setCenter?.(toTmapLatLng(ns, prev))
        fallbackCenter = prev
      } else if (opts.center) {
        fallbackCenter = opts.center
        nativeMap.setCenter?.(toTmapLatLng(ns, opts.center))
      }
      if (typeof opts.pitch === 'number') nativeMap.setPitch?.(opts.pitch)
      if (typeof opts.rotation === 'number') nativeMap.setRotation?.(opts.rotation)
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
        ? new ns.LatLngBounds(toTmapLatLng(ns, bounds.southWest), toTmapLatLng(ns, bounds.northEast))
        : undefined
      if (!nativeBounds) return
      const pad = Array.isArray(opts.padding)
        ? { top: opts.padding[0], right: opts.padding[1], bottom: opts.padding[2], left: opts.padding[3] }
        : undefined
      nativeMap.fitBounds?.(nativeBounds, pad ? { padding: pad } : undefined)
    },

    resize() {
      if (typeof nativeMap.resize === 'function') nativeMap.resize()
      else if (typeof window !== 'undefined') window.dispatchEvent(new Event('resize'))
    },

    project(lngLat) {
      const raw = nativeMap.projectToContainer?.(toTmapLatLng(ns, lngLat))
      return readNativePoint(raw) ?? { x: 0, y: 0 }
    },

    unproject(point) {
      const px = ns.Point ? new ns.Point(point.x, point.y) : point
      const raw = nativeMap.unprojectFromContainer?.(px)
      return readNativeLngLat(raw) ?? fallbackCenter
    },

    setInteraction(opts) {
      if (opts.dragEnable !== undefined) nativeMap.setDraggable?.(opts.dragEnable)
      if (opts.zoomEnable !== undefined) {
        nativeMap.setScrollable?.(opts.zoomEnable)
        nativeMap.setDoubleClickZoom?.(opts.zoomEnable)
      }
      if (opts.scrollWheelZoom !== undefined) nativeMap.setScrollable?.(opts.scrollWheelZoom)
      if (opts.doubleClickZoom !== undefined) nativeMap.setDoubleClickZoom?.(opts.doubleClickZoom)
    },

    createMarker(mInit: DriverMarkerInit, callbacks: DriverMarkerCallbacks): DriverMarker {
      const id = `sn_qqgl_m_${++seq}`
      let position = mInit.position
      let zIndex = mInit.zIndex ?? 0
      let icon = mInit.icon
      let offset = mInit.offset
      let angle = mInit.angle
      let visible = mInit.visible
      let domOverlay: DomMarkerOverlayInstance | undefined
      let nativeRef: any

      const handleClick = (e: any) => {
        const loc = readNativeLngLat(e?.latLng ?? e?.geometry?.position) ?? position
        callbacks.onClick({ location: loc, pixel: readNativePoint(e?.point ?? e?.pixel), originalEvent: e })
      }

      const mount = () => {
        if (!visible) return
        if (mInit.element || mInit.label) {
          domOverlay?.destroy()
          domOverlay = createDomMarkerOverlay(ns, {
            map: nativeMap,
            position: toTmapLatLng(ns, position),
            content: mInit.element ?? mInit.label ?? '',
            offset,
            zIndex: zIndex || 1,
            onClick: (ev) => handleClick({ originalEvent: ev }),
          })
          nativeRef = domOverlay
        } else {
          nativeRef = hub.upsert({ id, zIndex, position, icon, offset, angle, onClick: handleClick })
        }
      }
      mount()

      return {
        update(patch) {
          if (patch.position) position = patch.position
          if (patch.icon !== undefined) icon = patch.icon
          if (patch.offset !== undefined) offset = patch.offset
          if (patch.angle !== undefined) angle = patch.angle
          if (patch.visible !== undefined) visible = patch.visible
          if (patch.zIndex !== undefined && patch.zIndex !== zIndex) {
            if (!domOverlay) hub.remove(id, zIndex)
            zIndex = patch.zIndex
          }
          if (!visible) {
            if (domOverlay) domOverlay.setMap(null)
            else hub.remove(id, zIndex)
            return
          }
          if (patch.element !== undefined || patch.label !== undefined) {
            if (domOverlay) {
              domOverlay.setContent(patch.element ?? patch.label ?? '')
            } else {
              hub.remove(id, zIndex)
              domOverlay = createDomMarkerOverlay(ns, {
                map: nativeMap,
                position: toTmapLatLng(ns, position),
                content: patch.element ?? patch.label ?? '',
                offset,
                zIndex: zIndex || 1,
                onClick: (ev) => handleClick({ originalEvent: ev }),
              })
              nativeRef = domOverlay
            }
            return
          }
          if (domOverlay) {
            domOverlay.setMap(nativeMap)
            domOverlay.setPosition(toTmapLatLng(ns, position))
            domOverlay.setZIndex(zIndex || 1)
          } else {
            nativeRef = hub.upsert({ id, zIndex, position, icon, offset, angle, onClick: handleClick })
          }
        },
        remove() {
          if (domOverlay) {
            domOverlay.setMap(null)
            domOverlay.destroy()
            domOverlay = undefined
          } else {
            hub.remove(id, zIndex)
          }
        },
        getNativeInstance: () => nativeRef,
      }
    },

    createMarkerLayer(lInit: DriverMarkerLayerInit): DriverMarkerLayer {
      const styles: Record<string, any> = {}
      const styleKeys = new Map<string, string>()

      const buildGeoms = (items: readonly DriverMarkerLayerItem[]) =>
        items.map((item) => {
          const props = buildMarkerStyleProps(item.icon, item.offset, item.angle)
          let styleId: string | undefined
          if (props) {
            const key = JSON.stringify(props)
            styleId = styleKeys.get(key)
            if (!styleId) {
              styleId = `sn_layer_s_${++seq}`
              styles[styleId] = ns.MarkerStyle ? new ns.MarkerStyle(props) : props
              styleKeys.set(key, styleId)
            }
          }
          return {
            id: item.id,
            ...(styleId ? { styleId } : {}),
            position: toTmapLatLng(ns, item.position),
          }
        })

      const initialGeoms = buildGeoms(lInit.items)
      const layer = new ns.MultiMarker({
        map: lInit.visible ? nativeMap : null,
        zIndex: lInit.zIndex,
        styles: { ...styles },
        geometries: initialGeoms,
      })
      const onClick = (e: any) => {
        const id = e?.geometry?.id
        if (!id) return
        const loc = readNativeLngLat(e?.latLng ?? e?.geometry?.position) ?? { lng: 0, lat: 0 }
        lInit.onClick(id, { location: loc, pixel: readNativePoint(e?.point), originalEvent: e })
      }
      layer.on?.('click', onClick)

      return {
        setItems(items) {
          const geoms = buildGeoms(items)
          layer.setStyles?.({ ...styles })
          layer.setGeometries?.(geoms)
        },
        setVisible(visible) {
          layer.setMap?.(visible ? nativeMap : null)
        },
        remove() {
          layer.off?.('click', onClick)
          layer.setMap?.(null)
          layer.destroy?.()
        },
        getNativeInstance: () => layer,
      }
    },

    createPolyline(pInit: DriverPolylineInit): DriverPolyline {
      const id = `sn_qqgl_line_${++seq}`
      let style = {
        color: toRgba(pInit.strokeColor, pInit.strokeOpacity),
        width: pInit.strokeWeight,
        ...(pInit.strokeStyle === 'dash' ? { dashArray: [8, 6] } : {}),
      }
      let paths = pInit.path.map((pt) => toTmapLatLng(ns, pt))
      const line = new ns.MultiPolyline({
        map: pInit.visible ? nativeMap : null,
        styles: { default: ns.PolylineStyle ? new ns.PolylineStyle(style) : style },
        geometries: paths.length ? [{ id, styleId: 'default', paths }] : [],
      })
      return {
        update(patch) {
          if (patch.path) {
            paths = patch.path.map((pt) => toTmapLatLng(ns, pt))
            line.setGeometries?.(paths.length ? [{ id, styleId: 'default', paths }] : [])
          }
          if (
            patch.strokeColor !== undefined ||
            patch.strokeOpacity !== undefined ||
            patch.strokeWeight !== undefined ||
            patch.strokeStyle !== undefined
          ) {
            style = {
              color: patch.strokeColor !== undefined || patch.strokeOpacity !== undefined
                ? toRgba(patch.strokeColor ?? pInit.strokeColor, patch.strokeOpacity ?? pInit.strokeOpacity)
                : style.color,
              width: patch.strokeWeight ?? style.width,
              ...(patch.strokeStyle === 'dash' ? { dashArray: [8, 6] } : {}),
            }
            line.setStyles?.({ default: ns.PolylineStyle ? new ns.PolylineStyle(style) : style })
          }
          if (patch.visible !== undefined) line.setMap?.(patch.visible ? nativeMap : null)
        },
        onClick(cb) {
          const handler = (e: any) => {
            cb({
              location: readNativeLngLat(e?.latLng) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.point),
              originalEvent: e,
            })
          }
          line.on?.('click', handler)
          return () => line.off?.('click', handler)
        },
        remove() {
          line.setMap?.(null)
          line.destroy?.()
        },
        getNativeInstance: () => line,
      }
    },

    createPolygon(pInit: DriverPolygonInit): DriverPolygon {
      const id = `sn_qqgl_poly_${++seq}`
      let fillColor = pInit.fillColor
      let fillOpacity = pInit.fillOpacity
      let strokeColor = pInit.strokeColor
      let strokeOpacity = pInit.strokeOpacity
      let strokeWeight = pInit.strokeWeight
      let strokeStyle = pInit.strokeStyle
      let paths = pInit.path.map((pt) => toTmapLatLng(ns, pt))

      const buildStyle = () => {
        const opts: Record<string, any> = {
          color: toRgba(fillColor, fillOpacity),
          showBorder: true,
          borderColor: toRgba(strokeColor, strokeOpacity),
          borderWidth: strokeWeight,
          ...(strokeStyle === 'dash' ? { borderDashArray: [8, 6] } : {}),
        }
        return ns.PolygonStyle ? new ns.PolygonStyle(opts) : opts
      }

      const poly = new ns.MultiPolygon({
        map: pInit.visible ? nativeMap : null,
        styles: { default: buildStyle() },
        geometries: paths.length ? [{ id, styleId: 'default', paths }] : [],
      })
      return {
        update(patch) {
          if (patch.path) {
            paths = patch.path.map((pt) => toTmapLatLng(ns, pt))
            poly.setGeometries?.(paths.length ? [{ id, styleId: 'default', paths }] : [])
          }
          if (
            patch.fillColor !== undefined ||
            patch.fillOpacity !== undefined ||
            patch.strokeColor !== undefined ||
            patch.strokeOpacity !== undefined ||
            patch.strokeWeight !== undefined ||
            patch.strokeStyle !== undefined
          ) {
            fillColor = patch.fillColor ?? fillColor
            fillOpacity = patch.fillOpacity ?? fillOpacity
            strokeColor = patch.strokeColor ?? strokeColor
            strokeOpacity = patch.strokeOpacity ?? strokeOpacity
            strokeWeight = patch.strokeWeight ?? strokeWeight
            strokeStyle = patch.strokeStyle ?? strokeStyle
            poly.setStyles?.({ default: buildStyle() })
          }
          if (patch.visible !== undefined) {
            if (typeof poly.setVisible === 'function') poly.setVisible(patch.visible)
            else poly.setMap?.(patch.visible ? nativeMap : null)
          }
        },
        onClick(cb) {
          const handler = (e: any) => {
            cb({
              location: readNativeLngLat(e?.latLng) ?? pInit.path[0] ?? { lng: 0, lat: 0 },
              pixel: readNativePoint(e?.point),
              originalEvent: e,
            })
          }
          poly.on?.('click', handler)
          return () => poly.off?.('click', handler)
        },
        remove() {
          poly.setMap?.(null)
          poly.destroy?.()
        },
        getNativeInstance: () => poly,
      }
    },

    createCircle(cInit: DriverCircleInit): DriverCircle {
      const id = `sn_qqgl_circle_${++seq}`
      let center = cInit.center
      let radius = cInit.radius
      const buildStyle = (patch?: Partial<DriverCircleInit>) => {
        const opts = {
          color: toRgba(patch?.fillColor ?? cInit.fillColor, patch?.fillOpacity ?? cInit.fillOpacity),
          showBorder: true,
          borderColor: toRgba(patch?.strokeColor ?? cInit.strokeColor, patch?.strokeOpacity ?? cInit.strokeOpacity),
          borderWidth: patch?.strokeWeight ?? cInit.strokeWeight,
        }
        return ns.CircleStyle ? new ns.CircleStyle(opts) : opts
      }
      const circle = new ns.MultiCircle({
        map: cInit.visible ? nativeMap : null,
        styles: { default: buildStyle() },
        geometries: [{ id, styleId: 'default', center: toTmapLatLng(ns, center), radius }],
      })
      return {
        update(patch) {
          if (patch.center !== undefined || patch.radius !== undefined) {
            center = patch.center ?? center
            radius = patch.radius ?? radius
            circle.setGeometries?.([{ id, styleId: 'default', center: toTmapLatLng(ns, center), radius }])
          }
          if (
            patch.fillColor !== undefined ||
            patch.fillOpacity !== undefined ||
            patch.strokeColor !== undefined ||
            patch.strokeOpacity !== undefined ||
            patch.strokeWeight !== undefined
          ) {
            circle.setStyles?.({ default: buildStyle(patch) })
          }
          if (patch.visible !== undefined) circle.setMap?.(patch.visible ? nativeMap : null)
        },
        remove() {
          circle.setMap?.(null)
          circle.destroy?.()
        },
        getNativeInstance: () => circle,
      }
    },

    createInfoWindow(iInit: DriverInfoWindowInit): DriverInfoWindow {
      const contentStr = typeof iInit.content === 'string' ? iInit.content : iInit.content.outerHTML
      const iw = new ns.InfoWindow({
        map: nativeMap,
        position: toTmapLatLng(ns, iInit.position),
        content: contentStr,
        offset: iInit.offset ? { x: iInit.offset.x, y: iInit.offset.y } : undefined,
      })
      if (iInit.open) iw.open?.()
      else iw.close?.()
      return {
        open: () => iw.open?.(),
        close: () => iw.close?.(),
        update(patch) {
          if (patch.position) iw.setPosition?.(toTmapLatLng(ns, patch.position))
          if (patch.content !== undefined) {
            iw.setContent?.(typeof patch.content === 'string' ? patch.content : patch.content.outerHTML)
          }
          if (patch.offset) iw.setOffset?.({ x: patch.offset.x, y: patch.offset.y })
        },
        remove() {
          iw.close?.()
          iw.destroy?.()
        },
        getNativeInstance: () => iw,
      }
    },

    destroy() {
      hub.destroy()
      nativeMap.destroy?.()
    },

    getNativeInstance: () => nativeMap,
  }
}

function createQqmapglServiceDriver(): ServiceDriver {
  return {
    async search(keyword, options) {
      const ns = requireGlobal('qqmapgl', () => globalRef().TMap)
      const SuggestionCtor = ns.service?.Suggestion
      if (!SuggestionCtor) {
        throw new MapError('PROVIDER_NOT_READY', 'TMap.service.Suggestion is unavailable', {
          vendor: 'qqmapgl',
        })
      }
      const svc = new SuggestionCtor({
        pageSize: options.pageSize ?? 10,
        ...(options.city ? { region: options.city } : {}),
        ...(typeof options.cityLimit === 'boolean' ? { regionFix: options.cityLimit } : {}),
      })
      let res: any
      try {
        res = await svc.getSuggestions({
          keyword,
          pageIndex: options.page ?? 1,
          pageSize: options.pageSize ?? 10,
        })
      } catch (rawErr: any) {
        if (rawErr && typeof rawErr === 'object' && 'status' in rawErr) {
          throw formatTmapServiceError(rawErr.status, rawErr.message, 'SEARCH_FAILED')
        }
        throw rawErr
      }
      if (typeof res?.status === 'number' && res.status !== 0) {
        if (res.status === 301 || res.data?.length === 0) {
          return { items: [], page: options.page ?? 1, pageSize: options.pageSize ?? 10 }
        }
        throw formatTmapServiceError(res.status, res.message, 'SEARCH_FAILED')
      }
      const items: PoiItem[] = []
      for (const poi of res?.data ?? []) {
        const loc = readNativeLngLat(poi?.location)
        if (!loc) continue
        items.push({
          id: cleanStr(poi.id) || undefined,
          name: cleanStr(poi.title || poi.name),
          address: cleanStr(poi.address) || cleanStr(poi.title || poi.name),
          province: cleanStr(poi.province) || undefined,
          city: cleanStr(poi.city) || undefined,
          district: cleanStr(poi.district) || undefined,
          adcode: cleanStr(poi.adcode) || undefined,
          location: loc,
          raw: poi,
        })
      }
      return {
        items,
        page: options.page ?? 1,
        pageSize: options.pageSize ?? 10,
      }
    },

    async reverseGeocode(nativePos) {
      const ns = requireGlobal('qqmapgl', () => globalRef().TMap)
      const GeocoderCtor = ns.service?.Geocoder
      if (!GeocoderCtor) {
        throw new MapError('PROVIDER_NOT_READY', 'TMap.service.Geocoder is unavailable', {
          vendor: 'qqmapgl',
        })
      }
      const svc = new GeocoderCtor()
      let res: any
      try {
        res = await svc.getAddress({ location: toTmapLatLng(ns, nativePos) })
      } catch (rawErr: any) {
        if (rawErr && typeof rawErr === 'object' && 'status' in rawErr) {
          throw formatTmapServiceError(rawErr.status, rawErr.message, 'GEOCODE_FAILED')
        }
        throw rawErr
      }
      if (typeof res?.status === 'number' && res.status !== 0) {
        throw formatTmapServiceError(res.status, res.message, 'GEOCODE_FAILED')
      }
      const detail = res?.result
      if (!detail) {
        throw new MapError('GEOCODE_FAILED', 'TMap.service.Geocoder returned empty result', {
          vendor: 'qqmapgl',
        })
      }
      const adInfo = detail.ad_info ?? {}
      const comp = detail.address_component ?? {}
      const province = cleanStr(adInfo.province ?? comp.province)
      const district = cleanStr(adInfo.district ?? comp.district)
      const adcode = cleanStr(adInfo.adcode)
      const city = resolveChineseCity(province, adInfo.city ?? comp.city, district, adcode)
      const address = cleanStr(detail.address)
      const streetFull = `${cleanStr(comp.street)}${cleanStr(comp.street_number)}`
      const name =
        cleanStr(detail.formatted_addresses?.recommend) ||
        cleanStr(detail.pois?.[0]?.title) ||
        streetFull ||
        address
      const country = cleanStr(adInfo.nation ?? comp.nation) || (province || adcode ? '中国' : '')
      const countryCode = country === '中国' ? 'CN' : undefined
      return { address, name, adcode, country, countryCode, province, city, district }
    },
  }
}

export function qqmapgl(options: QqmapglProviderOptions): MapProvider {
  const libraries = mergeUniqueStrings(DEFAULT_QQMAPGL_LIBRARIES, options.libraries)
  const cbName = getCallbackName('qqmapgl')
  const baseSignature = JSON.stringify(['qqmapgl', options.apiKey, options.sdkUrl ?? ''])
  const signature = JSON.stringify([baseSignature, libraries])
  const url =
    options.sdkUrl ??
    `https://map.qq.com/api/gljs?v=1.exp&callback=${cbName}&libraries=${libraries.join(',')}&key=${encodeURIComponent(options.apiKey)}`

  return {
    vendor: 'qqmapgl',
    nativeCrs: 'gcj02',
    defaultCrs: 'gcj02',
    capabilities: {
      pitch: true,
      rotation: true,
      nativeAdcode: true,
      domMarker: true,
      batchMarkerLayer: true,
      vectorCircle: true,
    },

    async load(signal) {
      await loadVendorScript({
        vendor: 'qqmapgl',
        apiKey: options.apiKey,
        url,
        signature,
        baseSignature,
        callbackName: cbName,
        loader: options.loader,
        signal,
        isReady: () => Boolean(globalRef().TMap?.Map),
      })
    },

    createMapDriver: createQqmapglMapDriver,
    createServiceDriver: () => createQqmapglServiceDriver(),
  }
}
