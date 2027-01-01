/**
 * 统一浏览器与自定义定位管线（`MapInstance.locate()` 与无底图 `locatePosition()` 同源）。
 */
import { DEFAULT_VENDOR_CRS, type BuiltinVendorId } from './coord-codec'
import { createAbortError, MapError, toMapError, type MapErrorCode } from './errors'
import { transformTuple, type CoordinateSystem } from './geo'
import type { LocateOptions, LocateResult, Locator, LocatorRawPosition, VendorId } from './types'

const DEFAULT_LOCATE_TIMEOUT_MS = 10_000

export interface StandaloneLocateOptions extends LocateOptions {
  /** 自定义定位器（适配微信 JS-SDK / 小程序 WebView / App 原生定位桥） */
  locator?: Locator
  /** 目标输出坐标系（默认跟随 vendor 约定：`google` -> `wgs84`，其余 -> `gcj02`） */
  coordinateType?: CoordinateSystem
  /** 目标厂商标识（用于推断默认坐标系与错误上下文，默认 `'amap'`） */
  vendor?: VendorId
}

export function defaultBrowserLocator(options: LocateOptions = {}): Promise<LocatorRawPosition> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return Promise.reject(
      new MapError('LOCATE_UNSUPPORTED', 'Geolocation API is not available in this environment'),
    )
  }
  return new Promise<LocatorRawPosition>((resolve, reject) => {
    let settled = false
    const signal = options.signal
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      if (signal) signal.removeEventListener('abort', onAbort)
      fn()
    }
    const onAbort = () => {
      finish(() => reject(createAbortError('Geolocation request was aborted')))
    }
    if (signal?.aborted) {
      onAbort()
      return
    }
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true })
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        finish(() =>
          resolve({
            lng: pos.coords.longitude,
            lat: pos.coords.latitude,
            accuracy: typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : undefined,
            coordinateType: 'wgs84',
          }),
        )
      },
      (geoErr) => {
        const codeMap: Record<number, MapErrorCode> = {
          1: 'LOCATE_PERMISSION_DENIED',
          2: 'LOCATE_UNAVAILABLE',
          3: 'LOCATE_TIMEOUT',
        }
        const code = codeMap[geoErr.code] ?? 'UNKNOWN'
        finish(() =>
          reject(
            new MapError(code, geoErr.message || 'Failed to determine current position', {
              cause: geoErr,
            }),
          ),
        )
      },
      {
        enableHighAccuracy: options.enableHighAccuracy ?? true,
        timeout: options.timeoutMs ?? DEFAULT_LOCATE_TIMEOUT_MS,
        maximumAge: options.maximumAge ?? 30_000,
      },
    )
  })
}

export async function runLocate(params: {
  locator?: Locator
  targetCrs: CoordinateSystem
  vendor?: string
  options?: LocateOptions
}): Promise<LocateResult> {
  const { locator, targetCrs, vendor, options = {} } = params
  if (options.signal?.aborted) {
    throw createAbortError('Locate request was aborted', vendor)
  }
  const locatorFn = locator ?? defaultBrowserLocator
  try {
    const raw = await locatorFn(options)
    if (options.signal?.aborted) {
      throw createAbortError('Locate request was aborted', vendor)
    }
    const sourceCrs = raw.coordinateType ?? 'wgs84'
    const [lng, lat] =
      sourceCrs === targetCrs
        ? [raw.lng, raw.lat]
        : transformTuple(raw.lng, raw.lat, sourceCrs, targetCrs)
    return {
      location: { lng, lat },
      lng,
      lat,
      coordinateType: targetCrs,
      accuracy: raw.accuracy,
    }
  } catch (err) {
    throw toMapError(err, 'UNKNOWN', err instanceof Error ? err.message : String(err), { vendor })
  }
}

export async function locatePosition(options: StandaloneLocateOptions = {}): Promise<LocateResult> {
  const vendor = options.vendor ?? 'amap'
  const targetCrs: CoordinateSystem =
    options.coordinateType ??
    DEFAULT_VENDOR_CRS[vendor as BuiltinVendorId] ??
    (vendor === 'google' ? 'wgs84' : 'gcj02')
  return runLocate({
    locator: options.locator,
    targetCrs,
    vendor,
    options,
  })
}
