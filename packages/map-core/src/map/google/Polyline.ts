import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPolyline } from '../interface/IPolyline'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { PolylineAdapter } from './PolylineAdapter'
import Map from './Map'

export default class Polyline extends Basic implements IPolyline {
  private readonly adapter!: PolylineAdapter
  private map!: Map

  constructor(adapter: PolylineAdapter) {
    super()
    if (typeof adapter.strokeOpacity !== 'undefined') {
      this.adapter.strokeOpacity = adapter.strokeOpacity
    }
    this.adapter = {} as any
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
      this.map = adapter.map
    }
    if (adapter.path) {
      const lngLatsTemp = [] as any[]
      adapter.path.forEach((lngLat: ILngLat) => {
        lngLatsTemp.push(lngLat.getOrg())
      })
      this.adapter.path = lngLatsTemp
    }
    if (adapter.strokeColor) {
      this.adapter.strokeColor = adapter.strokeColor
    }
    // if (adapter.strokeStyle) {
    //   this.adapter.strokeDashStyle = adapter.strokeStyle
    // }
    if (adapter.strokeWeight) {
      this.adapter.strokeWeight = adapter.strokeWeight
    }
    this.self = new (getVendorNamespace('google').Polyline)(this.adapter)
    if (this.map) {
      this.map.setMapCache(this)
    }
  }

  public getMap(): IMap {
    return this.adapter.map
  }

  public setMap(map: null): void {
    this.self.setMap(map)
  }

  public setPath(lngLats: ILngLat[]): void {
    const lngLatsTemp = [] as any[]
    lngLats.forEach((lngLat: ILngLat) => {
      lngLatsTemp.push(lngLat.getOrg())
    })
    this.self.setPath(lngLatsTemp)
  }

  public getPath(): ILngLat[] {
    const lngLatsTemp = [] as ILngLat[]
    this.self.getPath().forEach((lngLat: any) => {
      lngLatsTemp.push(new LngLat(lngLat.getLng(), lngLat.getLat()))
    })
    return lngLatsTemp
  }

  public setStrokeColor(color: string): void {
    this.self.setOptions({ strokeColor: color })
  }

  public getStrokeColor(): void {
    return this.self.getOptions().strokeColor
  }

  public setStrokeOpacity(opacity: number): void {
    this.self.setOptions({ strokeOpacity: opacity })
  }

  public getStrokeOpacity(): number {
    return this.self.getOptions().strokeOpacity
  }

  public setStrokeWeight(weight: number): void {
    this.self.setOptions({ strokeWeight: weight })
  }

  public getStrokeWeight(): number {
    return this.self.getOptions().strokeWeight
  }

  public setStrokeStyle(style: 'dash' | 'solid'): void {
    this.self.setStrokeStyle(style)
  }

  public getStrokeStyle(): string {
    return this.self.getStrokeStyle()
  }
}
