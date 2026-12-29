import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPolyline } from '../interface/IPolyline'
import type { PolylineAdapter } from './PolylineAdapter'
import Map from './Map'
import LngLat from './LngLat'

export default class Polyline extends Basic implements IPolyline {
  private readonly adapter: {
    path?: any[]
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
    strokeDashStyle?: string
    map?: any
  }
  private map?: Map

  constructor(adapter: PolylineAdapter) {
    super()
    this.adapter = {}
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
      this.map = adapter.map
    }
    if (adapter.path) {
      this.adapter.path = adapter.path.map((lngLat: LngLat) => lngLat.getOrg())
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
    this.self = new (getVendorNamespace('qqmap').Polyline)(this.adapter)
    if (this.map) {
      this.map.setMapCache(this)
    }
  }

  public getMap(): Map {
    return this.map as Map
  }

  public setMap(map: Map | null): void {
    if (map) {
      this.map = map
      this.self.setMap(map.getOrg())
      this.map.setMapCache(this)
    } else {
      this.self.setMap(null)
      this.map?.removeMapCache(this)
    }
  }

  public setPath(lngLats: LngLat[]): void {
    this.self.setPath(lngLats.map((lngLat: LngLat) => lngLat.getOrg()))
  }

  public getPath(): LngLat[] {
    const lngLatsTemp: LngLat[] = []
    this.self.getPath().forEach((pt: any) => {
      lngLatsTemp.push(LngLat.fromNative(pt))
    })
    return lngLatsTemp
  }

  public setStrokeColor(color: string): void {
    this.adapter.strokeColor = color
    this.self.setStrokeColor(color)
  }

  public getStrokeColor(): any {
    return this.self.getStrokeColor?.() ?? this.adapter.strokeColor
  }

  public setStrokeOpacity(opacity: number): void {
    this.adapter.strokeOpacity = opacity
    this.self.setOptions?.({ strokeOpacity: opacity })
  }

  public getStrokeOpacity(): number {
    return this.adapter.strokeOpacity ?? 1
  }

  public setStrokeWeight(weight: number): void {
    this.adapter.strokeWeight = weight
    this.self.setStrokeWeight(weight)
  }

  public getStrokeWeight(): number {
    return this.self.getStrokeWeight()
  }

  public setStrokeStyle(style: 'dash' | 'solid'): void {
    this.adapter.strokeDashStyle = style
    this.self.setStrokeStyle(style)
  }

  public getStrokeStyle(): string {
    return this.self.getStrokeStyle()
  }
}
