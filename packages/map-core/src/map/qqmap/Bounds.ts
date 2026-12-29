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
  public readonly vendor = 'qqmap' as const

  constructor(sw: ILngLat, ne: ILngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    }
    this.self = new (getVendorNamespace('qqmap').LatLngBounds)(
      unwrapVendorLngLat(sw, 'qqmap', LngLat),
      unwrapVendorLngLat(ne, 'qqmap', LngLat),
    )
  }

  public contains(lngLat: ILngLat): boolean {
    return Boolean(this.self.contains(unwrapVendorLngLat(lngLat, 'qqmap', LngLat)))
  }

  public equals(bounds: IBounds): boolean {
    if (!bounds) return false
    if (typeof this.self.equals === 'function' && bounds.vendor === 'qqmap') {
      return Boolean(this.self.equals(bounds.getOrg()))
    }
    return this.getSouthWest().equals(bounds.getSouthWest()) && this.getNorthEast().equals(bounds.getNorthEast())
  }

  public extend(lngLat: ILngLat): IBounds {
    this.self.extend(unwrapVendorLngLat(lngLat, 'qqmap', LngLat))
    return this
  }

  public getCenter(): ILngLat {
    return readPoint(this.self.getCenter())
  }

  public getSouthWest(): ILngLat {
    return readPoint(this.self.getSouthWest())
  }

  public getNorthEast(): ILngLat {
    return readPoint(this.self.getNorthEast())
  }

  public toString(): string {
    return this.self?.toString?.() ?? `${this.getSouthWest().getLng()},${this.getSouthWest().getLat()}`
  }
}
