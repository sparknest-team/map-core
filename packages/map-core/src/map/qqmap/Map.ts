import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import util from './util'
import Basic from '../base/Basic'
import type { IMap } from '../interface'
import LngLat from './LngLat'
import Bounds from './Bounds'
import Pixel from './Pixel'
import Marker from './Marker'
import type { IMapAdapter } from '../interface'
import Polyline from './Polyline'

export default class Map extends Basic implements IMap {
  static get defaultAdapter() {
    return {}
  }

  private listeners = [] as any[]
  private markerCache = [] as Marker[]
  private polylineCache = [] as Polyline[]

  /**
   * 对于参数类型 number 和 boolean 的值的存在和不存在的判断，需要通过比对值是否为undefined
   * @param adapter
   */
  constructor(adapter: IMapAdapter) {
    super()
    if (typeof adapter.container === 'string') {
      const dom = document.getElementById(adapter.container)
      if (dom) {
        dom.classList.add('nexivo-map-wrapper')
      }
    } else if (adapter.container instanceof HTMLElement) {
      if (adapter.container && adapter.container.tagName) {
        adapter.container.classList.add('nexivo-map-wrapper')
      }
    }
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
      params.center = adapter.center.getOrg()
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
        params.disableDoubleClickZoom = adapter.doubleClickZoom
      }
    } else if (this.isExist(adapter.zoomEnable)) {
      params.zoomEnable = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.disableDoubleClickZoom = !adapter.zoomEnable
      let zoomControlPosition
      if (adapter.zoomControlPosition === 'RB') {
        // @ts-ignore
        zoomControlPosition = qq.maps.ControlPosition.BOTTOM_RIGHT
      }
      params.zoomControlOptions = {
        // @ts-ignore
        // 右侧移动端有bug。样式显示不对。
        // position: qq.maps.ControlPosition.BOTTOM_RIGHT,
        position: zoomControlPosition,
      }
    }
    params.panControl = adapter.panControl || false
    const container = adapter.container
    this.self = new (getVendorNamespace('qqmap').Map)(container, params)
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
    if (cache instanceof Marker && this.markerCache.indexOf(cache) !== -1) {
      this.markerCache.splice(this.markerCache.indexOf(cache), 1)
    }
    if (cache instanceof Polyline && this.polylineCache.indexOf(cache) !== -1) {
      this.polylineCache.push(cache)
    }
  }

  public getDistance(lngLat1: LngLat, lngLat2: LngLat) {
    const lngLat1Local = lngLat1.getOrg()
    const lngLat2Local = lngLat2.getOrg()
    return getVendorNamespace('qqmap').geometry.spherical.computeDistanceBetween(lngLat1Local, lngLat2Local)
  }

  public addControl() {
    // this.self.addControl(arguments);
  }

  public destroy(): void {

  }

  public on(method: string, callback: (e?: any) => void, context: any) {
    const addListener = getVendorNamespace('qqmap').event.addListener as any
    let listener = null
    if (method === 'tilesloaded') {
      listener = addListener(this.self, 'tilesloaded', () => {
        callback.apply(context)
      })
    }
    if (method === 'zoomend') {
      listener = addListener(this.self, 'zoom_changed', () => {
        callback.apply(context)
      })
    }
    if (method === 'moveend') {
      listener = addListener(this.self, 'center_changed', () => {
        callback.apply(context)
      })
    }
    if (method === 'click') {
      listener = addListener(this.self, 'click', (e: any) => {
        callback.apply(context, [{ lngLat: new LngLat(e.latLng.getLng(), e.latLng.getLat()) }] as any)
      })
    }
    this.listeners.push({
      listener,
      method,
      callback,
      context,
    })
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    const removeListener = getVendorNamespace('qqmap').event.addListener as any
    let listener = null
    this.listeners.forEach((item: any) => {
      if (item.callback === callback && item.method === method && item.context === context) {
        listener = item.listener
        removeListener(listener)
      }
    })
  }

  public clearMap() {
    this.polylineCache.forEach((item) => {
      item.setMap(null)
    })
    this.markerCache.forEach((item) => {
      item.setMap(null)
    })
  }

  public clearInfoWindow() {
    // this.self.clearInfoWindow(arguments);
  }

  public getZoom() {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: LngLat) {
    lngLat = lngLat.getOrg()
    this.self.setCenter(lngLat)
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
    const southWest = new LngLat(boundsLocal.getSouthWest().lng, boundsLocal.getSouthWest().lat)
    const northEast = new LngLat(boundsLocal.getNorthEast().lng, boundsLocal.getNorthEast().lat)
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
          if (result.detail) {
            const data = {
              address: null,
              addressComponent: {
                city: null,
                country: null,
                province: null,
                district: null,
                street: null,
                streetNumber: null,
              },
            }
            data.address = result.detail.address
            data.addressComponent = {
              country: null,
              province: result.detail.addressComponents.province,
              city: result.detail.addressComponents.city,
              district: result.detail.addressComponents.district,
              street: result.detail.addressComponents.street,
              streetNumber: result.detail.addressComponents.streetNumber,
            }
            resolve(data)
          } else {
            reject(new Error('geocoder error'))
          }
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
