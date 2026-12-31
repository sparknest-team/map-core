import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import { offsetLngLatMeters } from '../base/location'
import { fromVendorNativeCoords, toVendorNativeCoords } from '../base/vendor-coord'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'qqmapgl' as const
  private readonly extLng: number
  private readonly extLat: number

  static get defaultAdapter() {
    return {}
  }

  static fromNative(raw: any): LngLat {
    const nLng = typeof raw?.getLng === 'function' ? raw.getLng() : Number(raw?.lng)
    const nLat = typeof raw?.getLat === 'function' ? raw.getLat() : Number(raw?.lat)
    const [lng, lat] = fromVendorNativeCoords('qqmapgl', nLng, nLat)
    return new LngLat(lng, lat)
  }

  constructor(lng: number, lat: number) {
    super()
    if (typeof lng === 'undefined' || typeof lat === 'undefined') {
      throw new Error('params is invalid')
    }
    this.extLng = +lng
    this.extLat = +lat
    const [nativeLng, nativeLat] = toVendorNativeCoords('qqmapgl', this.extLng, this.extLat)
    const LatLngCtor = getVendorNamespace('qqmapgl').LatLng
    // TMap.LatLng 原生构造参数顺序为 (lat, lng)
    this.self = LatLngCtor ? new LatLngCtor(nativeLat, nativeLng) : { lat: nativeLat, lng: nativeLng }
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
