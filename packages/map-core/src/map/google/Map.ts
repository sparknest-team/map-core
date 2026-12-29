import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { createClickPayload, unwrapVendorLngLat } from '../base/interop'
import { computeDistanceMeters } from '../base/location'
import { runSdkGeocoder } from '../base/sdk-geocoder'
import { getVendorCoordinateType } from '../base/vendor-coord'
import util from './util'
import LngLat from './LngLat'
import Pixel from './Pixel'
import Basic from '../base/Basic'
import type { GeocoderRequestOptions, IBounds, IGeocoder, ILngLat, IMap, IMapAdapter, IPixel } from '../interface'
import Marker from './Marker'
import Polyline from './Polyline'
import { styles } from './styles'

interface GoogleListenerRecord {
  method: string
  callback: (e?: any) => void
  context: any
  handle: any
  timer?: ReturnType<typeof setTimeout>
}

export default class Map extends Basic implements IMap {
  public readonly vendor = 'google' as const

  static get defaultAdapter() {
    return {}
  }

  private center: LngLat
  private listeners: GoogleListenerRecord[] = []
  private markerCache = [] as Marker[]
  private polylineCache = [] as Polyline[]

  constructor(adapter: IMapAdapter) {
    super()
    const params: any = {
      disableDefaultUI: true,
    }
    if (this.isExist(adapter.mapStyle)) {
      if (typeof adapter.mapStyle === 'string' && (styles as any)[adapter.mapStyle]) {
        params.styles = (styles as any)[adapter.mapStyle]
      } else {
        params.styles = adapter.mapStyle
      }
    }
    if (this.isExist(adapter.zoom)) {
      params.zoom = adapter.zoom
    }
    if (adapter.center) {
      params.center = unwrapVendorLngLat(adapter.center, 'google', LngLat)
    }
    if (this.isExist(adapter.dragEnable)) {
      params.gestureHandling = adapter.dragEnable ? 'auto' : 'none'
    }
    if (this.isExist(adapter.keyboardEnable)) {
      params.keyboardShortcuts = adapter.keyboardEnable
    }
    if (!this.isExist(adapter.zoomEnable)) {
      if (this.isExist(adapter.scrollWheelZoom)) {
        params.scrollwheel = adapter.scrollWheelZoom
      }
      if (this.isExist(adapter.doubleClickZoom)) {
        params.disableDoubleClickZoom = !adapter.doubleClickZoom
      }
      params.zoomControl = adapter.zoomEnable
    } else {
      params.zoomControl = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.disableDoubleClickZoom = !adapter.zoomEnable
    }

    let container: HTMLElement | null | undefined
    if (typeof adapter.container === 'string') {
      container = typeof document !== 'undefined' ? document.getElementById(adapter.container) : null
      container?.classList.add('sparknest-map-wrapper', 'google-map-wrapper')
    } else if (typeof HTMLElement !== 'undefined' && adapter.container instanceof HTMLElement) {
      adapter.container.classList.add('sparknest-map-wrapper', 'google-map-wrapper')
      container = adapter.container
    }
    this.self = new (getVendorNamespace('google').Map)(container, params)
    // google SDK（v=weekly）异步初始化：首帧渲染前 getCenter() 返回 undefined，
    // 因此初始中心缓存调用方传入值，getCenter() 未就绪时回退缓存
    this.center = adapter.center
      ? adapter.center instanceof LngLat
        ? adapter.center
        : new LngLat(adapter.center.getLng(), adapter.center.getLat())
      : (undefined as unknown as LngLat)
  }

  public setMapCache(cache: Marker | Polyline) {
    if (cache instanceof Marker && this.markerCache.indexOf(cache) === -1) {
      this.markerCache.push(cache)
    }
    if (cache instanceof Polyline && this.polylineCache.indexOf(cache) === -1) {
      this.polylineCache.push(cache)
    }
  }

  public removeMapCache(cache: Marker | Polyline) {
    if (cache instanceof Marker) {
      const idx = this.markerCache.indexOf(cache)
      if (idx !== -1) this.markerCache.splice(idx, 1)
    }
    if (cache instanceof Polyline) {
      const idx = this.polylineCache.indexOf(cache)
      if (idx !== -1) this.polylineCache.splice(idx, 1)
    }
  }

  public getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number {
    const spherical = getVendorNamespace('google').geometry?.spherical
    if (spherical?.computeDistanceBetween) {
      return spherical.computeDistanceBetween(
        unwrapVendorLngLat(lngLat1, 'google', LngLat),
        unwrapVendorLngLat(lngLat2, 'google', LngLat),
      )
    }
    return computeDistanceMeters(lngLat1.getLng(), lngLat1.getLat(), lngLat2.getLng(), lngLat2.getLat())
  }

  public addControl(_type: string) {}

  private removeHandle(record: GoogleListenerRecord) {
    if (record.timer) {
      clearTimeout(record.timer)
      record.timer = undefined
    }
    if (record.handle?.remove) {
      record.handle.remove()
    } else {
      getVendorNamespace('google').event?.removeListener?.(record.handle)
    }
  }

