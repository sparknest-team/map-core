import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { unwrapVendorLngLat } from '../base/interop'
import util from './util'
import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'
import Basic from '../base/Basic'
import type { ILngLat, IMap, IMapAdapter } from '../interface'

interface AmapListenerRecord {
  method: string
  eventName: string
  callback: (e?: any) => void
  context: any
  handler: (e?: any) => void
}

export default class Map extends Basic implements IMap {
  public readonly vendor = 'amap' as const
  private listeners: AmapListenerRecord[] = []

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
      params.center = unwrapVendorLngLat(adapter.center, 'amap', LngLat)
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
    } else {
      params.zoomEnable = adapter.zoomEnable
      params.touchZoom = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.doubleClickZoom = Boolean(adapter.zoomEnable)
    }

    if (typeof adapter.container === 'string') {
      const dom = document.getElementById(adapter.container)
      dom?.classList.add('sparknest-map-wrapper')
    } else if (adapter.container instanceof HTMLElement) {
      adapter.container.classList.add('sparknest-map-wrapper')
    }

    this.self = new (getVendorNamespace('amap').Map)(adapter.container, params)
    if (adapter.zoomControl && params.zoomEnable) {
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
    let eventName = ''
    let handler: (e?: any) => void = callback
    if (method === 'tilesloaded') {
      eventName = 'complete'
    } else if (method === 'zoomend') {
      eventName = 'zoomend'
    } else if (method === 'moveend') {
      eventName = 'mapmove'
    } else if (method === 'click') {
      eventName = 'click'
      handler = (e: any) => {
        callback.apply(context, [{ lngLat: new LngLat(e.lnglat.getLng(), e.lnglat.getLat()) }] as any)
      }
    }
    if (!eventName) return
    this.self.on(eventName, handler, context)
    this.listeners.push({ method, eventName, callback, context, handler })
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.self.off(item.eventName, item.handler, item.context)
      }
      return !matched
    })
  }

  public destroy() {
    for (const item of this.listeners) {
      this.self.off?.(item.eventName, item.handler, item.context)
    }
    this.listeners = []
    this.self.destroy?.()
  }

  public clearMap() {
    this.self.clearMap()
  }

  public clearInfoWindow() {
    this.self.clearInfoWindow()
  }

  public getZoom() {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: ILngLat) {
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'amap', LngLat))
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
    const target = lngLat instanceof LngLat ? lngLat.getOrg() : lngLat
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('amap').Geocoder)({
        radius: 1000,
      })
      geocoder.getAddress(target, (status: any, result: any) => {
        if (status === 'complete' && result.info === 'OK') {
          const component = result.regeocode.addressComponent
          let city = component.city
          if (city === '') {
            // 直辖市和县级市的时候 city 可能为空
            const prefix = component.adcode.substring(0, 2)
            if (prefix === '11' || prefix === '12' || prefix === '31' || prefix === '50') {
              city = component.province
            } else {
              city = component.district
            }
          }
          resolve({
            address: result.regeocode.formattedAddress,
            addressComponent: {
              country: null,
              province: component.province,
              city,
              district: component.district,
              street: component.street,
              streetNumber: component.streetNumber,
            },
          })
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
