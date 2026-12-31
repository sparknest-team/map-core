/**
 * 四大厂商统一坐标系管理与进出转换边界。
 *
 * 各厂商底层原生坐标系（NATIVE_VENDOR_CRS）：
 * - amap   → gcj02（默认对外 gcj02）
 * - qqmap  → gcj02（默认对外 gcj02）
 * - bmapgl → bd09 （默认对外 gcj02，自动转换）
 * - google → wgs84（默认对外 wgs84，国外原始坐标不转换）
 *
 * 任意厂商均可通过 `createMapContext({ vendor, apiKey, coordinateType: 'wgs84' | 'gcj02' | 'bd09' })`
 * 自由指定对外交互坐标系（例如在 amap / qqmap 上使用 `bd09`，或在 bmapgl 上直出原始 `bd09`）。
 */
import { MapConfigError } from '../../errors'
import type { VendorId } from '../../types'
import { transform, type CoordinateSystem } from './location'

export const NATIVE_VENDOR_CRS: Record<VendorId, CoordinateSystem> = {
  amap: 'gcj02',
  qqmap: 'gcj02',
  qqmapgl: 'gcj02',
  bmapgl: 'bd09',
  google: 'wgs84',
}

export const DEFAULT_VENDOR_CRS: Record<VendorId, CoordinateSystem> = {
  amap: 'gcj02',
  qqmap: 'gcj02',
  qqmapgl: 'gcj02',
  bmapgl: 'gcj02',
  google: 'wgs84',
}

const VALID_CRS = new Set<string>(['wgs84', 'gcj02', 'bd09'])

const activeVendorCrs = new Map<VendorId, CoordinateSystem>()

export function setVendorCoordinateType(vendor: VendorId, crs?: CoordinateSystem): CoordinateSystem {
  const target = crs ?? DEFAULT_VENDOR_CRS[vendor]
  if (!VALID_CRS.has(target)) {
    throw new MapConfigError(
      `invalid coordinateType "${String(crs)}" for vendor "${vendor}"; expected "wgs84" | "gcj02" | "bd09"`,
    )
  }
  activeVendorCrs.set(vendor, target)
  return target
}

export function getVendorCoordinateType(vendor: VendorId): CoordinateSystem {
  return activeVendorCrs.get(vendor) ?? DEFAULT_VENDOR_CRS[vendor]
}

export function resetVendorCoordinateTypes(vendor?: VendorId): void {
  if (vendor) {
    activeVendorCrs.delete(vendor)
    return
  }
  activeVendorCrs.clear()
}

/** 对外坐标 → 厂商底层原生坐标（同坐标系时零计算原样返回） */
export function toVendorNativeCoords(
  vendor: VendorId,
  lng: number,
  lat: number,
  overrideCrs?: CoordinateSystem,
): [number, number] {
  const externalCrs = overrideCrs ?? getVendorCoordinateType(vendor)
  const nativeCrs = NATIVE_VENDOR_CRS[vendor]
  if (externalCrs === nativeCrs) return [+lng, +lat]
  return transform(+lng, +lat, externalCrs, nativeCrs)
}

/** 厂商底层原生坐标 → 对外坐标（同坐标系时零计算原样返回） */
export function fromVendorNativeCoords(
  vendor: VendorId,
  nativeLng: number,
  nativeLat: number,
  overrideCrs?: CoordinateSystem,
): [number, number] {
  const externalCrs = overrideCrs ?? getVendorCoordinateType(vendor)
  const nativeCrs = NATIVE_VENDOR_CRS[vendor]
  if (externalCrs === nativeCrs) return [+nativeLng, +nativeLat]
  return transform(+nativeLng, +nativeLat, nativeCrs, externalCrs)
}
