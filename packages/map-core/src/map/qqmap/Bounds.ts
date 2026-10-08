import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'

export default class Bounds extends Basic implements IBounds {
  constructor(sw: LngLat, ne: LngLat) {
    super()
    if (typeof sw === 'undefined' || typeof ne === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('qqmap').LatLngBounds)(sw.getOrg(), ne.getOrg())
    }
  }

  public contains(lngLat: LngLat) {
    return this.self.contains(lngLat.getOrg())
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
