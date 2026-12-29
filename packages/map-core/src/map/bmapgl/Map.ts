import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { createClickPayload, unwrapVendorLngLat } from '../base/interop'
import { computeDistanceMeters } from '../base/location'
import { runSdkGeocoder } from '../base/sdk-geocoder'
import { getVendorCoordinateType } from '../base/vendor-coord'
import util from './util'
import LngLat from './LngLat'
import Bounds from './Bounds'
import Pixel from './Pixel'
import type { GeocoderRequestOptions, IBounds, IGeocoder, ILngLat, IMap, IMapAdapter, IPixel } from '../interface'
import Basic from '../base/Basic'

interface BmapListenerRecord {
  method: string
  eventName: string
  callback: (e?: any) => void
  context: any
  handler: (e?: any) => void
}

export default class Map extends Basic implements IMap {
  public readonly vendor = 'bmapgl' as const

  static get defaultAdapter() {
    return {}
  }

  private listeners: BmapListenerRecord[] = []

  constructor(adapter: IMapAdapter) {
    super()
    const params: any = {
      zoomEnable: true,
      resizeEnable: true,
    }
    if (typeof adapter.container === 'string') {
      const dom = typeof document !== 'undefined' ? document.getElementById(adapter.container) : null
      dom?.classList.add('sparknest-map-wrapper')
    } else if (typeof HTMLElement !== 'undefined' && adapter.container instanceof HTMLElement) {
      adapter.container.classList.add('sparknest-map-wrapper')
    }
    this.self = new (getVendorNamespace('bmapgl').Map)(adapter.container, params)
    if (adapter.center) {
      // unwrapVendorLngLat 返回的 BMapGL.Point 已按当前 coordinateType 完成转换，绝不二次偏移
      this.self.centerAndZoom(
        unwrapVendorLngLat(adapter.center, 'bmapgl', LngLat),
        adapter.zoom ?? 15,
      )
    }
    if (adapter.dragEnable === false) {
      this.self.disableDragging()
    } else {
      this.self.enableDragging()
    }
    if (adapter.keyboardEnable) {
      this.self.enableKeyboard()
    } else {
      this.self.disableKeyboard()
    }
    const enableWheel =
      this.isExist(adapter.zoomEnable) ? Boolean(adapter.zoomEnable) : adapter.scrollWheelZoom !== false
    if (enableWheel) {
      this.self.enableScrollWheelZoom()
    } else {
      this.self.disableScrollWheelZoom()
    }
    const enableDblClick =
      this.isExist(adapter.zoomEnable) ? Boolean(adapter.zoomEnable) : adapter.doubleClickZoom !== false
    if (enableDblClick) {
      this.self.enableDoubleClickZoom()
    } else {
      this.self.disableDoubleClickZoom()
    }
    if (adapter.zoomControl) {
      this.addControl('zoom')
    }
  }

  public getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number {
    if (typeof this.self.getDistance === 'function') {
      return this.self.getDistance(
        unwrapVendorLngLat(lngLat1, 'bmapgl', LngLat),
        unwrapVendorLngLat(lngLat2, 'bmapgl', LngLat),
      )
    }
    return computeDistanceMeters(lngLat1.getLng(), lngLat1.getLat(), lngLat2.getLng(), lngLat2.getLat())
  }

  public addControl(type: string) {
    switch (type) {
      case 'zoom':
        this.self.addControl(new (getVendorNamespace('bmapgl').ZoomControl)({ anchor: 0 }))
        break
      case 'scale':
        this.self.addControl(new (getVendorNamespace('bmapgl').ScaleControl)())
        break
      default:
        break
    }
  }

  public on(method: string, callback: (e?: any) => void, context?: any) {
    let eventName = ''
    let handler: ((e?: any) => void) | undefined
    if (method === 'tilesloaded' || method === 'zoomend' || method === 'moveend') {
      eventName = method
      handler = () => {
        callback.apply(context)
      }
    } else if (method === 'click') {
      eventName = 'click'
      handler = (e: any) => {
        const rawPt = e?.latlng ?? e?.point
        const pt = rawPt ? LngLat.fromNative(rawPt) : new LngLat(0, 0)
        const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
        callback.call(context, createClickPayload(pt, px, e))
      }
    }
    if (!eventName || !handler) return
    this.self.addEventListener(eventName, handler)
    this.listeners.push({ method, eventName, callback, context, handler })
  }

  public off(method: string, callback: (e?: any) => void, context?: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.self.removeEventListener(item.eventName, item.handler)
      }
      return !matched
    })
  }

  public clearInfoWindow() {
    this.self.closeInfoWindow?.()
  }

  public clearMap() {
    if (this.self.clearOverlays) {
      this.self.clearOverlays()
    } else {
      this.self.clearMap?.()
    }
  }

  public destroy() {
    for (const item of this.listeners) {
      this.self.removeEventListener?.(item.eventName, item.handler)
    }
    this.listeners = []
    this.self.destroy?.()
  }

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: ILngLat) {
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'bmapgl', LngLat))
  }

  public getCenter(): ILngLat {
    return LngLat.fromNative(this.self.getCenter())
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds(): IBounds {
    const b = this.self.getBounds()
    return new Bounds(LngLat.fromNative(b.getSouthWest()), LngLat.fromNative(b.getNorthEast()))
  }

  public setBounds(bounds: IBounds) {
    const sw = unwrapVendorLngLat(bounds.getSouthWest(), 'bmapgl', LngLat)
    const ne = unwrapVendorLngLat(bounds.getNorthEast(), 'bmapgl', LngLat)
    if (this.self.setViewport) {
      this.self.setViewport([sw, ne])
    } else {
      this.self.setBounds?.(bounds.getOrg())
    }
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('bmapgl', points)
  }

  public geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder> {
    return runSdkGeocoder('bmapgl', lngLat.getLng(), lngLat.getLat(), {
      signal: options?.signal,
      coordinateType: getVendorCoordinateType('bmapgl'),
    })
  }

  public fromPixelToLngLat(pixel: IPixel): ILngLat {
    const raw =
      typeof this.self.pixelToPoint === 'function'
        ? this.self.pixelToPoint(pixel.getOrg())
        : this.self.pixelToLngLat(pixel.getOrg(), this.self.getZoom())
    return util.convertLngLat(raw)
  }

  public fromLngLatToPixel(lngLat: ILngLat): IPixel {
    const nativePt = unwrapVendorLngLat(lngLat, 'bmapgl', LngLat)
    const raw =
      typeof this.self.pointToPixel === 'function'
        ? this.self.pointToPixel(nativePt)
        : this.self.lnglatToPixel(nativePt, this.self.getZoom())
    return util.convertPixel(raw)
  }
}