  public on(method: string, callback: (e?: any) => void, context?: any) {
    const record: GoogleListenerRecord = { method, callback, context, handle: null }
    if (method === 'tilesloaded') {
      record.handle = this.self.addListener('tilesloaded', () => callback.apply(context))
    } else if (method === 'zoomend') {
      record.handle = this.self.addListener('zoom_changed', () => callback.apply(context))
    } else if (method === 'moveend') {
      record.handle = this.self.addListener('center_changed', () => {
        const nextCenter = this.getCenter()
        if (this.center && nextCenter && this.center.equals(nextCenter)) {
          return
        }
        this.center = nextCenter as LngLat
        if (record.timer) clearTimeout(record.timer)
        record.timer = setTimeout(() => {
          record.timer = undefined
          callback.apply(context)
        }, 300)
      })
    } else if (method === 'click') {
      record.handle = this.self.addListener('click', (e: any) => {
        if (e?.latLng) {
          const pt = LngLat.fromNative(e.latLng)
          const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
          callback.call(context, createClickPayload(pt, px, e))
        } else {
          callback.call(context, e)
        }
      })
    } else {
      return
    }
    this.listeners.push(record)
  }

  public off(method: string, callback: (e?: any) => void, context?: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.removeHandle(item)
      }
      return !matched
    })
  }

  public destroy() {
    this.listeners.forEach((item) => this.removeHandle(item))
    this.listeners = []
    this.clearMap()
    this.markerCache = []
    this.polylineCache = []
  }

  public clearMap() {
    ;[...this.polylineCache].forEach((item) => {
      item.setMap(null)
    })
    ;[...this.markerCache].forEach((item) => {
      item.setMap(null)
    })
  }

  public clearInfoWindow() {}

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: ILngLat) {
    this.center = lngLat instanceof LngLat ? lngLat : new LngLat(lngLat.getLng(), lngLat.getLat())
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'google', LngLat))
  }

  public getCenter(): ILngLat {
    const lngLatLocal = this.self.getCenter()
    if (!lngLatLocal || typeof lngLatLocal.lng !== 'function') {
      return this.center
    }
    const result = LngLat.fromNative(lngLatLocal)
    this.center = result
    return result
  }

  public getContainer(): HTMLElement {
    return this.self.getDiv ? this.self.getDiv() : this.self.getContainer()
  }

  public getBounds(): IBounds {
    return util.convertBounds(this.self.getBounds())
  }

  public setBounds(bounds: IBounds) {
    this.self.fitBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('google', points)
  }

  public geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder> {
    return runSdkGeocoder('google', lngLat.getLng(), lngLat.getLat(), {
      signal: options?.signal,
      coordinateType: getVendorCoordinateType('google'),
    })
  }

  public fromPixelToLngLat(pixel: IPixel): ILngLat {
    const proj = this.self.getProjection?.()
    const bounds = this.self.getBounds?.()
    const zoom = this.self.getZoom?.()
    if (proj && bounds && typeof zoom === 'number') {
      const ns = getVendorNamespace('google')
      const ne = bounds.getNorthEast()
      const sw = bounds.getSouthWest()
      const topRight = proj.fromLatLngToPoint(ne)
      const bottomLeft = proj.fromLatLngToPoint(sw)
      const scale = 2 ** zoom
      const worldPoint = new ns.Point(
        pixel.getX() / scale + bottomLeft.x,
        pixel.getY() / scale + topRight.y,
      )
      return util.convertLngLat(proj.fromPointToLatLng(worldPoint))
    }
    if (typeof this.self.pixelToLngLat === 'function') {
      return util.convertLngLat(this.self.pixelToLngLat(pixel.getOrg(), zoom))
    }
    throw new Error('[map-core] google map projection is not ready yet (wait for tilesloaded)')
  }

  public fromLngLatToPixel(lngLat: ILngLat): IPixel {
    const proj = this.self.getProjection?.()
    const bounds = this.self.getBounds?.()
    const zoom = this.self.getZoom?.()
    const nativePt = unwrapVendorLngLat(lngLat, 'google', LngLat)
    if (proj && bounds && typeof zoom === 'number') {
      const ne = bounds.getNorthEast()
      const sw = bounds.getSouthWest()
      const topRight = proj.fromLatLngToPoint(ne)
      const bottomLeft = proj.fromLatLngToPoint(sw)
      const scale = 2 ** zoom
      const worldPoint = proj.fromLatLngToPoint(nativePt)
      return new Pixel(
        (worldPoint.x - bottomLeft.x) * scale,
        (worldPoint.y - topRight.y) * scale,
      )
    }
    if (typeof this.self.lnglatToPixel === 'function') {
      return util.convertPixel(this.self.lnglatToPixel(nativePt, zoom))
    }
    throw new Error('[map-core] google map projection is not ready yet (wait for tilesloaded)')
  }
}
