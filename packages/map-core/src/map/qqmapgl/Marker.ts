import { getVendorNamespace } from '../vendor-ns'
import { createClickPayload, unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IMarker } from '../interface/IMarker'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'
import LngLat from './LngLat'
import type Map from './Map'
import Pixel from './Pixel'
import { createDomMarkerOverlay, type DomMarkerOverlayInstance } from './custom/DomMarkerOverlay'

let markerSeq = 0

interface MarkerListener {
  method: string
  callback: (e: any) => void
  context: any
}

export default class Marker extends Basic implements IMarker {
  public readonly vendor = 'qqmapgl' as const

  static get defaultAdapter() {
    return {}
  }

  private readonly geometryId = `sparknest_qqgl_marker_${++markerSeq}`
  private map?: Map
  private position?: LngLat
  private zIndex = 0
  private content?: string
  private readonly icon?: IMarkerAdapter['icon']
  private readonly offset?: IMarkerAdapter['offset']
  private readonly angle?: number
  private readonly autoRotation?: boolean
  private domOverlay?: DomMarkerOverlayInstance
  private listeners: MarkerListener[] = []

  constructor(adapter: IMarkerAdapter) {
    super()
    this.icon = adapter.icon
    this.offset = adapter.offset
    this.angle = adapter.angle
    this.autoRotation = adapter.autoRotation
    this.content = adapter.content

    if (adapter.position) {
      this.position =
        adapter.position instanceof LngLat
          ? adapter.position
          : new LngLat(adapter.position.getLng(), adapter.position.getLat())
    }
    if (adapter.onClick) {
      this.on('click', adapter.onClick, this)
    }
    if (adapter.map) {
      this.setMap(adapter.map)
    }
  }

  public setZIndex(index: number): void {
    if (this.zIndex === index) return
    const prevZ = this.zIndex
    this.zIndex = index
    if (this.domOverlay) {
      this.domOverlay.setZIndex(index)
      return
    }
    if (this.map) {
      const hub = this.map.getSharedMarkerHub()
      hub.remove(this.geometryId, prevZ)
      this.self = this.mountToHub()
    }
  }

  public setPosition(lngLat: ILngLat): void {
    this.position =
      lngLat instanceof LngLat ? lngLat : new LngLat(lngLat.getLng(), lngLat.getLat())
    const nativePt = unwrapVendorLngLat(this.position, 'qqmapgl', LngLat)
    if (this.domOverlay) {
      this.domOverlay.setPosition(nativePt)
      return
    }
    if (this.map) {
      this.self = this.mountToHub()
    }
  }

  public getPosition(): ILngLat {
    return this.position ?? new LngLat(0, 0)
  }

  public setContent(content: string): void {
    this.content = content
    if (this.domOverlay) {
      this.domOverlay.setContent(content)
      return
    }
    if (this.map) {
      this.map.getSharedMarkerHub().remove(this.geometryId, this.zIndex)
      this.mountDomOverlay()
    }
  }

  public setMap(map: IMap | null): void {
    if (!map) {
      if (this.domOverlay) {
        this.domOverlay.setMap(null)
        this.domOverlay.destroy()
        this.domOverlay = undefined
      }
      if (this.map) {
        this.map.getSharedMarkerHub().remove(this.geometryId, this.zIndex)
        this.map.unregisterOverlay(this)
      }
      this.map = undefined
      return
    }

    unwrapVendorMap(map, 'qqmapgl')
    if (this.map && this.map !== map) {
      this.setMap(null)
    }
    this.map = map as Map
    this.map.registerOverlay(this)
    if (this.content) {
      this.mountDomOverlay()
    } else {
      this.self = this.mountToHub()
    }
  }

  public on(method: string, callback: (e: any) => void, context?: any): void {
    this.listeners.push({ method, callback, context })
  }

  public off(method: string, callback: (e: any) => void, context?: any): void {
    this.listeners = this.listeners.filter(
      (item) =>
        !(
          item.method === method &&
          item.callback === callback &&
          (context === undefined || item.context === context)
        ),
    )
  }

