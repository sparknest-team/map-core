import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { IMap } from '../interface/IMap'
import type { PolygonAdapter } from './PolygonAdapter'
import util from './util'
import type { IPolygon } from '../interface/IPolygon'

export default class Polygon extends Basic implements IPolygon {
  private readonly adapter: {
    paths?: any[]
    path?: any[]
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
    map?: any
  }

  constructor(adapter: PolygonAdapter) {
    super()
    this.adapter = {}
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
    }
    if (adapter.path) {
      const path = adapter.path.map((lngLat: LngLat) => lngLat.getOrg())
      this.adapter.paths = path
      this.adapter.path = path
    }
    if (adapter.strokeColor !== undefined) {
      this.adapter.strokeColor = adapter.strokeColor
    }
    if (adapter.strokeOpacity !== undefined) {
      this.adapter.strokeOpacity = adapter.strokeOpacity
    }
    if (adapter.strokeWeight !== undefined) {
      this.adapter.strokeWeight = adapter.strokeWeight
    }
    this.self = new (getVendorNamespace('google').Polygon)(this.adapter)
  }

  public setMap(map: IMap | null): void {
    this.self.setMap(map ? map.getOrg() : null)
  }

  public setPath(lngLats: LngLat[]): void {
    this.self.setPaths(lngLats.map((lngLat: LngLat) => lngLat.getOrg()))
  }

  public getPath(): LngLat[] {
    const lngLatsTemp: LngLat[] = []
    this.self.getPath().forEach((lngLat: any) => {
      const lng = typeof lngLat.getLng === 'function' ? lngLat.getLng() : lngLat.lng()
      const lat = typeof lngLat.getLat === 'function' ? lngLat.getLat() : lngLat.lat()
      lngLatsTemp.push(new LngLat(lng, lat))
    })
    return lngLatsTemp
  }

  public setVisible(visible: boolean) {
    this.self.setVisible(visible)
  }

  public getBounds(): IBounds {
    return util.convertBounds(this.self.getBounds())
  }
}
