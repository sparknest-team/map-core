import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat } from '../base/interop'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { ILngLat } from '../interface/ILngLat'

function readPoint(pt: any): LngLat {
  if (pt instanceof LngLat) return pt
  return LngLat.fromNative(pt)
}

export default class Bounds extends Basic implements IBounds {
  public readonly vendor = 'qqmapgl' as const

  constructor(sw: ILngLat, ne: ILngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw new Error('params is invalid')
    }
    const BoundsCtor = getVendorNamespace('qqmapgl').LatLngBounds
    this.self = new BoundsCtor(
      unwrapVendorLngLat(sw, 'qqmapgl', LngLat),
      unwrapVendorLngLat(ne, 'qqmapgl', LngLat),
    )
  }

  public contains(lngLat: ILngLat): boolean {
    const native = unwrapVendorLngLat(lngLat, 'qqmapgl', LngLat)
    if (this.self.contains(native)) return true
    // TMap.LatLngBounds.extend 内部经度 wrap 运算会产生 ~1e-14 的浮点尾差，导致刚 extend 的边界角点被判出界
    const EPS = 1e-11
    const pt = readPoint(native)
    const sw = this.getSouthWest()
    const ne = this.getNorthEast()
    return (
      pt.getLng() >= sw.getLng() - EPS &&
      pt.getLng() <= ne.getLng() + EPS &&
      pt.getLat() >= sw.getLat() - EPS &&
      pt.getLat() <= ne.getLat() + EPS
    )
  }

  public equals(bounds: IBounds): boolean {
    if (!bounds) return false
    return (
      this.getSouthWest().equals(bounds.getSouthWest()) &&
      this.getNorthEast().equals(bounds.getNorthEast())
    )
  }

  public extend(lngLat: ILngLat): IBounds {
    this.self.extend(unwrapVendorLngLat(lngLat, 'qqmapgl', LngLat))
    return this
  }

  public getCenter(): ILngLat {
    if (typeof this.self.getCenter === 'function') {
      return readPoint(this.self.getCenter())
    }
    const sw = this.getSouthWest()
    const ne = this.getNorthEast()
    return new LngLat((sw.getLng() + ne.getLng()) / 2, (sw.getLat() + ne.getLat()) / 2)
  }

  public getSouthWest(): ILngLat {
    return readPoint(this.self.getSouthWest())
  }

  public getNorthEast(): ILngLat {
    return readPoint(this.self.getNorthEast())
  }

  public toString(): string {
    return (
      this.self?.toString?.() ??
      `${this.getSouthWest().getLng()},${this.getSouthWest().getLat()};${this.getNorthEast().getLng()},${this.getNorthEast().getLat()}`
    )
  }
}
