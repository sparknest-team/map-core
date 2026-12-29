import LngLat from './LngLat'
import Basic from '../base/Basic'
import { unwrapVendorLngLat } from '../base/interop'
import type { IBounds } from '../interface/IBounds'
import type { ILngLat } from '../interface/ILngLat'
import { getVendorNamespace } from '../vendor-ns'

function readPoint(point: any): LngLat {
  if (typeof point.getLng === 'function' && typeof point.getLat === 'function') {
    return new LngLat(point.getLng(), point.getLat())
  }
  return LngLat.fromNative(point)
}

export default class Bounds extends Basic implements IBounds {
  public readonly vendor = 'bmapgl' as const

  constructor(sw: ILngLat, ne: ILngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    }
    this.self = new (getVendorNamespace('bmapgl').Bounds)(
      unwrapVendorLngLat(sw, 'bmapgl', LngLat),
      unwrapVendorLngLat(ne, 'bmapgl', LngLat),
    )
  }

  public contains(lngLat: ILngLat): boolean {
    return Boolean(this.self.containsPoint(unwrapVendorLngLat(lngLat, 'bmapgl', LngLat)))
  }

  public equals(bounds: IBounds): boolean {
    if (!bounds) return false
    return this.getSouthWest().equals(bounds.getSouthWest()) && this.getNorthEast().equals(bounds.getNorthEast())
  }

  public extend(lngLat: ILngLat): IBounds {
    this.self.extend(unwrapVendorLngLat(lngLat, 'bmapgl', LngLat))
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
    const sw = this.getSouthWest()
    const ne = this.getNorthEast()
    return `${sw.getLng()},${sw.getLat()};${ne.getLng()},${ne.getLat()}`
  }
}
