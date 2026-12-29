import { MapConfigError } from '../../errors'
export { createAdcodeResolver } from './adcode-resolver'
export type {
  AdcodeResolveContext,
  AdcodeResolver,
  MapRegionFieldNames,
  MapRegionOption,
} from './adcode-resolver'

// 椭球与圆周常量（IEEE-754 64 位精确表示）
const PI = Math.PI
const x_PI = (PI * 3000.0) / 180.0
const a = 6378245.0
const ee = 0.006693421622965943

export type CoordinateSystem = 'bd09' | 'gcj02' | 'wgs84'

const SUPPORTED_CRS = new Set<string>(['bd09', 'gcj02', 'wgs84'])

/**
 * 通用坐标系转换入口（支持 bd09 / gcj02 / wgs84 任意互转）。
 */
export const transform = (
  lng: number,
  lat: number,
  from: CoordinateSystem | string,
  to: CoordinateSystem | string,
): [number, number] => {
  const f = String(from).toLowerCase()
  const t = String(to).toLowerCase()
  if (!SUPPORTED_CRS.has(f) || !SUPPORTED_CRS.has(t)) {
    throw new MapConfigError(
      `unsupported coordinate transform "${from}" -> "${to}"; expected bd09 | gcj02 | wgs84`,
    )
  }
  if (f === t) return [+lng, +lat]
  if (f === 'bd09' && t === 'gcj02') return bd09ToGcj02([lng, lat])
  if (f === 'gcj02' && t === 'bd09') return gcj02ToBd09([lng, lat])
  if (f === 'wgs84' && t === 'gcj02') return wgs84ToGcj02([lng, lat])
  if (f === 'gcj02' && t === 'wgs84') return gcj02ToWgs84([lng, lat])
  if (f === 'bd09' && t === 'wgs84') return gcj02ToWgs84(bd09ToGcj02([lng, lat]))
  // wgs84 -> bd09
  return gcj02ToBd09(wgs84ToGcj02([lng, lat]))
}

/**
 * 百度坐标系 (BD-09) 转 火星坐标系 (GCJ-02)
 */
export const bd09ToGcj02 = ([bdLng, bdLat]: number[]): [number, number] => {
  bdLng = +bdLng
  bdLat = +bdLat
  const x = bdLng - 0.0065
  const y = bdLat - 0.006
  const z = Math.sqrt(x * x + y * y) - 0.00002 * Math.sin(y * x_PI)
  const theta = Math.atan2(y, x) - 0.000003 * Math.cos(x * x_PI)
  const gg_lng = z * Math.cos(theta)
  const gg_lat = z * Math.sin(theta)
  return [gg_lng, gg_lat]
}

/**
 * 火星坐标系 (GCJ-02) 转 百度坐标系 (BD-09)
 */
export const gcj02ToBd09 = ([lng, lat]: number[]): [number, number] => {
  lat = +lat
  lng = +lng
  const z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * x_PI)
  const theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * x_PI)
  const bdLng = z * Math.cos(theta) + 0.0065
  const bdLat = z * Math.sin(theta) + 0.006
  return [bdLng, bdLat]
}

/**
 * WGS-84 转 GCJ-02
 */
export const wgs84ToGcj02 = ([lng, lat]: number[]): [number, number] => {
  lat = +lat
  lng = +lng
  let dlat = transformlat([lng - 105.0, lat - 35.0])
  let dlng = transformlng([lng - 105.0, lat - 35.0])
  const radlat = (lat / 180.0) * PI
  let magic = Math.sin(radlat)
  magic = 1 - ee * magic * magic
  const sqrtmagic = Math.sqrt(magic)
  dlat = (dlat * 180.0) / (((a * (1 - ee)) / (magic * sqrtmagic)) * PI)
  dlng = (dlng * 180.0) / ((a / sqrtmagic) * Math.cos(radlat) * PI)
  const mglat = lat + dlat
  const mglng = lng + dlng
  return [mglng, mglat]
}

/**
 * GCJ-02 转 WGS-84
 */
export const gcj02ToWgs84 = ([lng, lat]: number[]): [number, number] => {
  lat = +lat
  lng = +lng
  let dlat = transformlat([lng - 105.0, lat - 35.0])
  let dlng = transformlng([lng - 105.0, lat - 35.0])
  const radlat = (lat / 180.0) * PI
  let magic = Math.sin(radlat)
  magic = 1 - ee * magic * magic
  const sqrtmagic = Math.sqrt(magic)
  dlat = (dlat * 180.0) / (((a * (1 - ee)) / (magic * sqrtmagic)) * PI)
  dlng = (dlng * 180.0) / ((a / sqrtmagic) * Math.cos(radlat) * PI)
  const mglat = lat + dlat
  const mglng = lng + dlng
  return [lng * 2 - mglng, lat * 2 - mglat]
}

export const transformlat = ([lng, lat]: number[]): number => {
  lat = +lat
  lng = +lng
  let ret =
    -100.0 +
    2.0 * lng +
    3.0 * lat +
    0.2 * lat * lat +
    0.1 * lng * lat +
    0.2 * Math.sqrt(Math.abs(lng))
  ret +=
    ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) *
      2.0) /
    3.0
  ret +=
    ((20.0 * Math.sin(lat * PI) + 40.0 * Math.sin((lat / 3.0) * PI)) * 2.0) /
    3.0
  ret +=
    ((160.0 * Math.sin((lat / 12.0) * PI) + 320 * Math.sin((lat * PI) / 30.0)) *
      2.0) /
    3.0
  return ret
}

const EARTH_RADIUS_METERS = 6378137

/**
 * 球面两点大圆距离（Haversine 公式，单位：米）。
 * 用于各厂商 geometry 插件未就绪时的零依赖精确测距兜底。
 */
export const computeDistanceMeters = (
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number,
): number => {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const aVal =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(aVal)))
}

/**
 * 按东向 / 北向米数偏移经纬度，返回新的 `[lng, lat]`。
 */
export const offsetLngLatMeters = (
  lng: number,
  lat: number,
  eastMeters: number,
  northMeters: number,
): [number, number] => {
  const dLat = (northMeters / EARTH_RADIUS_METERS) * (180 / Math.PI)
  const cosLat = Math.cos((lat * Math.PI) / 180)
  const dLng =
    Math.abs(cosLat) < 1e-12
      ? 0
      : (eastMeters / (EARTH_RADIUS_METERS * cosLat)) * (180 / Math.PI)
  return [+lng + dLng, +lat + dLat]
}

export const transformlng = ([lng, lat]: number[]): number => {
  lat = +lat
  lng = +lng
  let ret =
    300.0 +
    lng +
    2.0 * lat +
    0.1 * lng * lng +
    0.1 * lng * lat +
    0.1 * Math.sqrt(Math.abs(lng))
  ret +=
    ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) *
      2.0) /
    3.0
  ret +=
    ((20.0 * Math.sin(lng * PI) + 40.0 * Math.sin((lng / 3.0) * PI)) *
      2.0) /
    3.0
  ret +=
    ((150.0 * Math.sin((lng / 12.0) * PI) +
        300.0 * Math.sin((lng / 30.0) * PI)) *
      2.0) /
    3.0
  return ret
}
