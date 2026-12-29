import { getVendorNamespace } from '../vendor-ns'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'

function readLngLat(point: any): LngLat {
  const lng = typeof point.getLng === 'function' ? point.getLng() : point.lng()
  const lat = typeof point.getLat === 'function' ? point.getLat() : point.lat()
  return new LngLat(lng, lat)
}

export default class Bounds extends Basic implements IBounds {
  constructor(sw: LngLat, ne: LngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('google').LatLngBounds)(sw.getOrg(), ne.getOrg())
    }
  }

  public contains(lngLat: LngLat) {
    return this.self.contains(lngLat.getOrg())
  }

  public equals(bounds: Bounds) {
    return this.self.equals(bounds.getOrg())
  }

  public extend(point: LngLat) {
    this.self.extend(point.getOrg())
    return this
  }

  public getCenter() {
    return readLngLat(this.self.getCenter())
  }

  public getSouthWest() {
    return readLngLat(this.self.getSouthWest())
  }

  public getNorthEast() {
    return readLngLat(this.self.getNorthEast())
  }
}
