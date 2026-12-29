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

export default class Polygon extends Basic implements IPolygon {
  public readonly vendor = 'bmapgl' as const
  private readonly opts: Record<string, any> = {}
  private mapRef?: IMap

  constructor(adapter: IPolygonAdapter) {
    super()
    const path = (adapter.path ?? []).map((pt) => unwrapVendorLngLat(pt, 'bmapgl', LngLat))
    if (adapter.strokeColor !== undefined) this.opts.strokeColor = adapter.strokeColor
    if (adapter.strokeWeight !== undefined) this.opts.strokeWeight = adapter.strokeWeight
    if (adapter.strokeOpacity !== undefined) this.opts.strokeOpacity = adapter.strokeOpacity
    if (adapter.fillColor !== undefined) this.opts.fillColor = adapter.fillColor
    if (adapter.fillOpacity !== undefined) this.opts.fillOpacity = adapter.fillOpacity
    if (adapter.strokeStyle) {
      this.opts.strokeStyle = adapter.strokeStyle === 'dash' ? 'dashed' : adapter.strokeStyle
    }
    this.self = new (getVendorNamespace('bmapgl').Polygon)(path, this.opts)
    if (adapter.map) {
      this.setMap(adapter.map)
    }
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

  public setVisible(visible: boolean): void {
    if (visible) {
      if (this.self.show) {
        this.self.show()
      } else if (this.mapRef) {
        this.setMap(this.mapRef)
      }
    } else if (this.self.hide) {
      this.self.hide()
    } else {
      this.self.getMap?.()?.removeOverlay?.(this.self)
    }
  }

  public getBounds(): IBounds {
    if (typeof this.self.getBounds === 'function') {
      const b = this.self.getBounds()
      return new Bounds(LngLat.fromNative(b.getSouthWest()), LngLat.fromNative(b.getNorthEast()))
    }
    const path = this.getPath()
    if (!path.length) throw new Error('[map-core] polygon has an empty path')
    const bounds = new Bounds(path[0], path[0])
    for (const pt of path) bounds.extend(pt)
    return bounds
  }
}
