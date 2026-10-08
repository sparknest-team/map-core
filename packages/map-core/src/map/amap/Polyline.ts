import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPolyline } from '../interface/IPolyline'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { PolylineAdapter } from './PolylineAdapter'

export default class Polyline extends Basic implements IPolyline {
  private readonly adapter!: {
    path: ILngLat[];
    strokeColor?: string;
    strokeWeight?: number;
    strokeDashStyle?: string;
    map: IMap;
  }

  constructor(adapter: PolylineAdapter) {
    super()
    if (typeof adapter.strokeColor !== 'undefined' && typeof adapter.strokeOpacity !== 'undefined') {
      // TODO: strokeColor: new (getVendorNamespace('amap').Color)(0, 0, 0, 0.5),
      this.adapter.strokeColor = adapter.strokeColor
    }
    this.adapter = {} as any
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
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
    if (adapter.strokeStyle) {
      this.adapter.strokeDashStyle = adapter.strokeStyle
    }
    if (adapter.strokeWeight) {
      this.adapter.strokeWeight = adapter.strokeWeight
    }
    this.self = new (getVendorNamespace('amap').Polyline)(this.adapter)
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
    this.self.setStrokeColor(color)
  }

  public getStrokeColor(color: string): void {
    this.self.setStrokeColor(color)
  }

  public setStrokeOpacity(opacity: number): void {
    // TODO:
  }

  public getStrokeOpacity(): number {
    // TODO:
    return 1
  }

  public setStrokeWeight(weight: number): void {
    this.self.setStrokeWeight(weight)
  }

  public getStrokeWeight(): number {
    return this.self.getStrokeWeight()
  }

  public setStrokeStyle(style: 'dash' | 'solid'): void {
    this.self.setStrokeStyle(style)
  }

  public getStrokeStyle(): string {
    return this.self.getStrokeStyle()
  }
}
