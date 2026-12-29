import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'qqmap' as const
  static get defaultAdapter() {
    return {}
  }

  constructor(lng: number, lat: number) {
    super()
    if (typeof lng === 'undefined' || typeof lat === 'undefined') {
      throw Error('params is invalid')
    } else {
      // 兼容 LngLat 接口，qq map 为 LatLng
      this.self = new (getVendorNamespace('qqmap').LatLng)(lat, lng)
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
    // TODO:
    throw Error('待实现')
    return this.self.getLat()
  }
}
