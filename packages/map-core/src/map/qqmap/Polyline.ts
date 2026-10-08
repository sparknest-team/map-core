import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPolyline } from '../interface/IPolyline'
import type { PolylineAdapter } from './PolylineAdapter'
import Map from './Map'
import LngLat from './LngLat'

export default class Polyline extends Basic implements IPolyline {
  private readonly adapter!: {
    path: LngLat[];
    strokeColor?: string;
    strokeWeight?: number;
    strokeDashStyle?: string;
    map: Map;
  }
  private map!: Map

  constructor(adapter: PolylineAdapter) {
    super()
    if (typeof adapter.strokeColor !== 'undefined' && typeof adapter.strokeOpacity !== 'undefined') {
      // TODO: strokeColor: new (getVendorNamespace('qqmap').Color)(0, 0, 0, 0.5),
      this.adapter.strokeColor = adapter.strokeColor
    }
    this.adapter = {} as any
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
      this.map = adapter.map
    }
    if (adapter.path) {
      const lngLatsTemp = [] as LngLat[]
      adapter.path.forEach((lngLat: LngLat) => {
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
    this.self = new (getVendorNamespace('qqmap').Polyline)(this.adapter)
    if (this.map) {
      this.map.setMapCache(this)
    }
  }

  public getMap(): Map {
    return this.adapter.map
  }

  public setMap(map: Map | null): void {
    if (map) {
      this.map = map as Map
      this.self.setMap(map.getOrg())
      this.map.setMapCache(this)
    } else {
      this.self.setMap(null)
      this.map.removeMapCache(this)
    }
  }

  public setPath(lngLats: LngLat[]): void {
    const lngLatsTemp = [] as any[]
    lngLats.forEach((lngLat: LngLat) => {
      lngLatsTemp.push(lngLat.getOrg())
    })
    this.self.setPath(lngLatsTemp)
  }

  public getPath(): LngLat[] {
    const lngLatsTemp = [] as LngLat[]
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
    throw Error('待实现')
  }

  public getStrokeOpacity(): number {
    // TODO:
    throw Error('待实现')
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
