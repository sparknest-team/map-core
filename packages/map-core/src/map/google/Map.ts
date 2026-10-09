import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import util from './util'
import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'
import Basic from '../base/Basic'
import type { IMap } from '../interface'
import type { IMapAdapter } from '../interface'
import Marker from './Marker'
import Polyline from './Polyline'
import { styles } from './styles'

export default class Map extends Basic implements IMap {
  static get defaultAdapter() {
    return {}
  }

  private timer: any
  private center: LngLat
  private markerCache = [] as Marker[]
  private polylineCache = [] as Polyline[]

  /**
   * 对于参数类型 number 和 boolean 的值的存在和不存在的判断，需要通过比对值是否为undefined
   * @param adapter
   */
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
      params.center = adapter.center.getOrg()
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
    } else if (this.isExist(adapter.zoomEnable)) {
      params.scrollwheel = adapter.zoomEnable
      params.disableDoubleClickZoom = !adapter.zoomEnable
    }

    let container
    if (typeof adapter.container === 'string') {
      container = document.getElementById(adapter.container)
      if (container) {
        container.className += ' google-map-wrapper'
      }
    } else if (adapter.container instanceof HTMLElement) {
      if (adapter.container && adapter.container.tagName) {
        adapter.container.className += ' google-map-wrapper'
      }
      container = adapter.container
    }
    if (this.isExist(adapter.zoomEnable)) {
      params.zoomControl = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.disableDoubleClickZoom = !adapter.zoomEnable
    } else {
      params.zoomControl = adapter.zoomEnable
    }
    this.self = new (getVendorNamespace('google').Map)(container, params)
    // google SDK（v=weekly）异步初始化：首帧渲染前 getCenter() 返回 undefined，
    // 因此初始中心缓存调用方传入值，getCenter() 未就绪时回退缓存
    this.center = adapter.center as LngLat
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
    return lngLat1Local.distance(lngLat2Local)
  }

  public addControl(type: string) {
    // if (type === 'toolbar') {
    //   const toolBar = new (getVendorNamespace('google').ToolBar)({
    //     visible: true,
    //   })
    //   this.self.addControl(toolBar)
    // }
  }

  public on(method: string, callback: (e?: any) => void, context: any) {
    if (method === 'tilesloaded') {
      this.self.addListener('tilesloaded', callback)
    }
    if (method === 'zoomend') {
      this.self.addListener('zoom_changed', callback)
    }
    if (method === 'moveend') {
      this.self.addListener('center_changed', () => {
        if (this.center.equals(this.getCenter())) {
          return
        }
        this.center = this.getCenter()
        if (this.timer) {
          clearTimeout(this.timer)
        }
        this.timer = setTimeout(() => {
          callback()
        }, 300)
      })
    }
    if (method === 'click') {
      this.self.addListener('click', callback)
    }
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    if (method === 'tilesloaded') {
      this.self.removeListener(callback)
    }
    if (method === 'zoomend') {
      this.self.removeListener(callback)
    }
    if (method === 'moveend') {
      this.self.removeListener(callback)
    }
    if (method === 'click') {
      this.self.removeListener(callback)
    }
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
    throw new Error('implements it')
    this.self.clearInfoWindow(arguments)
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
    // SDK 未完成首次渲染时 getCenter() 为 undefined，回退到缓存中心
    if (!lngLatLocal || typeof lngLatLocal.lng !== 'function') {
      return this.center
    }
    const result = new LngLat(lngLatLocal.lng(), lngLatLocal.lat())
    this.center = result
    return result
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds() {
    return util.convertBounds(this.self.getBounds())
  }

  public setBounds(bounds: Bounds) {
    this.self.fitBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    throw new Error('implements it')
    return getBoundsFromPoints('google', points)
  }

  public geocoder(lngLat: LngLat) {
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('google').Geocoder)()
      geocoder.geocode({ location: lngLat.getOrg() }, (results: any, status: any) => {
        if (status === 'OK') {
          if (results[0]) {
            const select = results[0]
            const data = {
              address: undefined,
              addressComponent: {
                city: null,
                country: null,
                province: null,
                district: null,
                street: null,
                streetNumber: null,
              },
            }
            data.address = select.formatted_address
            data.addressComponent = {
              country: null,
              province: null,
              city: null,
              district: null,
              street: null,
              streetNumber: null,
            }

            resolve(data)
          } else {
            reject(new Error('geocoder error'))
          }
        }
      })
    })
  }

  public fromPixelToLngLat(pixel: Pixel) {
    return util.convertLngLat(this.self.pixelToLngLat(pixel.getOrg(), this.self.getZoom()))
  }

  public formLngLatToPixel(lngLat: LngLat) {
    return util.convertPixel(this.self.lnglatToPixel(lngLat.getOrg(), this.self.getZoom()))
  }

  // public panTo(params: any) {
  //   this.self.panTo(params)
  // }
}
