import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { createClickPayload, unwrapVendorLngLat } from '../base/interop'
import { computeDistanceMeters } from '../base/location'
import { runSdkGeocoder } from '../base/sdk-geocoder'
import { getVendorCoordinateType } from '../base/vendor-coord'
import util from './util'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { GeocoderRequestOptions, IBounds, IGeocoder, ILngLat, IMap, IMapAdapter, IPixel } from '../interface'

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
      const dom = typeof document !== 'undefined' ? document.getElementById(adapter.container) : null
      dom?.classList.add('sparknest-map-wrapper')
    } else if (typeof HTMLElement !== 'undefined' && adapter.container instanceof HTMLElement) {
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

  public getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number {
    const p1 = unwrapVendorLngLat(lngLat1, 'amap', LngLat)
    const p2 = unwrapVendorLngLat(lngLat2, 'amap', LngLat)
    if (typeof p1?.distance === 'function') {
      return p1.distance(p2)
    }
    return computeDistanceMeters(lngLat1.getLng(), lngLat1.getLat(), lngLat2.getLng(), lngLat2.getLat())
  }

  public addControl(type: string) {
    if (type === 'toolbar') {
      const toolBar = new (getVendorNamespace('amap').ToolBar)({
        visible: true,
      })
      this.self.addControl(toolBar)
    }
  }

  public on(method: string, callback: (e?: any) => void, context?: any) {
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
        const pt = LngLat.fromNative(e?.lnglat)
        const px = e?.pixel != null ? util.convertPixel(e.pixel) : undefined
        callback.call(context, createClickPayload(pt, px, e))
      }
    }
    if (!eventName) return
    this.self.on(eventName, handler, context)
    this.listeners.push({ method, eventName, callback, context, handler })
  }

  public off(method: string, callback: (e?: any) => void, context?: any) {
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

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: ILngLat) {
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'amap', LngLat))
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
    this.self.setBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('amap', points)
  }

  public geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder> {
    return runSdkGeocoder('amap', lngLat.getLng(), lngLat.getLat(), {
      signal: options?.signal,
      coordinateType: getVendorCoordinateType('amap'),
    })
  }

  public fromPixelToLngLat(pixel: IPixel): ILngLat {
    const raw =
      typeof this.self.containerToLngLat === 'function'
        ? this.self.containerToLngLat(pixel.getOrg())
        : this.self.pixelToLngLat(pixel.getOrg(), this.self.getZoom())
    return util.convertLngLat(raw)
  }

  public fromLngLatToPixel(lngLat: ILngLat): IPixel {
    const nativePt = unwrapVendorLngLat(lngLat, 'amap', LngLat)
    const raw =
      typeof this.self.lngLatToContainer === 'function'
        ? this.self.lngLatToContainer(nativePt)
        : this.self.lnglatToPixel(nativePt, this.self.getZoom())
    return util.convertPixel(raw)
  }

  public panTo(params: any) {
    this.self.panTo(params)
  }
}
