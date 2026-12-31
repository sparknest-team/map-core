/**
 * 纯地理与几何计算模块（零 DOM、零厂商依赖，可在 Browser / Node / Worker 中独立引入与 Tree-Shaking）。
 *
 * v1.3 全面采用不可变纯值对象（`LngLat` / `Point` / `Size` / `Bounds`），
 * 承接并替代 v1.2 中 25 个厂商绑定的包装类计算方法。
 */
import { MapError } from './errors'

// 椭球与圆周常量（IEEE-754 64 位精确表示）
const PI = Math.PI
const X_PI = (PI * 3000.0) / 180.0
const A = 6378245.0
const EE = 0.006693421622965943
const EARTH_RADIUS_METERS = 6378137

export type CoordinateSystem = 'wgs84' | 'gcj02' | 'bd09'

export interface LngLat {
  readonly lng: number
  readonly lat: number
}

export type LngLatInput = LngLat | readonly [lng: number, lat: number]

export interface Point {
  readonly x: number
  readonly y: number
}

export type PointInput = Point | readonly [x: number, y: number]

export interface Size {
  readonly width: number
  readonly height: number
}

export type SizeInput = Size | readonly [width: number, height: number]

export interface Bounds {
  readonly southWest: LngLat
  readonly northEast: LngLat
}

export type BoundsInput = Bounds | readonly [southWest: LngLatInput, northEast: LngLatInput]

const SUPPORTED_CRS = new Set<string>(['wgs84', 'gcj02', 'bd09'])

export function isValidCoordinateSystem(value: unknown): value is CoordinateSystem {
  return typeof value === 'string' && SUPPORTED_CRS.has(value)
}

function assertFiniteNumber(value: unknown, label: string): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) {
    throw new MapError('CONFIG_INVALID', `invalid ${label}: expected a finite number`)
  }
  return num
}

export function normalizeLngLat(input: LngLatInput): LngLat {
  if (Array.isArray(input)) {
    if (input.length < 2) {
      throw new MapError('CONFIG_INVALID', 'invalid LngLat tuple: expected [lng, lat]')
    }
    return {
      lng: assertFiniteNumber(input[0], 'lng'),
      lat: assertFiniteNumber(input[1], 'lat'),
    }
  }
  if (input && typeof input === 'object') {
    const obj = input as LngLat
    return {
      lng: assertFiniteNumber(obj.lng, 'lng'),
      lat: assertFiniteNumber(obj.lat, 'lat'),
    }
  }
  throw new MapError('CONFIG_INVALID', 'invalid LngLat input: expected { lng, lat } or [lng, lat]')
}

export function normalizePoint(input: PointInput): Point {
  if (Array.isArray(input)) {
    if (input.length < 2) {
      throw new MapError('CONFIG_INVALID', 'invalid Point tuple: expected [x, y]')
    }
    return {
      x: assertFiniteNumber(input[0], 'x'),
      y: assertFiniteNumber(input[1], 'y'),
    }
  }
  if (input && typeof input === 'object') {
    const obj = input as Point
    return {
      x: assertFiniteNumber(obj.x, 'x'),
      y: assertFiniteNumber(obj.y, 'y'),
    }
  }
  throw new MapError('CONFIG_INVALID', 'invalid Point input: expected { x, y } or [x, y]')
}

export function normalizeSize(input: SizeInput): Size {
  if (Array.isArray(input)) {
    if (input.length < 2) {
      throw new MapError('CONFIG_INVALID', 'invalid Size tuple: expected [width, height]')
    }
    return {
      width: assertFiniteNumber(input[0], 'width'),
      height: assertFiniteNumber(input[1], 'height'),
    }
  }
  if (input && typeof input === 'object') {
    const obj = input as Size
    return {
      width: assertFiniteNumber(obj.width, 'width'),
      height: assertFiniteNumber(obj.height, 'height'),
    }
  }
  throw new MapError('CONFIG_INVALID', 'invalid Size input: expected { width, height } or [width, height]')
}

export function normalizeBounds(input: BoundsInput): Bounds {
  if (Array.isArray(input)) {
    if (input.length < 2) {
      throw new MapError('CONFIG_INVALID', 'invalid Bounds tuple: expected [southWest, northEast]')
    }
    return createBounds(input[0], input[1])
  }
  if (input && typeof input === 'object' && 'southWest' in input && 'northEast' in input) {
    return createBounds(input.southWest, input.northEast)
  }
  throw new MapError(
    'CONFIG_INVALID',
    'invalid Bounds input: expected { southWest, northEast } or [southWest, northEast]',
  )
}

function transformLat(lng: number, lat: number): number {
  let ret =
    -100.0 +
    2.0 * lng +
    3.0 * lat +
    0.2 * lat * lat +
    0.1 * lng * lat +
    0.2 * Math.sqrt(Math.abs(lng))
  ret += ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(lat * PI) + 40.0 * Math.sin((lat / 3.0) * PI)) * 2.0) / 3.0
  ret += ((160.0 * Math.sin((lat / 12.0) * PI) + 320 * Math.sin((lat * PI) / 30.0)) * 2.0) / 3.0
  return ret
}

