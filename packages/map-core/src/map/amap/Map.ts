import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import util from './util'
import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'
import Basic from '../base/Basic'
import type { IMap } from '../interface'
import type { IMapAdapter } from '../interface'

export default class Map extends Basic implements IMap {
  /**
   * 对于参数类型 number 和 boolean 的值的存在和不存在的判断，需要通过比对值是否为undefined
   * @param adapter
   */
  constructor(adapter: IMapAdapter) {
    super()
    const params: any = {
      zoomEnable: true,
      resizeEnable: true,
      viewMode: '3D',
      animateEnable: false,
      expandZoomRange: true,
    }
    if (this.isExist(adapter.mapStyle)) {
      params.mapStyle = adapter.mapStyle
    }
    if (this.isExist(adapter.zoom)) {
      params.zoom = adapter.zoom
    }
    if (adapter.center) {
      params.center = adapter.center.getOrg()
    }
    if (this.isExist(adapter.dragEnable)) {
      params.dragEnable = adapter.dragEnable
    }
    if (this.isExist(adapter.keyboardEnable)) {
      params.keyboardEnable = adapter.keyboardEnable
    }
    if (!this.isExist(adapter.zoomEnable)) {
      if (this.isExist(adapter.scrollWheelZoom)) {
        params.scrollwheel = adapter.scrollWheelZoom
      }
      if (this.isExist(adapter.doubleClickZoom)) {
        params.doubleClickZoom = adapter.doubleClickZoom
      }
    } else if (this.isExist(adapter.zoomEnable)) {
      params.zoomEnable = adapter.zoomEnable
      params.touchZoom = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.doubleClickZoom = !adapter.zoomEnable
    }

    if (typeof adapter.container === 'string') {
      const dom = document.getElementById(adapter.container)
      if (dom) {
        dom.className += ' nexivo-map-wrapper'
      }
    } else if (adapter.container instanceof HTMLElement) {
      if (adapter.container && adapter.container.tagName) {
        adapter.container.className += ' nexivo-map-wrapper'
      }
    }

    this.self = new (getVendorNamespace('amap').Map)(adapter.container, params)
    if (params.zoomControl && params.zoomEnable) {
      const toolBar = new (getVendorNamespace('amap').ToolBar)({
        visible: true,
        ruler: adapter.zoomControl || false,
        locate: false,
        position: 'RB',
        direction: adapter.panControl || false,
      })
      this.self.addControl(toolBar)
    }
  }

  public getDistance(lngLat1: LngLat, lngLat2: LngLat) {
    const lngLat1Local = lngLat1.getOrg()
    const lngLat2Local = lngLat2.getOrg()
    return lngLat1Local.distance(lngLat2Local)
  }

  public addControl(type: string) {
    if (type === 'toolbar') {
      const toolBar = new (getVendorNamespace('amap').ToolBar)({
        visible: true,
      })
      this.self.addControl(toolBar)
    }
  }

  public on(method: string, callback: (e?: any) => void, context: any) {
    if (method === 'tilesloaded') {
      this.self.on('complete', callback, context)
    }
    if (method === 'zoomend') {
      this.self.on('zoomend', callback, context)
    }
    if (method === 'moveend') {
      this.self.on('mapmove', callback, context)
    }
    if (method === 'click') {
      this.self.on('click', (e: any) => {
        callback.apply(context, [{ lngLat: new LngLat(e.lnglat.getLng(), e.lnglat.getLat()) }] as any)
      }, context)
    }
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    if (method === 'tilesloaded') {
      this.self.off('complete', callback, context)
    }
    if (method === 'zoomend') {
      this.self.off('zoomend', callback, context)
    }
    if (method === 'moveend') {
      this.self.off('moveend', callback, context)
    }
    if (method === 'click') {
      this.self.off('click', callback, context)
    }
  }

  public clearMap() {
    this.self.clearMap()
  }

  public clearInfoWindow() {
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
    return new LngLat(lngLatLocal.getLng(), lngLatLocal.getLat())
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds() {
    return util.convertBounds(this.self.getBounds())
  }

  public setBounds(bounds: Bounds) {
    this.self.setBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('amap', points)
  }

  public geocoder(lngLat: LngLat) {
    if (lngLat instanceof LngLat) {
      lngLat = lngLat.getOrg()
    }
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('amap').Geocoder)({
        radius: 1000,
      })
      geocoder.getAddress(lngLat, (status: any, result: any) => {
        if (status === 'complete' && result.info === 'OK') {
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
          data.address = result.regeocode.formattedAddress
          data.addressComponent = {
            country: null,
            province: result.regeocode.addressComponent.province,
            city: result.regeocode.addressComponent.city,
            district: result.regeocode.addressComponent.district,
            street: result.regeocode.addressComponent.street,
            streetNumber: result.regeocode.addressComponent.streetNumber,
          }
          if (data.addressComponent.city === '') { // 直辖市和县级市的时候 city 可能为空
            const prefix = result.regeocode.addressComponent.adcode.substring(0, 2)
            if (prefix === '11' || prefix === '12' || prefix === '31' || prefix === '50') {
              data.addressComponent.city = data.addressComponent.province
            } else {
              data.addressComponent.city = data.addressComponent.district
            }
          }
          resolve(data)
        } else {
          reject(new Error('geocoder error'))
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

  public panTo(params: any) {
    this.self.panTo(params)
  }
}
