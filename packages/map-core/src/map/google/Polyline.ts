import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPolyline } from '../interface/IPolyline'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { PolylineAdapter } from './PolylineAdapter'
import Map from './Map'

export default class Polyline extends Basic implements IPolyline {
  private readonly adapter: Record<string, any>
  private map?: Map

  constructor(adapter: PolylineAdapter) {
    super()
    this.adapter = {}
    if (adapter.strokeOpacity !== undefined) {
      this.adapter.strokeOpacity = adapter.strokeOpacity
    }
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
      this.map = adapter.map
    }
    if (adapter.path) {
      this.adapter.path = adapter.path.map((lngLat: ILngLat) => lngLat.getOrg())
    }
    if (adapter.strokeColor !== undefined) {
      this.adapter.strokeColor = adapter.strokeColor
    }
    if (adapter.strokeWeight !== undefined) {
      this.adapter.strokeWeight = adapter.strokeWeight
    }
    this.self = new (getVendorNamespace('google').Polyline)(this.adapter)
    if (this.map) {
      this.map.setMapCache(this)
    }
  }

  public getMap(): IMap {
    return this.map as unknown as IMap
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

  public setPath(lngLats: ILngLat[]): void {
    this.self.setPath(lngLats.map((lngLat: ILngLat) => lngLat.getOrg()))
  }

  public getPath(): ILngLat[] {
    const lngLatsTemp: ILngLat[] = []
    this.self.getPath().forEach((lngLat: any) => {
      const lng = typeof lngLat.getLng === 'function' ? lngLat.getLng() : lngLat.lng()
      const lat = typeof lngLat.getLat === 'function' ? lngLat.getLat() : lngLat.lat()
      lngLatsTemp.push(new LngLat(lng, lat))
    })
    return lngLatsTemp
  }

  public setStrokeColor(color: string): void {
    this.adapter.strokeColor = color
    this.self.setOptions({ strokeColor: color })
  }

  public getStrokeColor(): any {
    return this.self.getOptions?.()?.strokeColor ?? this.adapter.strokeColor
  }

  public setStrokeOpacity(opacity: number): void {
    this.adapter.strokeOpacity = opacity
    this.self.setOptions({ strokeOpacity: opacity })
  }

  public getStrokeOpacity(): number {
    return this.self.getOptions?.()?.strokeOpacity ?? this.adapter.strokeOpacity ?? 1
  }

  public setStrokeWeight(weight: number): void {
    this.adapter.strokeWeight = weight
    this.self.setOptions({ strokeWeight: weight })
  }

  public getStrokeWeight(): number {
    return this.self.getOptions?.()?.strokeWeight ?? this.adapter.strokeWeight ?? 1
  }

  public setStrokeStyle(style: 'dash' | 'solid'): void {
    this.self.setStrokeStyle?.(style)
  }

  public getStrokeStyle(): string {
    return this.self.getStrokeStyle?.() ?? 'solid'
  }
}
