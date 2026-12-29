import { getVendorNamespace } from '../vendor-ns'
import { createClickPayload, unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IMarker } from '../interface/IMarker'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'
import LngLat from './LngLat'
import Pixel from './Pixel'
import util from './util'

export default class Marker extends Basic implements IMarker {
  public readonly vendor = 'bmapgl' as const

  static get defaultAdapter() {
    return {}
  }

  private mapRef?: IMap
  private listeners: Array<{
    method: string
    callback: (e: any) => void
    context: any
    handler: (e: any) => void
  }> = []

  constructor(adapter: IMarkerAdapter) {
    super()
    const ns = getVendorNamespace('bmapgl')
    const { onClick, map, position, offset, content, icon, angle } = adapter
    const nativePos = position ? unwrapVendorLngLat(position, 'bmapgl', LngLat) : undefined

    if (content && !icon) {
      const labelOpts: Record<string, any> = {}
      if (nativePos) labelOpts.position = nativePos
      if (offset) labelOpts.offset = offset.getOrg()
      this.self = new ns.Label(content, labelOpts)
    } else {
      const markerOpts: Record<string, any> = {}
      if (offset) markerOpts.offset = offset.getOrg()
      if (typeof angle === 'number') markerOpts.rotation = angle
      if (icon && ns.Icon) {
        if (typeof icon === 'string') {
          const defaultSize = ns.Size ? new ns.Size(32, 32) : undefined
          markerOpts.icon = new ns.Icon(icon, defaultSize)
        } else {
          const size = icon.size?.getOrg() ?? (ns.Size ? new ns.Size(32, 32) : undefined)
          const iconOpts: Record<string, any> = {}
          if (icon.anchor && ns.Size) {
            iconOpts.anchor = new ns.Size(icon.anchor.getX(), icon.anchor.getY())
          }
          markerOpts.icon = new ns.Icon(icon.url, size, iconOpts)
        }
      }
      this.self = new ns.Marker(nativePos, markerOpts)
      if (content && ns.Label && typeof this.self.setLabel === 'function') {
        this.self.setLabel(new ns.Label(content))
      }
    }

    if (map) {
      this.setMap(map)
    }
    if (onClick) {
      this.on('click', onClick, this)
    }
  }

  public setZIndex(index: number): void {
    this.self.setZIndex?.(index)
  }

  public setPosition(lngLat: ILngLat): void {
    this.self.setPosition(unwrapVendorLngLat(lngLat, 'bmapgl', LngLat))
  }

  public getPosition(): ILngLat {
    return util.convertLngLat(this.self.getPosition())
  }

  public setContent(content: string): void {
    if (typeof this.self.setContent === 'function') {
      this.self.setContent(content)
    } else if (typeof this.self.setLabel === 'function') {
      const ns = getVendorNamespace('bmapgl')
      if (ns.Label) this.self.setLabel(new ns.Label(content))
    }
  }

  public setMap(map: IMap | null): void {
    if (map) {
      const nativeMap = unwrapVendorMap(map, 'bmapgl')
      if (this.mapRef && this.mapRef !== map) {
        this.mapRef.getOrg()?.removeOverlay?.(this.self)
      }
      this.mapRef = map
      nativeMap.addOverlay?.(this.self)
    } else if (this.mapRef) {
      this.mapRef.getOrg()?.removeOverlay?.(this.self)
      this.mapRef = undefined
    } else {
      this.self.getMap?.()?.removeOverlay?.(this.self)
    }
  }

  public on(method: string, callback: (e: any) => void, context?: any): void {
    if (method === 'click') {
      const handler = (e: any) => {
        const rawPt = e?.latlng ?? e?.point ?? this.self.getPosition?.()
        const pt = rawPt ? LngLat.fromNative(rawPt) : (this.getPosition() as LngLat)
        const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
        return callback.call(context, createClickPayload(pt, px, e))
      }
      this.self.addEventListener?.('click', handler)
      this.listeners.push({ method, callback, context, handler })
    }
  }

  public off(method: string, callback: (e: any) => void, context?: any): void {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.self.removeEventListener?.(item.method, item.handler)
      }
      return !matched
    })
  }

  public moveAlong(_lngLats: ILngLat[], _speed: number): void {
    throw new Error('not supported by bmapgl Marker')
  }

  public pauseMove(): void {
    throw new Error('not supported by bmapgl Marker')
  }

  public resumeMove(): void {
    throw new Error('not supported by bmapgl Marker')
  }

  public stopMove(): void {
    throw new Error('not supported by bmapgl Marker')
  }
}
