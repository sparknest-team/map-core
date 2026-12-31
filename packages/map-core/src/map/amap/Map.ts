import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import { getBoundsFromPoints } from '../base/bounds'
import { createClickPayload, unwrapVendorLngLat } from '../base/interop'
import { computeDistanceMeters } from '../base/location'
import {
  isControlEventName,
  MapControlsManager,
  resolveContainerElement,
} from '../base/MapControlsManager'
import { runSdkGeocoder } from '../base/sdk-geocoder'
import { getVendorCoordinateType } from '../base/vendor-coord'
import type {
  GeocoderRequestOptions,
  IBounds,
  IGeocoder,
  ILngLat,
  IMap,
  IMapAdapter,
  IPixel,
  MapControlsConfig,
  MapLocateEvent,
  MapLocateRequestOptions,
} from '../interface'
import LngLat from './LngLat'
import util from './util'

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
  private readonly containerEl?: HTMLElement
  private readonly controlsManager: MapControlsManager
  private fallbackCenter: LngLat
  private fallbackZoom: number

  constructor(adapter: IMapAdapter) {
    super()
    this.fallbackZoom = adapter.zoom ?? 15
    this.fallbackCenter = adapter.center
      ? new LngLat(adapter.center.getLng(), adapter.center.getLat())
      : new LngLat(116.397428, 39.90923)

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

    this.containerEl = resolveContainerElement(adapter.container)
    this.self = new (getVendorNamespace('amap').Map)(adapter.container, params)
    this.controlsManager = new MapControlsManager(
      this,
      'amap',
      this.containerEl,
      (lng, lat) => new LngLat(lng, lat),
      Boolean(params.zoomEnable),
      adapter.controls,
    )
  }

  public setControls(controls: boolean | MapControlsConfig): void {
    this.controlsManager.setControls(controls)
  }

  public getControls(): MapControlsConfig {
    return this.controlsManager.getControls()
  }

  public locate(options?: MapLocateRequestOptions): Promise<MapLocateEvent> {
    return this.controlsManager.locate(options)
  }

  public setFullscreen(fullscreen: boolean): Promise<void> {
    return this.controlsManager.setFullscreen(fullscreen)
  }

  public isFullscreen(): boolean {
    return this.controlsManager.isFullscreen()
  }

  public getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number {
    const p1 = unwrapVendorLngLat(lngLat1, 'amap', LngLat)
    const p2 = unwrapVendorLngLat(lngLat2, 'amap', LngLat)
    if (typeof p1?.distance === 'function') {
      return p1.distance(p2)
    }
    return computeDistanceMeters(
      lngLat1.getLng(),
      lngLat1.getLat(),
      lngLat2.getLng(),
      lngLat2.getLat(),
    )
  }

  public on(method: string, callback: (e?: any) => void, context?: any): void {
    if (isControlEventName(method)) {
      this.controlsManager.on(method, callback, context)
      return
    }
    let eventName = ''
    let handler: ((e?: any) => void) | undefined
    if (method === 'tilesLoaded') {
      eventName = 'complete'
      handler = () => callback.call(context, undefined)
    } else if (method === 'zoomEnd') {
      eventName = 'zoomend'
      handler = () => callback.call(context, { zoom: this.readSafeZoom() })
    } else if (method === 'moveEnd') {
      eventName = 'moveend'
      handler = () => {
        const pt = this.readSafeCenter()
        callback.call(context, { lngLat: pt, lng: pt.getLng(), lat: pt.getLat() })
      }
    } else if (method === 'click') {
      eventName = 'click'
      handler = (e: any) => {
        const pt = LngLat.fromNative(e?.lnglat)
        const px = e?.pixel != null ? util.convertPixel(e.pixel) : undefined
        callback.call(context, createClickPayload(pt, px, e))
      }
    }
    if (!eventName || !handler) return
    this.self.on?.(eventName, handler, context)
    this.listeners.push({ method, eventName, callback, context, handler })
  }

  public off(method: string, callback: (e?: any) => void, context?: any): void {
    if (isControlEventName(method)) {
      this.controlsManager.off(method, callback, context)
      return
    }
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.self.off?.(item.eventName, item.handler, item.context)
      }
      return !matched
    })
  }

  public destroy(): void {
    this.controlsManager.destroy()
    for (const item of this.listeners) {
      this.self.off?.(item.eventName, item.handler, item.context)
    }
    this.listeners = []
    this.self.destroy?.()
  }

  public clearMap(): void {
    this.self.clearMap()
  }

  public clearInfoWindow(): void {
    this.self.clearInfoWindow()
  }

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number): void {
    this.fallbackZoom = level
    const curCenter = this.self.getCenter?.()
    if (curCenter && typeof this.self.setZoomAndCenter === 'function') {
      this.self.setZoomAndCenter(level, curCenter, true)
    } else {
      this.self.setZoom(level)
    }
  }

  public setCenter(lngLat: ILngLat): void {
    this.fallbackCenter = new LngLat(lngLat.getLng(), lngLat.getLat())
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'amap', LngLat), true)
  }

  public getCenter(): ILngLat {
    return LngLat.fromNative(this.self.getCenter())
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer?.() ?? (this.containerEl as HTMLElement)
  }

  public getBounds(): IBounds {
    return util.convertBounds(this.self.getBounds())
  }

  public setBounds(bounds: IBounds): void {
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

  public panTo(params: any): void {
    this.self.panTo(params)
  }

  private readSafeZoom(): number {
    if (typeof this.self?.getZoom === 'function') {
      const z = this.self.getZoom()
      if (typeof z === 'number' && Number.isFinite(z)) return z
    }
    return this.fallbackZoom
  }

  private readSafeCenter(): ILngLat {
    if (typeof this.self?.getCenter === 'function') {
      const raw = this.self.getCenter()
      if (raw) return LngLat.fromNative(raw)
    }
    return this.fallbackCenter
  }
}
