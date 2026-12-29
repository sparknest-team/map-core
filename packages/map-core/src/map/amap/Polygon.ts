import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat } from '../base/interop'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { PolygonAdapter } from './PolygonAdapter'
import util from './util'
import type { IPolygon } from '../interface/IPolygon'

export default class Polygon extends Basic implements IPolygon {
  public readonly vendor = 'amap' as const
  private readonly adapter: {
    path?: any[]
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
    strokeDashStyle?: string
    fillColor?: string
    fillOpacity?: number
    map?: any
  }

  constructor(adapter: PolygonAdapter) {
    super()
    this.adapter = {}
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
    }
    if (adapter.path) {
      this.adapter.path = adapter.path.map((lngLat) => lngLat.getOrg())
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
    if (adapter.fillColor !== undefined) {
      this.adapter.fillColor = adapter.fillColor
    }
    if (adapter.fillOpacity !== undefined) {
      this.adapter.fillOpacity = adapter.fillOpacity
    }
    this.self = new (getVendorNamespace('amap').Polygon)(this.adapter)
  }

  public setMap(map: IMap | null): void {
    this.self.setMap(map ? map.getOrg() : null)
  }

  public setPath(lngLats: ILngLat[]): void {
    this.self.setPath(lngLats.map((lngLat) => unwrapVendorLngLat(lngLat, 'amap', LngLat)))
  }

  public getPath(): ILngLat[] {
    return this.self.getPath().map((pt: any) => LngLat.fromNative(pt))
  }

  public setVisible(visible: boolean) {
    if (visible) {
      this.self.show()
    } else {
      this.self.hide()
    }
  }

  public getBounds(): IBounds {
    return util.convertBounds(this.self.getBounds())
  }
}
