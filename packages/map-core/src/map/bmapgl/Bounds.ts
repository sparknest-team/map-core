import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import { getVendorNamespace } from '../vendor-ns'

function readPoint(point: any): LngLat {
  const lng = typeof point.getLng === 'function' ? point.getLng() : point.lng
  const lat = typeof point.getLat === 'function' ? point.getLat() : point.lat
  return new LngLat(lng, lat)
}

export default class Bounds extends Basic implements IBounds {
  constructor(sw: LngLat, ne: LngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('bmapgl').Bounds)(sw.getOrg(), ne.getOrg())
    }
  }

  public contains(lngLat: any) {
    return this.self.containsPoint(lngLat.getOrg ? lngLat.getOrg() : lngLat)
  }

  public equals(bounds: Bounds) {
    return this.self.equals(bounds.getOrg())
  }

  public extend(lngLat: LngLat) {
    this.self.extend(lngLat.getOrg())
    return this
  }

  public getCenter() {
    return readPoint(this.self.getCenter())
  }

  public getSouthWest() {
    return readPoint(this.self.getSouthWest())
  }

  public getNorthEast() {
    return readPoint(this.self.getNorthEast())
  }
}