  public moveTo(lngLat: ILngLat, time: number): void {
    if (!this.map || this.domOverlay) {
      this.setPosition(lngLat)
      return
    }
    const start = this.getPosition()
    const nativePath = [
      unwrapVendorLngLat(start, 'qqmapgl', LngLat),
      unwrapVendorLngLat(lngLat, 'qqmapgl', LngLat),
    ]
    this.position =
      lngLat instanceof LngLat ? lngLat : new LngLat(lngLat.getLng(), lngLat.getLat())
    this.map.getSharedMarkerHub().moveAlong(this.geometryId, this.zIndex, nativePath, {
      duration: time,
      autoRotation: this.autoRotation,
    })
  }

  public moveAlong(lngLats: ILngLat[], speed: number): void {
    if (!this.map || this.domOverlay || !lngLats.length) return
    const nativePath = lngLats.map((pt) => unwrapVendorLngLat(pt, 'qqmapgl', LngLat))
    const last = lngLats[lngLats.length - 1]
    this.position = last instanceof LngLat ? last : new LngLat(last.getLng(), last.getLat())
    this.map.getSharedMarkerHub().moveAlong(this.geometryId, this.zIndex, nativePath, {
      speed,
      autoRotation: this.autoRotation,
    })
  }

  public pauseMove(): void {
    this.map?.getSharedMarkerHub().controlMove(this.zIndex, 'pauseMove')
  }

  public resumeMove(): void {
    this.map?.getSharedMarkerHub().controlMove(this.zIndex, 'resumeMove')
  }

  public stopMove(): void {
    this.map?.getSharedMarkerHub().controlMove(this.zIndex, 'stopMove')
  }

  private mountToHub(): any {
    const hub = this.map!.getSharedMarkerHub()
    return hub.upsert({
      id: this.geometryId,
      zIndex: this.zIndex,
      position: this.position ? unwrapVendorLngLat(this.position, 'qqmapgl', LngLat) : undefined,
      icon: this.icon,
      offset: this.offset,
      angle: this.angle,
      autoRotation: this.autoRotation,
      onNativeEvent: (type, payload) => this.dispatchEvent(type, payload),
    })
  }

  private mountDomOverlay(): void {
    const ns = getVendorNamespace('qqmapgl')
    const nativeMap = this.map!.getOrg()
    this.domOverlay?.destroy()
    this.domOverlay = createDomMarkerOverlay(ns, {
      map: nativeMap,
      position: this.position ? unwrapVendorLngLat(this.position, 'qqmapgl', LngLat) : undefined,
      content: this.content ?? '',
      offset: this.offset
        ? { x: this.offset.getWidth(), y: this.offset.getHeight() }
        : undefined,
      zIndex: this.zIndex || 1,
      onClick: (ev) => this.dispatchEvent('click', { originalEvent: ev }),
    })
    this.self = this.domOverlay
  }

  private dispatchEvent(type: 'click' | 'moving' | 'moveend', e: any): void {
    const matched = this.listeners.filter((l) => l.method === type)
    if (!matched.length) return

    if (type === 'click') {
      const rawPt = e?.latLng ?? e?.geometry?.position
      const pt = rawPt ? LngLat.fromNative(rawPt) : this.getPosition()
      const rawPx = e?.point ?? e?.pixel
      const px = rawPx ? new Pixel(rawPx.x, rawPx.y) : undefined
      const payload = createClickPayload(pt, px, e)
      for (const item of matched) {
        item.callback.call(item.context, payload)
      }
      return
    }

    if (type === 'moving') {
      const passedPath = (e?.passedLatLngs ?? []).map((pt: any) => LngLat.fromNative(pt))
      for (const item of matched) {
        item.callback.call(item.context, { passedPath })
      }
      return
    }

    for (const item of matched) {
      item.callback.call(item.context, e)
    }
  }
}
