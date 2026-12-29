import { MapConfigError } from '../../errors'
import type { VendorId } from '../../types'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap, MapClickEvent } from '../interface/IMap'
import type { IPixel } from '../interface/IPixel'

/**
 * 提取目标厂商原生坐标对象：
 * - 同厂商实例直接取 `getOrg()`（零额外开销）；
 * - 跨厂商传入的 `ILngLat`（多厂商并存时共享坐标值对象）自动按 `getLng()/getLat()` 转为当前厂商原生坐标。
 */
export function unwrapVendorLngLat<T extends ILngLat>(
  point: ILngLat,
  expectedVendor: VendorId,
  Ctor: new (lng: number, lat: number) => T,
): any {
  if (point instanceof Ctor || point.vendor === expectedVendor) {
    return point.getOrg()
  }
  if (typeof point?.getLng === 'function' && typeof point?.getLat === 'function') {
    return new Ctor(point.getLng(), point.getLat()).getOrg()
  }
  return point?.getOrg ? point.getOrg() : point
}

/**
 * 校验并提取同厂商 Map 原生实例：
 * 多厂商并存时禁止将 A 厂商的覆盖物挂载到 B 厂商的 Map 实例上，违例时立刻抛清晰的 MapConfigError。
 */
export function unwrapVendorMap(map: IMap, expectedVendor: VendorId): any {
  if (map.vendor && map.vendor !== expectedVendor) {
    throw new MapConfigError(
      `[map-core] cannot attach a "${expectedVendor}" overlay to a "${map.vendor}" Map instance; use the matching MapContext factories`,
    )
  }
  return map.getOrg()
}

/**
 * 构造统一的地图与覆盖物点击事件载荷。
 */
export function createClickPayload(
  lngLat: ILngLat,
  pixel?: IPixel,
  originalEvent?: any,
): MapClickEvent {
  return {
    lngLat,
    lng: lngLat.getLng(),
    lat: lngLat.getLat(),
    pixel,
    latLng: lngLat,
    originalEvent,
  }
}