function transformLng(lng: number, lat: number): number {
  let ret =
    300.0 +
    lng +
    2.0 * lat +
    0.1 * lng * lng +
    0.1 * lng * lat +
    0.1 * Math.sqrt(Math.abs(lng))
  ret += ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) / 3.0
  ret += ((20.0 * Math.sin(lng * PI) + 40.0 * Math.sin((lng / 3.0) * PI)) * 2.0) / 3.0
  ret += ((150.0 * Math.sin((lng / 12.0) * PI) + 300.0 * Math.sin((lng / 30.0) * PI)) * 2.0) / 3.0
  return ret
}

/** 百度坐标系 (BD-09) 转 火星坐标系 (GCJ-02) */
export function bd09ToGcj02([bdLng, bdLat]: readonly [number, number]): [number, number] {
  const x = +bdLng - 0.0065
  const y = +bdLat - 0.006
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * X_PI)
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * X_PI)
  return [z * Math.cos(theta), z * Math.sin(theta)]
}

/** 火星坐标系 (GCJ-02) 转 百度坐标系 (BD-09) */
export function gcj02ToBd09([lng, lat]: readonly [number, number]): [number, number] {
  const nLng = +lng
  const nLat = +lat
  const z = Math.sqrt(nLng * nLng + nLat * nLat) + 0.00002 * Math.sin(nLat * X_PI)
  const theta = Math.atan2(nLat, nLng) + 0.000003 * Math.cos(nLng * X_PI)
  return [z * Math.cos(theta) + 0.0065, z * Math.sin(theta) + 0.006]
}

/** WGS-84 转 GCJ-02 */
export function wgs84ToGcj02([lng, lat]: readonly [number, number]): [number, number] {
  const nLng = +lng
  const nLat = +lat
  let dlat = transformLat(nLng - 105.0, nLat - 35.0)
  let dlng = transformLng(nLng - 105.0, nLat - 35.0)
  const radlat = (nLat / 180.0) * PI
  let magic = Math.sin(radlat)
  magic = 1 - EE * magic * magic
  const sqrtmagic = Math.sqrt(magic)
  dlat = (dlat * 180.0) / (((A * (1 - EE)) / (magic * sqrtmagic)) * PI)
  dlng = (dlng * 180.0) / ((A / sqrtmagic) * Math.cos(radlat) * PI)
  return [nLng + dlng, nLat + dlat]
}

/** GCJ-02 转 WGS-84 */
export function gcj02ToWgs84([lng, lat]: readonly [number, number]): [number, number] {
  const nLng = +lng
  const nLat = +lat
  let dlat = transformLat(nLng - 105.0, nLat - 35.0)
  let dlng = transformLng(nLng - 105.0, nLat - 35.0)
  const radlat = (nLat / 180.0) * PI
  let magic = Math.sin(radlat)
  magic = 1 - EE * magic * magic
  const sqrtmagic = Math.sqrt(magic)
  dlat = (dlat * 180.0) / (((A * (1 - EE)) / (magic * sqrtmagic)) * PI)
  dlng = (dlng * 180.0) / ((A / sqrtmagic) * Math.cos(radlat) * PI)
  return [nLng * 2 - (nLng + dlng), nLat * 2 - (nLat + dlat)]
}

/** 通用坐标系元组转换（支持 wgs84 / gcj02 / bd09 任意互转） */
export function transformTuple(
  lng: number,
  lat: number,
  from: CoordinateSystem | string,
  to: CoordinateSystem | string,
): [number, number] {
  const f = String(from).toLowerCase()
  const t = String(to).toLowerCase()
  if (!SUPPORTED_CRS.has(f) || !SUPPORTED_CRS.has(t)) {
    throw new MapError(
      'CONFIG_INVALID',
      `unsupported coordinate transform "${from}" -> "${to}"; expected wgs84 | gcj02 | bd09`,
    )
  }
  const nLng = assertFiniteNumber(lng, 'lng')
  const nLat = assertFiniteNumber(lat, 'lat')
  if (f === t) return [nLng, nLat]
  if (f === 'bd09' && t === 'gcj02') return bd09ToGcj02([nLng, nLat])
  if (f === 'gcj02' && t === 'bd09') return gcj02ToBd09([nLng, nLat])
  if (f === 'wgs84' && t === 'gcj02') return wgs84ToGcj02([nLng, nLat])
  if (f === 'gcj02' && t === 'wgs84') return gcj02ToWgs84([nLng, nLat])
  if (f === 'bd09' && t === 'wgs84') return gcj02ToWgs84(bd09ToGcj02([nLng, nLat]))
  return gcj02ToBd09(wgs84ToGcj02([nLng, nLat]))
}

/** 通用坐标系对象转换（返回不可变 `{ lng, lat }`） */
export function transform(
  point: LngLatInput,
  from: CoordinateSystem,
  to: CoordinateSystem,
): LngLat {
  const pt = normalizeLngLat(point)
  const [lng, lat] = transformTuple(pt.lng, pt.lat, from, to)
  return { lng, lat }
}

