import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'google' as const
  /**
   *
   * ../..param {number} lng
   * ../..param {number} lat
   */
  constructor(lng: number, lat: number) {
    super()
    if (typeof lng === 'undefined' || typeof lat === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('google').LatLng)(lat, lng)
    }
  }

  public getLng() {
    return this.self.lng()
  }

  public getLat() {
    return this.self.lat()
  }

  public equals(lngLat: ILngLat) {
    return this.self.equals(lngLat.getOrg())
  }

  public offset(w: number, s: number) {
    throw new Error('implements it')
    return this.self.offset(w, s)
  }
}
