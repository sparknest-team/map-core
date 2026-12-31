import { getVendorNamespace } from '../vendor-ns'
import type { ILngLat } from '../interface/ILngLat'
import type { VendorId } from '../../types'
import AmapLngLat from '../amap/LngLat'
import QqmapLngLat from '../qqmap/LngLat'
import QqmapglLngLat from '../qqmapgl/LngLat'
import GoogleLngLat from '../google/LngLat'
import BmapglLngLat from '../bmapgl/LngLat'

const LNGLAT_CTORS: Record<VendorId, new (lng: number, lat: number) => ILngLat> = {
  amap: AmapLngLat,
  qqmap: QqmapLngLat,
  qqmapgl: QqmapglLngLat,
  google: GoogleLngLat,
  bmapgl: BmapglLngLat,
}

/**
 * 由一组坐标点求外接矩形（东北角 + 西南角）。
 * 返回值使用当前厂商适配层的 LngLat 包装实例（统一实现 ILngLat）。
 */
export function getBoundsFromPoints(
  vendor: VendorId,
  points: Array<[number, number]>,
): { northEast: ILngLat; southWest: ILngLat } {
  if (!points.length) {
    throw new Error('[map-core] getBoundsFromPoints requires at least one point')
  }
  // 校验对应厂商命名空间已注册（未注册时抛 MapNotInitializedError）
  getVendorNamespace(vendor)
  const LngLatCtor = LNGLAT_CTORS[vendor]
  let minX = points[0][0]
  let minY = points[0][1]
  let maxX = points[0][0]
  let maxY = points[0][1]
  for (const [lng, lat] of points) {
    if (lng > maxX) maxX = lng
    if (lat > maxY) maxY = lat
    if (lng < minX) minX = lng
    if (lat < minY) minY = lat
  }
  return {
    northEast: new LngLatCtor(maxX, maxY),
    southWest: new LngLatCtor(minX, minY),
  }
}
