import { getVendorNamespace } from '../vendor-ns'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'

export default class Bounds extends Basic implements IBounds {
  constructor(sw: LngLat, ne: LngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('amap').Bounds)(sw.getOrg(), ne.getOrg())
    }
  }

  public contains(lngLat: LngLat) {
    if (lngLat instanceof LngLat) {
      lngLat = lngLat.getOrg()
    }
    const ring = [
      [this.self.getNorthEast().lng, this.self.getNorthEast().lat],
      [this.self.getSouthEast().lng, this.self.getSouthEast().lat],
      [this.self.getSouthWest().lng, this.self.getSouthWest().lat],
      [this.self.getNorthWest().lng, this.self.getNorthWest().lat],
    ]
    return getVendorNamespace('amap').GeometryUtil.isPointInRing(lngLat, ring)
  }

  public equals(bounds: Bounds) {
    return this.self.equals(bounds.getOrg())
  }

  public extend(lngLat: LngLat) {
    throw new Error('not work')
    return this
  }

  public getCenter() {
    const lngLatLocal = this.self.getCenter()
    return new LngLat(lngLatLocal.getLng(), lngLatLocal.getLat())
  }

  public getSouthWest() {
    const lngLatLocal = this.self.getSouthWest()
    return new LngLat(lngLatLocal.getLng(), lngLatLocal.getLat())
  }

  public getNorthEast() {
    const lngLatLocal = this.self.getNorthEast()
    return new LngLat(lngLatLocal.getLng(), lngLatLocal.getLat())
  }
}
