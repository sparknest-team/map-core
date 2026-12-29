import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IPolyline } from '../interface/IPolyline'
import type { IPolylineAdapter } from '../interface/IPolylineAdapter'
import LngLat from './LngLat'

export default class Polyline extends Basic implements IPolyline {
  public readonly vendor = 'bmapgl' as const
  private readonly opts: Record<string, any> = {}
  private mapRef?: IMap

  constructor(adapter: IPolylineAdapter) {
    super()
    const path = (adapter.path ?? []).map((pt) => unwrapVendorLngLat(pt, 'bmapgl', LngLat))
    if (adapter.strokeColor !== undefined) this.opts.strokeColor = adapter.strokeColor
    if (adapter.strokeWeight !== undefined) this.opts.strokeWeight = adapter.strokeWeight
    if (adapter.strokeOpacity !== undefined) this.opts.strokeOpacity = adapter.strokeOpacity
    if (adapter.strokeStyle) {
      this.opts.strokeStyle = adapter.strokeStyle === 'dash' ? 'dashed' : adapter.strokeStyle
    }
    this.self = new (getVendorNamespace('bmapgl').Polyline)(path, this.opts)
    if (adapter.map) {
      this.setMap(adapter.map)
    }
  }

  public getMap(): IMap {
    return this.mapRef as IMap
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
    }
  }

  public setPath(lngLats: ILngLat[]): void {
    this.self.setPath(lngLats.map((pt) => unwrapVendorLngLat(pt, 'bmapgl', LngLat)))
  }

  public getPath(): ILngLat[] {
    return (this.self.getPath?.() ?? []).map((pt: any) => LngLat.fromNative(pt))
  }

  public setStrokeColor(color: string): void {
    this.opts.strokeColor = color
    this.self.setStrokeColor?.(color)
  }

  public getStrokeColor(): string {
    return this.self.getStrokeColor?.() ?? this.opts.strokeColor ?? ''
  }

  public setStrokeOpacity(opacity: number): void {
    this.opts.strokeOpacity = opacity
    this.self.setStrokeOpacity?.(opacity)
  }

  public getStrokeOpacity(): number {
    return this.self.getStrokeOpacity?.() ?? this.opts.strokeOpacity ?? 1
  }

  public setStrokeWeight(weight: number): void {
    this.opts.strokeWeight = weight
    this.self.setStrokeWeight?.(weight)
  }

  public getStrokeWeight(): number {
    return this.self.getStrokeWeight?.() ?? this.opts.strokeWeight ?? 1
  }

  public setStrokeStyle(style: string): void {
    const normalized = style === 'dash' ? 'dashed' : style
    this.opts.strokeStyle = normalized
    this.self.setStrokeStyle?.(normalized)
  }

  public getStrokeStyle(): string {
    const raw = this.self.getStrokeStyle?.() ?? this.opts.strokeStyle ?? 'solid'
    return raw === 'dashed' ? 'dash' : raw
  }
}
