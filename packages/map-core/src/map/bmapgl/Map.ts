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
import Bounds from './Bounds'
import LngLat from './LngLat'
import Pixel from './Pixel'
import util from './util'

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
    }
    this.containerEl = resolveContainerElement(adapter.container)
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

    const zoomInteractive = this.isExist(adapter.zoomEnable)
      ? Boolean(adapter.zoomEnable)
      : true

    this.controlsManager = new MapControlsManager(
      this,
      'bmapgl',
      this.containerEl,
      (lng, lat) => new LngLat(lng, lat),
      zoomInteractive,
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
    if (typeof this.self.getDistance === 'function') {
      return this.self.getDistance(
        unwrapVendorLngLat(lngLat1, 'bmapgl', LngLat),
        unwrapVendorLngLat(lngLat2, 'bmapgl', LngLat),
      )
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
      eventName = 'tilesloaded'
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
        const rawPt = e?.latlng ?? e?.point
        const pt = rawPt ? LngLat.fromNative(rawPt) : new LngLat(0, 0)
        const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
        callback.call(context, createClickPayload(pt, px, e))
      }
    }
    if (!eventName || !handler) return
    this.self.addEventListener?.(eventName, handler)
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
        this.self.removeEventListener?.(item.eventName, item.handler)
      }
      return !matched
    })
  }

  public clearInfoWindow(): void {
    this.self.closeInfoWindow?.()
  }

  public clearMap(): void {
    if (this.self.clearOverlays) {
      this.self.clearOverlays()
    } else {
      this.self.clearMap?.()
    }
  }

  public destroy(): void {
    this.controlsManager.destroy()
    for (const item of this.listeners) {
      this.self.removeEventListener?.(item.eventName, item.handler)
    }
    this.listeners = []
    this.self.destroy?.()
  }

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number): void {
    this.fallbackZoom = level
    const curCenter = this.self.getCenter?.()
    const clonedCenter =
      curCenter && typeof curCenter.lng === 'number' && typeof curCenter.lat === 'number'
        ? unwrapVendorLngLat(LngLat.fromNative(curCenter), 'bmapgl', LngLat)
        : curCenter
    this.self.setZoom(level, { noAnimation: true })
    if (clonedCenter && typeof this.self.setCenter === 'function') {
      this.self.setCenter(clonedCenter, { noAnimation: true })
    }
  }

  public setCenter(lngLat: ILngLat): void {
    this.fallbackCenter = new LngLat(lngLat.getLng(), lngLat.getLat())
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'bmapgl', LngLat), { noAnimation: true })
  }

  public getCenter(): ILngLat {
    return LngLat.fromNative(this.self.getCenter())
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer?.() ?? (this.containerEl as HTMLElement)
  }

  public getBounds(): IBounds {
    const b = this.self.getBounds()
    return new Bounds(LngLat.fromNative(b.getSouthWest()), LngLat.fromNative(b.getNorthEast()))
  }

  public setBounds(bounds: IBounds): void {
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
