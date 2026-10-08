import { getVendorNamespace } from '../vendor-ns'
import type { ILngLat } from '../interface/ILngLat'
import type { VendorId } from '../../types'

/**
 * 由一组坐标点求外接矩形（东北角 + 西南角）。
 * 返回值使用当前厂商的 LngLat 实现。
 */
export function getBoundsFromPoints(
  vendor: VendorId,
  points: Array<[number, number]>,
): { northEast: ILngLat; southWest: ILngLat } {
  if (!points.length) {
    throw new Error('[map-core] getBoundsFromPoints requires at least one point')
  }
  const LngLat = getVendorNamespace(vendor).LngLat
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
    northEast: new LngLat(maxX, maxY),
    southWest: new LngLat(minX, minY),
  }
}
