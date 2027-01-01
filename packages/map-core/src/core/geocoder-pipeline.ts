/**
 * 统一逆地理解析管线（MapInstance.reverseGeocode 与 MapServices.reverseGeocode 100% 同源）。
 *
 * 优先级：
 *   1. `geocoder.handler`（企业服务端 GIS 网关接管，透传 AbortSignal）
 *   2. `serviceDriver.reverseGeocode`（默认开启，除非显式设 `sdk: false`）
 *
 * 若返回结果缺失 `adcode` 且当前实例配置了 `adcodeResolver` 且位于大中华区，自动补齐。
 * 返回的 `location` 始终保持调用方传入的外部坐标值（零厂商偏移误差）。
 */
import type { AdcodeResolver } from './adcode-resolver'
import { CoordCodec } from './coord-codec'
import { createAbortError, MapError, toMapError } from './errors'
import { normalizeLngLat, type LngLat, type LngLatInput } from './geo'
import type {
  GeocodeResult,
  GeocoderConfig,
  GeocoderHandler,
  GeocoderObjectConfig,
  VendorId,
} from './types'
import type { RawGeocodeResult, ServiceDriver } from '../driver/types'

const DIRECT_MUNICIPALITY_PREFIXES = ['11', '12', '31', '50']
const DIRECT_MUNICIPALITY_NAMES = ['北京', '天津', '上海', '重庆']

export function cleanStr(val: unknown): string {
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  return ''
}

export function isDirectMunicipality(province?: string, adcode?: string): boolean {
  if (typeof adcode === 'string' && adcode.length >= 2) {
    if (DIRECT_MUNICIPALITY_PREFIXES.includes(adcode.slice(0, 2))) return true
  }
  if (typeof province === 'string' && province) {
    return DIRECT_MUNICIPALITY_NAMES.some((name) => province.startsWith(name))
  }
  return false
}

export function resolveChineseCity(
  province: string,
  rawCity: unknown,
  district: string,
  adcode?: string,
): string {
  const city = cleanStr(rawCity)
  if (city) return city
  if (isDirectMunicipality(province, adcode)) return province
  return district || province
}

export function isGreaterChinaCountry(country: string, countryCode?: string): boolean {
  return (
    countryCode === 'CN' ||
    countryCode === 'HK' ||
    countryCode === 'MO' ||
    countryCode === 'TW' ||
    country === '中国' ||
    country === 'China'
  )
}

export function withAbortSignal<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  vendor?: string,
): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(createAbortError('Request was aborted', vendor))
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(createAbortError('Request was aborted', vendor))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort)
        resolve(val)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      },
    )
  })
}

export function normalizeGeocoderConfig(
  config?: GeocoderConfig,
  instanceAdcodeResolver?: AdcodeResolver,
): GeocoderObjectConfig {
  if (typeof config === 'function') {
    return {
      handler: config,
      sdk: true,
      adcodeResolver: instanceAdcodeResolver,
    }
  }
  return {
    handler: config?.handler,
    sdk: config?.sdk,
    adcodeResolver: config?.adcodeResolver ?? instanceAdcodeResolver,
  }
}

export function normalizeGeocodeResult(
  raw: RawGeocodeResult | undefined,
  externalPos: LngLat,
): GeocodeResult {
  const address = cleanStr(raw?.address)
  return {
    address,
    name: cleanStr(raw?.name) || address,
    location: { lng: externalPos.lng, lat: externalPos.lat },
    country: cleanStr(raw?.country),
    countryCode: cleanStr(raw?.countryCode) || undefined,
    province: cleanStr(raw?.province),
    city: cleanStr(raw?.city),
    district: cleanStr(raw?.district),
    adcode: cleanStr(raw?.adcode),
  }
}

async function applyAdcodeResolver(
  base: GeocodeResult,
  vendor: string,
  resolver?: AdcodeResolver,
): Promise<GeocodeResult> {
  if (base.adcode || !resolver) return base
  if ((base.country || base.countryCode) && !isGreaterChinaCountry(base.country, base.countryCode)) return base
  const resolved = await Promise.resolve(
    resolver({
      province: base.province,
      city: base.city,
      district: base.district,
      address: base.address,
      lng: base.location.lng,
      lat: base.location.lat,
      vendor,
    }),
  )
  const code = cleanStr(resolved)
  return code ? { ...base, adcode: code } : base
}

export async function executeReverseGeocode(params: {
  externalPos: LngLat
  vendor: string
  codec: CoordCodec
  config: GeocoderObjectConfig
  serviceDriver?: ServiceDriver
  signal?: AbortSignal
}): Promise<GeocodeResult> {
  const { externalPos, vendor, codec, config, serviceDriver } = params
  const effectiveSignal = params.signal ?? new AbortController().signal
  if (effectiveSignal.aborted) {
    throw createAbortError('Geocoder request was aborted', vendor)
  }

  if (config.handler) {
    try {
      const raw = await withAbortSignal(
        Promise.resolve(config.handler(externalPos, { signal: effectiveSignal, vendor })),
        effectiveSignal,
        vendor,
      )
      const base = normalizeGeocodeResult(raw, externalPos)
      return await applyAdcodeResolver(base, vendor, config.adcodeResolver)
    } catch (err) {
      throw toMapError(err, 'GEOCODE_FAILED', `[map-core] geocoder handler failed for "${vendor}"`, {
        vendor,
      })
    }
  }

  if (config.sdk === false) {
    throw new MapError(
      'CONFIG_INVALID',
      'geocoder is disabled (`geocoder.sdk: false`) and no `geocoder.handler` was provided',
      { vendor },
    )
  }

  if (!serviceDriver?.reverseGeocode) {
    throw new MapError(
      'UNSUPPORTED_CAPABILITY',
      `provider "${vendor}" does not implement reverseGeocode`,
      { vendor },
    )
  }

  const nativePos = codec.toNative(externalPos)
  try {
    const raw = await withAbortSignal(
      serviceDriver.reverseGeocode(nativePos, { signal: effectiveSignal }),
      effectiveSignal,
      vendor,
    )
    const base = normalizeGeocodeResult(raw, externalPos)
    return await applyAdcodeResolver(base, vendor, config.adcodeResolver)
  } catch (err) {
    throw toMapError(err, 'GEOCODE_FAILED', `[map-core] reverseGeocode failed for "${vendor}"`, {
      vendor,
    })
  }
}

export interface StandaloneReverseGeocodeOptions {
  /** 自定义逆地理解析函数（例如企业服务端 GIS 网关） */
  handler: GeocoderHandler
  /** 目标厂商标识（用于错误上下文与 adcodeResolver 传入参数，默认 `'amap'`） */
  vendor?: VendorId
  /** 实例级 6 位 adcode 解析补齐器（大中华区且缺失 adcode 时触发） */
  adcodeResolver?: AdcodeResolver
  /** 取消请求的 AbortSignal */
  signal?: AbortSignal
}

export async function reverseGeocode(
  position: LngLatInput,
  options: StandaloneReverseGeocodeOptions,
): Promise<GeocodeResult> {
  if (!options || typeof options.handler !== 'function') {
    throw new MapError('CONFIG_INVALID', 'reverseGeocode() requires a valid handler function')
  }
  const vendor = options.vendor ?? 'amap'
  const externalPos = normalizeLngLat(position)
  const codec = new CoordCodec('gcj02', 'gcj02', vendor)
  return executeReverseGeocode({
    externalPos,
    vendor,
    codec,
    config: {
      handler: options.handler,
      sdk: false,
      adcodeResolver: options.adcodeResolver,
    },
    signal: options.signal,
  })
}
