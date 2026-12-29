import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { unwrapVendorLngLat } from '../base/interop'
import util from './util'
import Basic from '../base/Basic'
import type { ILngLat, IMap, IMapAdapter } from '../interface'
import LngLat from './LngLat'
import Bounds from './Bounds'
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
      const dom = document.getElementById(adapter.container)
      dom?.classList.add('sparknest-map-wrapper')
    } else if (adapter.container instanceof HTMLElement) {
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

  public getDistance(lngLat1: LngLat, lngLat2: LngLat) {
    const lngLat1Local = lngLat1.getOrg()
    const lngLat2Local = lngLat2.getOrg()
    return getVendorNamespace('qqmap').geometry.spherical.computeDistanceBetween(lngLat1Local, lngLat2Local)
  }

  public addControl() {}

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

  public on(method: string, callback: (e?: any) => void, context: any) {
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
        callback.apply(context, [{ lngLat: new LngLat(e.latLng.getLng(), e.latLng.getLat()) }] as any)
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

  public off(method: string, callback: (e?: any) => void, context: any) {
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

  public getZoom() {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: ILngLat) {
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'qqmap', LngLat))
  }

  public getCenter() {
    const lngLatLocal = this.self.getCenter()
    return new LngLat(lngLatLocal.getLng(), lngLatLocal.getLat())
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds() {
    const boundsLocal = this.self.getBounds()
    const sw = boundsLocal.getSouthWest()
    const ne = boundsLocal.getNorthEast()
    const southWest = new LngLat(typeof sw.getLng === 'function' ? sw.getLng() : sw.lng, typeof sw.getLat === 'function' ? sw.getLat() : sw.lat)
    const northEast = new LngLat(typeof ne.getLng === 'function' ? ne.getLng() : ne.lng, typeof ne.getLat === 'function' ? ne.getLat() : ne.lat)
    return new Bounds(southWest, northEast)
  }

  public setBounds(bounds: Bounds) {
    this.self.fitBounds(bounds.getOrg(), 0)
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('qqmap', points)
  }

  public geocoder(lngLat: LngLat) {
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('qqmap').Geocoder)({
        complete: (result: any) => {
          if (result?.detail) {
            resolve({
              address: result.detail.address,
              addressComponent: {
                country: null,
                province: result.detail.addressComponents?.province ?? null,
                city: result.detail.addressComponents?.city ?? null,
                district: result.detail.addressComponents?.district ?? null,
                street: result.detail.addressComponents?.street ?? null,
                streetNumber: result.detail.addressComponents?.streetNumber ?? null,
              },
            })
          } else {
            reject(new Error('geocoder error'))
          }
        },
        error: () => {
          reject(new Error('geocoder error'))
        },
      })
      geocoder.getAddress(lngLat.getOrg())
    })
  }

  public fromPixelToLngLat(pixel: Pixel) {
    return util.convertLngLat(this.self.getProjection().fromPointToLatLng(pixel.getOrg()))
  }

  public formLngLatToPixel(lngLat: LngLat) {
    return util.convertPixel(this.self.getProjection().fromLatLngToPoint(lngLat.getOrg()))
  }
}