/** 判断两个坐标在给定误差阈值内是否相等（默认 1e-9 度） */
export function lngLatEquals(a: LngLatInput, b: LngLatInput, epsilon = 1e-9): boolean {
  const pa = normalizeLngLat(a)
  const pb = normalizeLngLat(b)
  return Math.abs(pa.lng - pb.lng) <= epsilon && Math.abs(pa.lat - pb.lat) <= epsilon
}

/** 按东向 / 北向米数偏移经纬度，返回新的 `{ lng, lat }` */
export function offsetLngLat(
  origin: LngLatInput,
  eastMeters: number,
  northMeters: number,
): LngLat {
  const pt = normalizeLngLat(origin)
  const dLat = (northMeters / EARTH_RADIUS_METERS) * (180 / PI)
  const cosLat = Math.cos((pt.lat * PI) / 180)
  const dLng =
    Math.abs(cosLat) < 1e-12 ? 0 : (eastMeters / (EARTH_RADIUS_METERS * cosLat)) * (180 / PI)
  return { lng: pt.lng + dLng, lat: pt.lat + dLat }
}

/** 球面两点大圆距离（Haversine 公式，单位：米） */
export function computeDistance(a: LngLatInput, b: LngLatInput): number {
  const pa = normalizeLngLat(a)
  const pb = normalizeLngLat(b)
  const toRad = (deg: number) => (deg * PI) / 180
  const dLat = toRad(pb.lat - pa.lat)
  const dLng = toRad(pb.lng - pa.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(pa.lat)) * Math.cos(toRad(pb.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** 计算从 `from` 指向 `to` 的初始球面方位角（0..360 度，正北顺时针） */
export function computeBearing(from: LngLatInput, to: LngLatInput): number {
  const p1 = normalizeLngLat(from)
  const p2 = normalizeLngLat(to)
  const toRad = (deg: number) => (deg * PI) / 180
  const lat1 = toRad(p1.lat)
  const lat2 = toRad(p2.lat)
  const dLng = toRad(p2.lng - p1.lng)
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  const deg = (Math.atan2(y, x) * 180) / PI
  return (deg + 360) % 360
}

/** 创建标准不可变矩形边界 `Bounds`（自动归一化西南/东北角） */
export function createBounds(southWest: LngLatInput, northEast: LngLatInput): Bounds {
  const sw = normalizeLngLat(southWest)
  const ne = normalizeLngLat(northEast)
  return {
    southWest: { lng: Math.min(sw.lng, ne.lng), lat: Math.min(sw.lat, ne.lat) },
    northEast: { lng: Math.max(sw.lng, ne.lng), lat: Math.max(sw.lat, ne.lat) },
  }
}

/** 不可变扩展边界：返回包含新坐标点的新 `Bounds` */
export function extendBounds(bounds: BoundsInput, point: LngLatInput): Bounds {
  const b = normalizeBounds(bounds)
  const p = normalizeLngLat(point)
  return {
    southWest: {
      lng: Math.min(b.southWest.lng, p.lng),
      lat: Math.min(b.southWest.lat, p.lat),
    },
    northEast: {
      lng: Math.max(b.northEast.lng, p.lng),
      lat: Math.max(b.northEast.lat, p.lat),
    },
  }
}

export function boundsContains(bounds: BoundsInput, point: LngLatInput): boolean {
  const b = normalizeBounds(bounds)
  const p = normalizeLngLat(point)
  return (
    p.lng >= b.southWest.lng &&
    p.lng <= b.northEast.lng &&
    p.lat >= b.southWest.lat &&
    p.lat <= b.northEast.lat
  )
}

export function boundsEquals(a: BoundsInput, b: BoundsInput, epsilon = 1e-9): boolean {
  const ba = normalizeBounds(a)
  const bb = normalizeBounds(b)
  return (
    lngLatEquals(ba.southWest, bb.southWest, epsilon) &&
    lngLatEquals(ba.northEast, bb.northEast, epsilon)
  )
}

export function getBoundsCenter(bounds: BoundsInput): LngLat {
  const b = normalizeBounds(bounds)
  return {
    lng: (b.southWest.lng + b.northEast.lng) / 2,
    lat: (b.southWest.lat + b.northEast.lat) / 2,
  }
}

export function getBoundsFromPoints(points: readonly LngLatInput[]): Bounds {
  if (!points.length) {
    throw new MapError('CONFIG_INVALID', 'getBoundsFromPoints requires at least one point')
  }
  const first = normalizeLngLat(points[0])
  let minLng = first.lng
  let minLat = first.lat
  let maxLng = first.lng
  let maxLat = first.lat
  for (let i = 1; i < points.length; i++) {
    const pt = normalizeLngLat(points[i])
    if (pt.lng < minLng) minLng = pt.lng
    if (pt.lng > maxLng) maxLng = pt.lng
    if (pt.lat < minLat) minLat = pt.lat
    if (pt.lat > maxLat) maxLat = pt.lat
  }
  return {
    southWest: { lng: minLng, lat: minLat },
    northEast: { lng: maxLng, lat: maxLat },
  }
}
