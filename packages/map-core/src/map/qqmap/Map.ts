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
import Marker from './Marker'
import Pixel from './Pixel'
import Polyline from './Polyline'
import util from './util'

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
  private readonly containerEl?: HTMLElement
  private readonly controlsManager: MapControlsManager
  private fallbackCenter: LngLat
  private lastMoveEndCenter: ILngLat
  private fallbackZoom: number

  constructor(adapter: IMapAdapter) {
    super()
    this.fallbackZoom = adapter.zoom ?? 15
    this.fallbackCenter = adapter.center
      ? new LngLat(adapter.center.getLng(), adapter.center.getLat())
      : new LngLat(116.397428, 39.90923)
    this.lastMoveEndCenter = this.fallbackCenter

    this.containerEl = resolveContainerElement(adapter.container)
    const ns = getVendorNamespace('qqmap')
    const params: any = {
      zoomEnable: true,
      resizeEnable: true,
      zoomControl: false,
      panControl: false,
      scaleControl: false,
      mapTypeControl: false,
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
    }
    this.self = new ns.Map(adapter.container, params)
    this.controlsManager = new MapControlsManager(
      this,
      'qqmap',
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

  public setMapCache(cache: Marker | Polyline): void {
    if (cache instanceof Marker && this.markerCache.indexOf(cache) === -1) {
      this.markerCache.push(cache)
    }
    if (cache instanceof Polyline && this.polylineCache.indexOf(cache) === -1) {
      this.polylineCache.push(cache)
    }
  }

  public removeMapCache(cache: Marker | Polyline): void {
    if (cache instanceof Marker) {
      const idx = this.markerCache.indexOf(cache)
      if (idx !== -1) this.markerCache.splice(idx, 1)
    }
    if (cache instanceof Polyline) {
      const idx = this.polylineCache.indexOf(cache)
      if (idx !== -1) this.polylineCache.splice(idx, 1)
    }
  }

  public getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number {
    const spherical = getVendorNamespace('qqmap').geometry?.spherical
    if (spherical?.computeDistanceBetween) {
      return spherical.computeDistanceBetween(
        unwrapVendorLngLat(lngLat1, 'qqmap', LngLat),
        unwrapVendorLngLat(lngLat2, 'qqmap', LngLat),
      )
    }
    return computeDistanceMeters(
      lngLat1.getLng(),
      lngLat1.getLat(),
      lngLat2.getLng(),
      lngLat2.getLat(),
    )
  }

  public destroy(): void {
    this.controlsManager.destroy()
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

  public on(method: string, callback: (e?: any) => void, context?: any): void {
    if (isControlEventName(method)) {
      this.controlsManager.on(method, callback, context)
      return
    }
    const addListener = getVendorNamespace('qqmap').event?.addListener as any
    if (typeof addListener !== 'function') return
    let listener = null
    if (method === 'tilesLoaded') {
      listener = addListener(this.self, 'tilesloaded', () => {
        callback.call(context, undefined)
      })
    } else if (method === 'zoomEnd') {
      listener = addListener(this.self, 'zoom_changed', () => {
        callback.call(context, { zoom: this.readSafeZoom() })
      })
    } else if (method === 'moveEnd') {
      listener = addListener(this.self, 'idle', () => {
        const pt = this.readSafeCenter()
        if (this.lastMoveEndCenter && this.lastMoveEndCenter.equals(pt)) {
          return
        }
        this.lastMoveEndCenter = pt
        callback.call(context, { lngLat: pt, lng: pt.getLng(), lat: pt.getLat() })
      })
    } else if (method === 'click') {
      listener = addListener(this.self, 'click', (e: any) => {
        const pt = LngLat.fromNative(e?.latLng)
        const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
        callback.call(context, createClickPayload(pt, px, e))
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

  public off(method: string, callback: (e?: any) => void, context?: any): void {
    if (isControlEventName(method)) {
      this.controlsManager.off(method, callback, context)
      return
    }
    const removeListener = getVendorNamespace('qqmap').event?.removeListener as any
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.callback === callback &&
        item.method === method &&
        (context === undefined || item.context === context)
      if (matched && item.listener && typeof removeListener === 'function') {
        removeListener(item.listener)
      }
      return !matched
    })
  }

  public clearMap(): void {
    ;[...this.polylineCache].forEach((item) => {
      item.setMap(null)
    })
    ;[...this.markerCache].forEach((item) => {
      item.setMap(null)
    })
  }

  public clearInfoWindow(): void {}

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number): void {
    this.fallbackZoom = level
    const curCenter = this.self.getCenter?.()
    const clonedCenter = curCenter ? unwrapVendorLngLat(LngLat.fromNative(curCenter), 'qqmap', LngLat) : undefined
    this.self.setZoom(level)
    if (clonedCenter && typeof this.self.setCenter === 'function') {
      this.self.setCenter(clonedCenter)
    }
  }

  public setCenter(lngLat: ILngLat): void {
    const next = new LngLat(lngLat.getLng(), lngLat.getLat())
    this.fallbackCenter = next
    this.lastMoveEndCenter = next
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'qqmap', LngLat))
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
    this.self.fitBounds(bounds.getOrg(), 0)
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('qqmap', points)
  }

  public geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder> {
    return runSdkGeocoder('qqmap', lngLat.getLng(), lngLat.getLat(), {
      signal: options?.signal,
      coordinateType: getVendorCoordinateType('qqmap'),
    })
  }

  public fromPixelToLngLat(pixel: IPixel): ILngLat {
    const proj = this.self.getProjection()
    if (proj?.fromContainerPixelToLatLng) {
      return util.convertLngLat(proj.fromContainerPixelToLatLng(pixel.getOrg()))
    }
    return util.convertLngLat(proj.fromPointToLatLng(pixel.getOrg()))
  }

  public fromLngLatToPixel(lngLat: ILngLat): IPixel {
    const proj = this.self.getProjection()
    const nativePt = unwrapVendorLngLat(lngLat, 'qqmap', LngLat)
    if (proj?.fromLatLngToContainerPixel) {
      return util.convertPixel(proj.fromLatLngToContainerPixel(nativePt))
    }
    return util.convertPixel(proj.fromLatLngToPoint(nativePt))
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
