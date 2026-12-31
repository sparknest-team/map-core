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
import Pixel from './Pixel'
import { SharedMultiMarkerHub } from './SharedMultiMarkerHub'
import util from './util'

interface QqmapglListenerRecord {
  method: string
  eventName: string
  callback: (e?: any) => void
  context: any
  handler: (e?: any) => void
  timer?: ReturnType<typeof setTimeout>
}

export interface QqmapglTrackableOverlay {
  setMap(map: IMap | null): void
  close?: () => void
  destroy?: () => void
}

export default class Map extends Basic implements IMap {
  public readonly vendor = 'qqmapgl' as const

  static get defaultAdapter() {
    return {}
  }

  private listeners: QqmapglListenerRecord[] = []
  private markerHub?: SharedMultiMarkerHub
  private readonly overlays = new Set<QqmapglTrackableOverlay>()
  private readonly infoWindows = new Set<{
    close: () => void
    setMap: (m: IMap | null) => void
    destroy?: () => void
  }>()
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

    this.containerEl = resolveContainerElement(adapter.container)
    const resolvedContainer = this.containerEl ?? adapter.container

    const ns = getVendorNamespace('qqmapgl')
    const params: Record<string, any> = {
      showControl: false,
    }
    if (this.isExist(adapter.zoom)) {
      params.zoom = adapter.zoom
    }
    if (typeof adapter.mapStyle === 'string' && adapter.mapStyle) {
      params.mapStyleId = adapter.mapStyle
    }
    if (adapter.center) {
      params.center = unwrapVendorLngLat(adapter.center, 'qqmapgl', LngLat)
    }
    if (this.isExist(adapter.dragEnable)) {
      params.draggable = Boolean(adapter.dragEnable)
    }
    let zoomInteractive = true
    if (this.isExist(adapter.zoomEnable)) {
      const z = Boolean(adapter.zoomEnable)
      zoomInteractive = z
      params.scrollable = z
      params.doubleClickZoom = z
    } else {
      if (this.isExist(adapter.scrollWheelZoom)) {
        params.scrollable = Boolean(adapter.scrollWheelZoom)
      }
      if (this.isExist(adapter.doubleClickZoom)) {
        params.doubleClickZoom = Boolean(adapter.doubleClickZoom)
      }
    }

    this.self = new ns.Map(resolvedContainer, params)
    this.controlsManager = new MapControlsManager(
      this,
      'qqmapgl',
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

  /** 获取当前地图实例统一管理的共享 MultiMarker 图层池 */
  public getSharedMarkerHub(): SharedMultiMarkerHub {
    if (!this.markerHub) {
      this.markerHub = new SharedMultiMarkerHub(this.self)
    }
    return this.markerHub
  }

  public registerOverlay(overlay: QqmapglTrackableOverlay): void {
    this.overlays.add(overlay)
  }

  public unregisterOverlay(overlay: QqmapglTrackableOverlay): void {
    this.overlays.delete(overlay)
  }

  public registerInfoWindow(iw: { close: () => void; setMap: (m: IMap | null) => void }): void {
    this.infoWindows.add(iw)
  }

  public unregisterInfoWindow(iw: { close: () => void; setMap: (m: IMap | null) => void }): void {
    this.infoWindows.delete(iw)
  }

  public getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number {
    const compute = getVendorNamespace('qqmapgl').geometry?.computeDistance
    if (typeof compute === 'function') {
      return compute([
        unwrapVendorLngLat(lngLat1, 'qqmapgl', LngLat),
        unwrapVendorLngLat(lngLat2, 'qqmapgl', LngLat),
      ])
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
      eventName = 'zoom_changed'
      const record: QqmapglListenerRecord = {
        method,
        eventName,
        callback,
        context,
        handler: () => {},
      }
      record.handler = () => {
        if (record.timer) clearTimeout(record.timer)
        record.timer = setTimeout(() => {
          record.timer = undefined
          callback.call(context, { zoom: this.readSafeZoom() })
        }, 80)
      }
      this.self.on?.(eventName, record.handler)
      this.listeners.push(record)
      return
    } else if (method === 'moveEnd') {
      eventName = 'moveend'
      handler = () => {
        const pt = this.readSafeCenter()
        callback.call(context, { lngLat: pt, lng: pt.getLng(), lat: pt.getLat() })
      }
    } else if (method === 'click') {
      eventName = 'click'
      handler = (e: any) => {
        const rawPt = e?.latLng ?? e?.lngLat
        const pt = rawPt ? LngLat.fromNative(rawPt) : this.readSafeCenter()
        const rawPx = e?.point ?? e?.pixel
        const px = rawPx ? new Pixel(rawPx.x, rawPx.y) : undefined
        callback.call(context, createClickPayload(pt, px, e))
      }
    }
    if (!eventName || !handler) return
    this.self.on?.(eventName, handler)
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
        if (item.timer) {
          clearTimeout(item.timer)
          item.timer = undefined
        }
        this.self.off?.(item.eventName, item.handler)
      }
      return !matched
    })
  }

  public clearInfoWindow(): void {
    for (const iw of Array.from(this.infoWindows)) {
      iw.close()
    }
  }

  public clearMap(): void {
    this.markerHub?.clearAll()
    for (const overlay of Array.from(this.overlays)) {
      overlay.setMap(null)
    }
    this.overlays.clear()
    this.clearInfoWindow()
  }

  public destroy(): void {
    this.controlsManager.destroy()
    for (const item of this.listeners) {
      if (item.timer) {
        clearTimeout(item.timer)
        item.timer = undefined
      }
      this.self.off?.(item.eventName, item.handler)
    }
    this.listeners = []
    const trackedOverlays = Array.from(this.overlays)
    this.clearMap()
    for (const overlay of trackedOverlays) {
      overlay.destroy?.()
    }
    this.markerHub?.destroy()
    this.markerHub = undefined
    for (const iw of Array.from(this.infoWindows)) {
      iw.setMap(null)
      iw.destroy?.()
    }
    this.infoWindows.clear()
    this.self.destroy?.()
  }

  public getZoom(): number {
    return this.self.getZoom()
  }

  public setZoom(level: number): void {
    this.fallbackZoom = level
    const curCenter = this.self.getCenter?.()
    const clonedCenter = curCenter
      ? unwrapVendorLngLat(LngLat.fromNative(curCenter), 'qqmapgl', LngLat)
      : undefined
    this.self.setZoom(level)
    if (clonedCenter && typeof this.self.setCenter === 'function') {
      this.self.setCenter(clonedCenter)
    }
  }

  public setCenter(lngLat: ILngLat): void {
    this.fallbackCenter = new LngLat(lngLat.getLng(), lngLat.getLat())
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'qqmapgl', LngLat))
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
    this.self.fitBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('qqmapgl', points)
  }

  public geocoder(lngLat: ILngLat, options?: GeocoderRequestOptions): Promise<IGeocoder> {
    return runSdkGeocoder('qqmapgl', lngLat.getLng(), lngLat.getLat(), {
      signal: options?.signal,
      coordinateType: getVendorCoordinateType('qqmapgl'),
    })
  }

  public fromPixelToLngLat(pixel: IPixel): ILngLat {
    const raw = this.self.unprojectFromContainer(pixel.getOrg())
    return util.convertLngLat(raw)
  }

  public fromLngLatToPixel(lngLat: ILngLat): IPixel {
    const nativePt = unwrapVendorLngLat(lngLat, 'qqmapgl', LngLat)
    const raw = this.self.projectToContainer(nativePt)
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
