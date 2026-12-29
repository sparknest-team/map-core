import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat } from '../base/interop'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { ILngLat } from '../interface/ILngLat'

export default class Bounds extends Basic implements IBounds {
  public readonly vendor = 'amap' as const
  private sw: LngLat
  private ne: LngLat

  constructor(sw: ILngLat, ne: ILngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    }
    this.sw = sw instanceof LngLat ? sw : new LngLat(sw.getLng(), sw.getLat())
    this.ne = ne instanceof LngLat ? ne : new LngLat(ne.getLng(), ne.getLat())
    this.self = new (getVendorNamespace('amap').Bounds)(
      unwrapVendorLngLat(this.sw, 'amap', LngLat),
      unwrapVendorLngLat(this.ne, 'amap', LngLat),
    )
  }

  public contains(lngLat: ILngLat): boolean {
    if (typeof this.self.contains === 'function') {
      return Boolean(this.self.contains(unwrapVendorLngLat(lngLat, 'amap', LngLat)))
    }
    const lng = lngLat.getLng()
    const lat = lngLat.getLat()
    return (
      lng >= this.sw.getLng() &&
      lng <= this.ne.getLng() &&
      lat >= this.sw.getLat() &&
      lat <= this.ne.getLat()
    )
  }

  public equals(bounds: IBounds): boolean {
    if (!bounds) return false
    return this.getSouthWest().equals(bounds.getSouthWest()) && this.getNorthEast().equals(bounds.getNorthEast())
  }

  public extend(lngLat: ILngLat): IBounds {
    const minLng = Math.min(this.sw.getLng(), lngLat.getLng())
    const minLat = Math.min(this.sw.getLat(), lngLat.getLat())
    const maxLng = Math.max(this.ne.getLng(), lngLat.getLng())
    const maxLat = Math.max(this.ne.getLat(), lngLat.getLat())
    this.sw = new LngLat(minLng, minLat)
    this.ne = new LngLat(maxLng, maxLat)
    this.self = new (getVendorNamespace('amap').Bounds)(this.sw.getOrg(), this.ne.getOrg())
    return this
  }

  public getCenter(): ILngLat {
    if (typeof this.self.getCenter === 'function') {
      const c = this.self.getCenter()
      if (c) return LngLat.fromNative(c)
    }
    return new LngLat(
      (this.sw.getLng() + this.ne.getLng()) / 2,
      (this.sw.getLat() + this.ne.getLat()) / 2,
    )
  }

  public getSouthWest(): ILngLat {
    if (typeof this.self.getSouthWest === 'function') {
      const s = this.self.getSouthWest()
      if (s) return LngLat.fromNative(s)
    }
    return this.sw
  }

  public getNorthEast(): ILngLat {
    if (typeof this.self.getNorthEast === 'function') {
      const n = this.self.getNorthEast()
      if (n) return LngLat.fromNative(n)
    }
    return this.ne
  }

  public toString(): string {
    return this.self?.toString?.() ?? `${this.sw.getLng()},${this.sw.getLat()};${this.ne.getLng()},${this.ne.getLat()}`
  }
}
