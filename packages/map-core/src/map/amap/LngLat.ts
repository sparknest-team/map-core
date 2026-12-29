import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'amap' as const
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
      this.self = new (getVendorNamespace('amap').LngLat)(lng, lat)
    }
  }

  public getLng() {
    return this.self.getLng()
  }

  public getLat() {
    return this.self.getLat()
  }

  public equals(lngLat: ILngLat) {
    return this.self.equals(lngLat.getOrg())
  }

  public offset(w: number, s: number) {
    return this.self.offset(w, s)
  }
}
