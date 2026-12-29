import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import { offsetLngLatMeters } from '../base/location'
import { fromVendorNativeCoords, toVendorNativeCoords } from '../base/vendor-coord'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'qqmap' as const
  private readonly extLng: number
  private readonly extLat: number

  static get defaultAdapter() {
    return {}
  }

  static fromNative(raw: any): LngLat {
    const nLng = typeof raw?.getLng === 'function' ? raw.getLng() : Number(raw?.lng)
    const nLat = typeof raw?.getLat === 'function' ? raw.getLat() : Number(raw?.lat)
    const [lng, lat] = fromVendorNativeCoords('qqmap', nLng, nLat)
    return new LngLat(lng, lat)
  }

  constructor(lng: number, lat: number) {
    super()
    if (typeof lng === 'undefined' || typeof lat === 'undefined') {
      throw Error('params is invalid')
    }
    this.extLng = +lng
    this.extLat = +lat
    const [nativeLng, nativeLat] = toVendorNativeCoords('qqmap', this.extLng, this.extLat)
    // qq.maps.LatLng 原生参数顺序为 (lat, lng)
    this.self = new (getVendorNamespace('qqmap').LatLng)(nativeLat, nativeLng)
  }

  public getLng(): number {
    return this.extLng
  }

  public getLat(): number {
    return this.extLat
  }

  public equals(lngLat: ILngLat): boolean {
    if (!lngLat) return false
    return Math.abs(this.extLng - lngLat.getLng()) < 1e-9 && Math.abs(this.extLat - lngLat.getLat()) < 1e-9
  }

  public offset(eastMeters: number, northMeters: number): ILngLat {
    const [nextLng, nextLat] = offsetLngLatMeters(this.extLng, this.extLat, eastMeters, northMeters)
    return new LngLat(nextLng, nextLat)
  }
}
