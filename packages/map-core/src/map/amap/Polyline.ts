import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPolyline } from '../interface/IPolyline'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { PolylineAdapter } from './PolylineAdapter'

export default class Polyline extends Basic implements IPolyline {
  private readonly adapter: {
    path?: any[]
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
    strokeDashStyle?: string
    map?: any
  }
  private mapRef?: IMap

  constructor(adapter: PolylineAdapter) {
    super()
    this.adapter = {}
    if (adapter.map) {
      this.mapRef = adapter.map
      this.adapter.map = adapter.map.getOrg()
    }
    if (adapter.path) {
      this.adapter.path = adapter.path.map((lngLat: ILngLat) => lngLat.getOrg())
    }
    if (adapter.strokeColor !== undefined) {
      this.adapter.strokeColor = adapter.strokeColor
    }
    if (adapter.strokeOpacity !== undefined) {
      this.adapter.strokeOpacity = adapter.strokeOpacity
    }
    if (adapter.strokeStyle) {
      this.adapter.strokeDashStyle = adapter.strokeStyle
    }
    if (adapter.strokeWeight !== undefined) {
      this.adapter.strokeWeight = adapter.strokeWeight
    }
    this.self = new (getVendorNamespace('amap').Polyline)(this.adapter)
  }

  public getMap(): IMap {
    return this.mapRef as IMap
  }

  public setMap(map: IMap | null): void {
    this.mapRef = map ?? undefined
    this.self.setMap(map ? map.getOrg() : null)
  }

  public setPath(lngLats: ILngLat[]): void {
    this.self.setPath(lngLats.map((lngLat: ILngLat) => lngLat.getOrg()))
  }

  public getPath(): ILngLat[] {
    return this.self.getPath().map((pt: any) => LngLat.fromNative(pt))
  }

  public setStrokeColor(color: string): void {
    this.adapter.strokeColor = color
    if (this.self.setOptions) {
      this.self.setOptions({ strokeColor: color })
    } else {
      this.self.setStrokeColor?.(color)
    }
  }

  public getStrokeColor(): any {
    return this.self.getOptions?.()?.strokeColor ?? this.adapter.strokeColor
  }

  public setStrokeOpacity(opacity: number): void {
    this.adapter.strokeOpacity = opacity
    this.self.setOptions?.({ strokeOpacity: opacity })
  }

  public getStrokeOpacity(): number {
    return this.self.getOptions?.()?.strokeOpacity ?? this.adapter.strokeOpacity ?? 1
  }

  public setStrokeWeight(weight: number): void {
    this.adapter.strokeWeight = weight
    if (this.self.setOptions) {
      this.self.setOptions({ strokeWeight: weight })
    } else {
      this.self.setStrokeWeight?.(weight)
    }
  }

  public getStrokeWeight(): number {
    return this.self.getOptions?.()?.strokeWeight ?? this.self.getStrokeWeight?.() ?? this.adapter.strokeWeight ?? 1
  }

  public setStrokeStyle(style: 'dash' | 'solid'): void {
    this.adapter.strokeDashStyle = style
    if (this.self.setOptions) {
      this.self.setOptions({ strokeStyle: style })
    } else {
      this.self.setStrokeStyle?.(style)
    }
  }

  public getStrokeStyle(): string {
    return this.self.getOptions?.()?.strokeStyle ?? this.self.getStrokeStyle?.() ?? this.adapter.strokeDashStyle ?? 'solid'
  }
}
