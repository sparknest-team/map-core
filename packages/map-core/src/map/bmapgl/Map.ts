import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import util from './util'
import LngLat from './LngLat'
import Bounds from './Bounds'
import Pixel from './Pixel'
import type { IMap, IMapAdapter } from '../interface'
import Basic from '../base/Basic'
import { bd09ToGcj02, gcj02ToBd09 } from '../base/location'

export default class Map extends Basic implements IMap {
  static get defaultAdapter() {
    return {}
  }

  /**
   * 对于参数类型 number 和 boolean 的值的存在和不存在的判断，需要通过比对值是否为undefined
   * @param adapter
   */
  constructor(adapter: IMapAdapter) {
    super()
    const params: any = {
      zoomEnable: true,
      resizeEnable: true,
    }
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
    const container = adapter.container
    this.self = new (getVendorNamespace('bmapgl').Map)(container, params)
    if (adapter.center) {
      const center = adapter.center
      const [lng, lat] = gcj02ToBd09([center.getLng(), center.getLat()])
      // BMapGL 需要调用 centerAndZoom 初始化
      this.self.centerAndZoom(new LngLat(lng, lat).getOrg(), adapter.zoom || 15)
    }
    if (adapter.dragEnable) {
      this.self.enableDragging()
    } else {
      this.self.disableDragging()
    }
    if (adapter.keyboardEnable) {
      this.self.enableKeyboard()
    } else {
      this.self.disableKeyboard()
    }
    // setZoom
    if (adapter.zoomEnable) {
      this.self.enableScrollWheelZoom()
    } else {
      this.self.disableScrollWheelZoom()
    }
    if (adapter.doubleClickZoom) {
      this.self.enableDoubleClickZoom()
    } else {
      this.self.disableDoubleClickZoom()
    }
    if (adapter.zoomControl) {
      this.addControl('zoom')
    }
  }

  public getDistance(lngLat1: LngLat, lngLat2: LngLat) {
    const lngLat1Local = lngLat1.getOrg()
    const lngLat2Local = lngLat2.getOrg()
    return this.self.getDistance(lngLat1Local, lngLat2Local)
  }

  public addControl(type: string) {
    switch (type) {
      case 'zoom':
        // 缩放控件默认放置在左上角
        this.self.addControl(new (getVendorNamespace('bmapgl').ZoomControl)({ anchor: 0 }))
        break
      case 'scale':
        this.self.addControl(new (getVendorNamespace('bmapgl').ScaleControl)())
        break
      default:
        break
    }
  }

  public on(method: string, callback: (e?: any) => void, context: any) {
    if (method === 'tilesloaded') {
      this.self.addEventListener('tilesloaded', () => {
        callback.apply(context)
      })
    }
    if (method === 'zoomend') {
      this.self.addEventListener('zoomend', () => {
        callback.apply(context)
      })
    }
    if (method === 'moveend') {
      this.self.addEventListener('moveend', () => {
        callback.apply(context)
      })
    }
    if (method === 'click') {
      this.self.addEventListener('click', (e: any) => {
        callback.apply(context, [
          {
            lngLat: new LngLat(e.point.lng, e.point.lat)
          }
        ] as any)
      })
    }
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    if (method === 'tilesloaded') {
      this.self.removeEventListener('tilesloaded', callback)
    }
    if (method === 'zoomend') {
      this.self.removeEventListener('zoomend', callback)
    }
    if (method === 'moveend') {
      this.self.removeEventListener('moveend', callback)
    }
    if (method === 'click') {
      this.self.removeEventListener('click', callback)
    }
  }

  public clearInfoWindow() {
    // this.self.clearInfoWindow(arguments)
  }

  public clearMap() {
    this.self.clearMap()
  }

  public destroy() {
    this.self.destroy()
  }

  public getZoom() {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: LngLat) {
    const [lng, lat] = gcj02ToBd09([lngLat.getLng(), lngLat.getLat()])
    this.self.setCenter(new LngLat(lng, lat).getOrg())
  }

  public getCenter() {
    const lngLatLocal = this.self.getCenter()
    // 转换成 GCJ02 坐标系
    const [lng, lat] = bd09ToGcj02([lngLatLocal.lng, lngLatLocal.lat])
    return new LngLat(lng, lat)
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds() {
    throw Error('待实现')
    const boundsLocal = this.self.getBounds().bounds
    const southWest = new LngLat(boundsLocal[1].lng, boundsLocal[1].lat)
    const northEast = new LngLat(boundsLocal[3].lng, boundsLocal[3].lat)
    return new Bounds(southWest, northEast)
  }

  public setBounds(bounds: Bounds) {
    // TODO: 待实现
    this.self.setBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('bmapgl', points)
  }

  public geocoder(lngLat: LngLat) {
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('bmapgl').Geocoder)()
      geocoder.getLocation(lngLat.getOrg(), (result: any) => {
        if (result.detail) {
          const data = {
            address: null,
            addressComponent: {
              country: null,
              province: null,
              city: null,
              district: null,
              street: null,
              streetNumber: null
            }
          }
          data.address = result.address
          data.addressComponent = {
            country: null,
            province: result.addressComponents.province,
            city: result.addressComponents.city,
            district: result.addressComponents.district,
            street: result.addressComponents.street,
            streetNumber: result.addressComponents.streetNumber
          }
          if (result.addressComponents.city === '') {
            // 县级市的时候 city 可能为空
            data.addressComponent.city = result.addressComponents.district
          }
          resolve(data)
        } else {
          reject(new Error('geocoder error'))
        }
      })
    })
  }

  public fromPixelToLngLat(pixel: Pixel) {
    return util.convertLngLat(
      this.self.pixelToLngLat(pixel.getOrg(), this.self.getZoom())
    )
  }

  public formLngLatToPixel(lngLat: LngLat) {
    return util.convertPixel(
      this.self.lnglatToPixel(lngLat.getOrg(), this.self.getZoom())
    )
  }
}
