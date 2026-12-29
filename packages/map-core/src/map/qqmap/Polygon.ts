import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IPolygon } from '../interface/IPolygon'
import type { IPolygonAdapter } from '../interface/IPolygonAdapter'
import Bounds from './Bounds'
import LngLat from './LngLat'
import type Map from './Map'

export default class Polygon extends Basic implements IPolygon {
  public readonly vendor = 'qqmap' as const
  private readonly adapter: Record<string, any> = {}
  private map?: Map

  constructor(adapter: IPolygonAdapter) {
    super()
    if (adapter.map) {
      this.adapter.map = unwrapVendorMap(adapter.map, 'qqmap')
      this.map = adapter.map as Map
    }
    if (adapter.path) {
      this.adapter.path = adapter.path.map((pt: ILngLat) => unwrapVendorLngLat(pt, 'qqmap', LngLat))
    }
    if (adapter.strokeColor !== undefined) {
      this.adapter.strokeColor = adapter.strokeColor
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
    this.self = new (getVendorNamespace('qqmap').Polygon)(this.adapter)
  }

  public setMap(map: IMap | null): void {
    if (map) {
      this.map = map as Map
      this.self.setMap(unwrapVendorMap(map, 'qqmap'))
    } else {
      this.self.setMap(null)
      this.map = undefined
    }
  }

  public setPath(lngLats: ILngLat[]): void {
    this.self.setPath(lngLats.map((pt) => unwrapVendorLngLat(pt, 'qqmap', LngLat)))
  }

  public getPath(): ILngLat[] {
    const res: ILngLat[] = []
    this.self.getPath().forEach((pt: any) => {
      res.push(LngLat.fromNative(pt))
    })
    return res
  }

  public setVisible(visible: boolean): void {
    if (typeof this.self.setVisible === 'function') {
      this.self.setVisible(visible)
    } else if (visible && this.map) {
      this.self.setMap(this.map.getOrg())
    } else if (!visible) {
      this.self.setMap(null)
    }
  }

  public getBounds(): IBounds {
    if (typeof this.self.getBounds === 'function') {
      const b = this.self.getBounds()
      const sw = b.getSouthWest()
      const ne = b.getNorthEast()
      return new Bounds(
        new LngLat(typeof sw.getLng === 'function' ? sw.getLng() : sw.lng, typeof sw.getLat === 'function' ? sw.getLat() : sw.lat),
        new LngLat(typeof ne.getLng === 'function' ? ne.getLng() : ne.lng, typeof ne.getLat === 'function' ? ne.getLat() : ne.lat),
      )
    }
    const path = this.getPath()
    if (!path.length) throw new Error('[map-core] polygon has an empty path')
    const bounds = new Bounds(path[0], path[0])
    for (const pt of path) bounds.extend(pt)
    return bounds
  }
}
