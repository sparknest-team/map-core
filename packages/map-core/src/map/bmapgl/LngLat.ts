import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import { offsetLngLatMeters } from '../base/location'
import { fromVendorNativeCoords, toVendorNativeCoords } from '../base/vendor-coord'
import type { ILngLat } from '../interface/ILngLat'

export default class LngLat extends Basic implements ILngLat {
  public readonly vendor = 'bmapgl' as const
  private readonly extLng: number
  private readonly extLat: number

  static get defaultAdapter() {
    return {}
  }

  /** 将 BMapGL 原生 BD-09 Point 包装为对外坐标系下的 LngLat */
  static fromNative(point: { lng: number; lat: number }): LngLat {
    const [lng, lat] = fromVendorNativeCoords('bmapgl', point.lng, point.lat)
    return new LngLat(lng, lat)
  }

  constructor(lng: number, lat: number) {
    super()
    if (typeof lng === 'undefined' || typeof lat === 'undefined') {
      throw Error('params is invalid')
    }
    this.extLng = +lng
    this.extLat = +lat
    const [nativeLng, nativeLat] = toVendorNativeCoords('bmapgl', this.extLng, this.extLat)
    this.self = new (getVendorNamespace('bmapgl').Point)(nativeLng, nativeLat)
  }

  public getLng(): number {
    return this.extLng
  }

  public getLat(): number {
    return this.extLat
  }

  public offset(eastMeters: number, northMeters: number): ILngLat {
    const [nextLng, nextLat] = offsetLngLatMeters(this.extLng, this.extLat, eastMeters, northMeters)
    return new LngLat(nextLng, nextLat)
  }

  public equals(lngLat: ILngLat): boolean {
    if (!lngLat) return false
    return Math.abs(this.extLng - lngLat.getLng()) < 1e-9 && Math.abs(this.extLat - lngLat.getLat()) < 1e-9
  }
}
