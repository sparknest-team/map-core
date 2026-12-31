/**
 * 实例级坐标系编解码器（CoordCodec）：
 * 彻底移除 v1.2 进程级全局 `activeVendorCrs` 单例！
 * 每个 MapInstance / MapServices 各自持有独立的 CoordCodec，
 * 同一页面即使同时创建多个同厂商但不同 `coordinateType` 的地图实例也 100% 互不干扰。
 */
import { MapError } from './errors'
import {
  isValidCoordinateSystem,
  normalizeBounds,
  normalizeLngLat,
  transformTuple,
  type Bounds,
  type BoundsInput,
  type CoordinateSystem,
  type LngLat,
  type LngLatInput,
} from './geo'

export type BuiltinVendorId = 'amap' | 'qqmap' | 'qqmapgl' | 'google' | 'bmapgl'

export const NATIVE_VENDOR_CRS: Record<BuiltinVendorId, CoordinateSystem> = {
  amap: 'gcj02',
  qqmap: 'gcj02',
  qqmapgl: 'gcj02',
  bmapgl: 'bd09',
  google: 'wgs84',
}

export const DEFAULT_VENDOR_CRS: Record<BuiltinVendorId, CoordinateSystem> = {
  amap: 'gcj02',
  qqmap: 'gcj02',
  qqmapgl: 'gcj02',
  bmapgl: 'gcj02',
  google: 'wgs84',
}

export class CoordCodec {
  public readonly externalCrs: CoordinateSystem
  public readonly nativeCrs: CoordinateSystem
  private readonly passthrough: boolean

  constructor(externalCrs: CoordinateSystem, nativeCrs: CoordinateSystem, vendor?: string) {
    if (!isValidCoordinateSystem(externalCrs)) {
      throw new MapError(
        'CONFIG_INVALID',
        `invalid coordinateType "${String(externalCrs)}"${vendor ? ` for vendor "${vendor}"` : ''}; expected "wgs84" | "gcj02" | "bd09"`,
        { vendor },
      )
    }
    if (!isValidCoordinateSystem(nativeCrs)) {
      throw new MapError(
        'CONFIG_INVALID',
        `invalid nativeCrs "${String(nativeCrs)}"${vendor ? ` for vendor "${vendor}"` : ''}; expected "wgs84" | "gcj02" | "bd09"`,
        { vendor },
      )
    }
    this.externalCrs = externalCrs
    this.nativeCrs = nativeCrs
    this.passthrough = externalCrs === nativeCrs
  }

  public toNative(input: LngLatInput): LngLat {
    const pt = normalizeLngLat(input)
    if (this.passthrough) return pt
    const [lng, lat] = transformTuple(pt.lng, pt.lat, this.externalCrs, this.nativeCrs)
    return { lng, lat }
  }

  public fromNative(native: LngLatInput): LngLat {
    const pt = normalizeLngLat(native)
    if (this.passthrough) return pt
    const [lng, lat] = transformTuple(pt.lng, pt.lat, this.nativeCrs, this.externalCrs)
    return { lng, lat }
  }

  public toNativeBounds(bounds: BoundsInput): Bounds {
    const b = normalizeBounds(bounds)
    if (this.passthrough) return b
    return {
      southWest: this.toNative(b.southWest),
      northEast: this.toNative(b.northEast),
    }
  }

  public fromNativeBounds(bounds: Bounds): Bounds {
    if (this.passthrough) return bounds
    return {
      southWest: this.fromNative(bounds.southWest),
      northEast: this.fromNative(bounds.northEast),
    }
  }

  public toNativePath(path: readonly LngLatInput[]): LngLat[] {
    return path.map((pt) => this.toNative(pt))
  }

  public fromNativePath(path: readonly LngLat[]): LngLat[] {
    return path.map((pt) => this.fromNative(pt))
  }
}
