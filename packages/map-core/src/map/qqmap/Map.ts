import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { createClickPayload, unwrapVendorLngLat } from '../base/interop'
import { computeDistanceMeters } from '../base/location'
import { runSdkGeocoder } from '../base/sdk-geocoder'
import { getVendorCoordinateType } from '../base/vendor-coord'
import util from './util'
import Basic from '../base/Basic'
import type { GeocoderRequestOptions, IBounds, IGeocoder, ILngLat, IMap, IMapAdapter, IPixel } from '../interface'
import LngLat from './LngLat'
import Pixel from './Pixel'
import Marker from './Marker'
import Polyline from './Polyline'

export default class Map extends Basic implements IMap {
  public readonly vendor = 'qqmap' as const

  static get defaultAdapter() {
    return {}
  }

  private listeners = [] as Array<{
    listener: any
    method: string
    callback: (e?: any) => void
    context: any
  }>
  private markerCache = [] as Marker[]
  private polylineCache = [] as Polyline[]

  constructor(adapter: IMapAdapter) {
    super()
    if (typeof adapter.container === 'string') {
      const dom = typeof document !== 'undefined' ? document.getElementById(adapter.container) : null
      dom?.classList.add('sparknest-map-wrapper')
    } else if (typeof HTMLElement !== 'undefined' && adapter.container instanceof HTMLElement) {
      adapter.container.classList.add('sparknest-map-wrapper')
    }
    const ns = getVendorNamespace('qqmap')
    const params: any = {
      zoomEnable: true,
      resizeEnable: true,
    }
    if (this.isExist(adapter.zoom)) {
      params.zoom = adapter.zoom
    }
    if (this.isExist(adapter.mapStyle)) {
      params.mapStyleId = adapter.mapStyle
    }
    if (adapter.center) {
      params.center = unwrapVendorLngLat(adapter.center, 'qqmap', LngLat)
    }
    if (this.isExist(adapter.dragEnable)) {
      params.draggable = adapter.dragEnable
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
    } else {
      params.zoomEnable = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.disableDoubleClickZoom = !adapter.zoomEnable
      let zoomControlPosition
      if (adapter.zoomControlPosition === 'RB') {
        zoomControlPosition = ns.ControlPosition?.BOTTOM_RIGHT
      }
      params.zoomControlOptions = {
        position: zoomControlPosition,
      }
    }
    params.panControl = adapter.panControl || false
    this.self = new ns.Map(adapter.container, params)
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
    const spherical = getVendorNamespace('qqmap').geometry?.spherical
    if (spherical?.computeDistanceBetween) {
      return spherical.computeDistanceBetween(
        unwrapVendorLngLat(lngLat1, 'qqmap', LngLat),
        unwrapVendorLngLat(lngLat2, 'qqmap', LngLat),
      )
    }
    return computeDistanceMeters(lngLat1.getLng(), lngLat1.getLat(), lngLat2.getLng(), lngLat2.getLat())
  }

  public addControl(_type?: string) {}

  public destroy(): void {
    const removeListener = getVendorNamespace('qqmap').event?.removeListener
    if (removeListener) {
      this.listeners.forEach((item) => {
        if (item.listener) removeListener(item.listener)
      })
    }
    this.listeners = []
    this.clearMap()
    this.markerCache = []
    this.polylineCache = []
  }

  public on(method: string, callback: (e?: any) => void, context?: any) {
    const addListener = getVendorNamespace('qqmap').event.addListener as any
    let listener = null
    if (method === 'tilesloaded') {
      listener = addListener(this.self, 'tilesloaded', () => {
        callback.apply(context)
      })
    } else if (method === 'zoomend') {
      listener = addListener(this.self, 'zoom_changed', () => {
        callback.apply(context)
      })
    } else if (method === 'moveend') {
      listener = addListener(this.self, 'center_changed', () => {
        callback.apply(context)
      })
    } else if (method === 'click') {
      listener = addListener(this.self, 'click', (e: any) => {
        const pt = LngLat.fromNative(e?.latLng)
        const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
        callback.call(context, createClickPayload(pt, px, e))
      })
    }
    if (!listener) return
    this.listeners.push({
      listener,
      method,
      callback,
      context,
    })
  }

  public off(method: string, callback: (e?: any) => void, context?: any) {
    const removeListener = getVendorNamespace('qqmap').event.removeListener as any
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.callback === callback &&
        item.method === method &&
        (context === undefined || item.context === context)
      if (matched && item.listener) {
        removeListener(item.listener)
      }
      return !matched
    })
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
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'qqmap', LngLat))
  }

  public getCenter(): ILngLat {
    return LngLat.fromNative(this.self.getCenter())
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds(): IBounds {
    return util.convertBounds(this.self.getBounds())
  }

  public setBounds(bounds: IBounds) {
    this.self.fitBounds(bounds.getOrg(), 0)
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('qqmap', points)
  }

  public geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder> {
    return runSdkGeocoder('qqmap', lngLat.getLng(), lngLat.getLat(), {
      signal: options?.signal,
      coordinateType: getVendorCoordinateType('qqmap'),
    })
  }

  public fromPixelToLngLat(pixel: IPixel): ILngLat {
    const proj = this.self.getProjection()
    if (proj?.fromContainerPixelToLatLng) {
      return util.convertLngLat(proj.fromContainerPixelToLatLng(pixel.getOrg()))
    }
    return util.convertLngLat(proj.fromPointToLatLng(pixel.getOrg()))
  }

  public fromLngLatToPixel(lngLat: ILngLat): IPixel {
    const proj = this.self.getProjection()
    const nativePt = unwrapVendorLngLat(lngLat, 'qqmap', LngLat)
    if (proj?.fromLatLngToContainerPixel) {
      return util.convertPixel(proj.fromLatLngToContainerPixel(nativePt))
    }
    return util.convertPixel(proj.fromLatLngToPoint(nativePt))
  }
}
