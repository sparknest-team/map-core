import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'bmapgl' as const
  static get defaultAdapter() {
    return {}
  }

  constructor(lng: number, lat: number) {
    super()
    if (typeof lng === 'undefined' || typeof lat === 'undefined') {
      throw Error('params is invalid')
    } else {
      // 兼容 LngLat 接口
      this.self = new (getVendorNamespace('bmapgl').Point)(lng, lat)
    }
  }

  public getLng() {
    return this.self.lng
  }

  public getLat() {
    return this.self.lat
  }

  public offset(w: number, s: number) {
    return this.self.offset(w, s)
  }

  public equals(lngLat: ILngLat): boolean {
    return this.self.equals(lngLat.getOrg())
  }
}
