/**
 * 四大厂商 JSAPI 内置客户端逆地理解析（Geocoder）统一实现。
 *
 * 能力边界（均直接复用已加载的地图 JSAPI，无需额外服务端 WebService Key，主包零静态行政区划字典）：
 * - amap   (AMap.Geocoder, extensions='all')：中国境内原生支持 address / name(AOI|POI) / province / city / 6 位实时 adcode / country('中国') / countryCode('CN')；海外无数据抛 MapError。
 * - qqmap  (TMap.service.Geocoder 若已挂载则读取原生 ad_info.adcode；否则走 qq.maps.Geocoder)：支持 address / name(nearPois) / province / city / country('中国') / countryCode('CN')；V2 原生无 adcode（默认返回 ''，可通过外部注入 `adcodeResolver` 或 `geocoder.handler` 补齐）。
 * - google (google.maps.Geocoder)：全球支持 address / name(POI|route) / province / city / country / countryCode(ISO-3166-1 alpha-2)；原生无中国 adcode（默认 ''，境内中文地址在外部注入 `adcodeResolver` 时可补齐）。
 * - bmapgl (BMapGL.Geocoder)：中国境内支持 address / name(surroundingPois) / province / city / country('中国') / countryCode('CN')；客户端 JSAPI 原生无 adcode（默认 ''，推荐生产环境通过 `geocoder.handler` 对接服务端 GIS 接口，或外部注入 `adcodeResolver` 兜底）。
 */
import { MapError } from '../../errors'
import type { VendorId } from '../../types'
import type { IGeocoder } from '../interface/ISearchService'
import { getVendorNamespace } from '../vendor-ns'
import { getVendorAdcodeResolver, type AdcodeResolver } from './adcode-resolver'
import type { CoordinateSystem } from './location'
import { toVendorNativeCoords } from './vendor-coord'

const DIRECT_MUNICIPALITY_PREFIXES = ['11', '12', '31', '50']
const DIRECT_MUNICIPALITY_NAMES = ['北京', '天津', '上海', '重庆']

function isDirectMunicipality(province?: string, adcode?: string): boolean {
  if (typeof adcode === 'string' && adcode.length >= 2) {
    if (DIRECT_MUNICIPALITY_PREFIXES.includes(adcode.slice(0, 2))) return true
  }
  if (typeof province === 'string' && province) {
    return DIRECT_MUNICIPALITY_NAMES.some((name) => province.startsWith(name))
  }
  return false
}

function cleanStr(val: unknown): string {
  if (typeof val === 'string') return val.trim()
  if (typeof val === 'number' && Number.isFinite(val)) return String(val)
  return ''
}

function resolveChineseCity(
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

function abortError(): Error {
  return typeof DOMException !== 'undefined'
    ? new DOMException('Geocoder request was aborted', 'AbortError')
    : new Error('[map-core] geocoder request was aborted')
}

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) return Promise.reject(abortError())
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError())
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

interface RawGeocoderPayload extends Partial<IGeocoder> {
  _district?: string
}

export function normalizeGeocoderOutput(
  data: Partial<IGeocoder> | undefined,
  lng: number,
  lat: number,
): IGeocoder {
  const address = cleanStr(data?.address)
  return {
    address,
    name: cleanStr(data?.name) || address,
    adcode: cleanStr(data?.adcode),
    country: cleanStr(data?.country),
    countryCode: cleanStr(data?.countryCode) || undefined,
    province: cleanStr(data?.province),
    city: cleanStr(data?.city),
    latitude: lat,
    longitude: lng,
  }
}

function isGreaterChinaCountry(country: string, countryCode?: string): boolean {
  return (
    countryCode === 'CN' ||
    countryCode === 'HK' ||
    countryCode === 'MO' ||
    countryCode === 'TW' ||
    country === '中国' ||
    country === 'China'
  )
}

function runAmapSdkGeocoder(nativeLng: number, nativeLat: number): Promise<RawGeocoderPayload> {
  const ns = getVendorNamespace('amap')
  if (!ns.Geocoder) {
    return Promise.reject(
      new MapError(
        '[map-core] amap Geocoder plugin is not loaded; ensure "Geocoder" is included in config.plugins',
      ),
    )
  }
  return new Promise((resolve, reject) => {
    const geocoder = new ns.Geocoder({ radius: 1000, extensions: 'all' })
    const target = ns.LngLat ? new ns.LngLat(nativeLng, nativeLat) : [nativeLng, nativeLat]
    geocoder.getAddress(target, (status: string, result: any) => {
      const regeo = result?.regeocode
      if (status === 'complete' && result?.info === 'OK' && regeo) {
        const comp = regeo.addressComponent ?? {}
        const province = cleanStr(comp.province)
        const district = cleanStr(comp.district)
        const adcode = cleanStr(comp.adcode)
        const city = resolveChineseCity(province, comp.city, district, adcode)
        const address = cleanStr(regeo.formattedAddress)
        const streetFull = `${cleanStr(comp.street)}${cleanStr(comp.streetNumber)}`
        const name =
          cleanStr(regeo.aois?.[0]?.name) ||
          cleanStr(regeo.pois?.[0]?.name) ||
          cleanStr(comp.building) ||
          cleanStr(comp.neighborhood) ||
          streetFull ||
          address
        const country = cleanStr(comp.country) || (province || adcode ? '中国' : '')
        const countryCode = country === '中国' ? 'CN' : undefined
        resolve({
          address,
          name,
          adcode,
          country,
          countryCode,
          province,
          city,
          _district: district,
        })
      } else {
        reject(
          new MapError(
            `[map-core] amap geocoder failed (status="${status}", info="${result?.info ?? 'UNKNOWN'}")`,
          ),
        )
      }
    })
  })
}

function parseTmapGeocoderDetail(res: any): RawGeocoderPayload {
  if (typeof res?.status === 'number' && res.status !== 0) {
    const msg = typeof res?.message === 'string' && res.message ? res.message : 'TMap.service.Geocoder error'
    if (res.status === 110 || res.status === 120 || res.status === 121 || /WebService|未被授权|key/i.test(msg)) {
      throw new MapError(
        `[map-core] qqmapgl TMap.service.Geocoder error (status=${res.status}: ${msg}). Enable "WebServiceAPI (域名白名单)" for this Key in Tencent LBS Console, or provide a custom geocoder handler.`,
      )
    }
    throw new MapError(`[map-core] qqmapgl geocoder failed (status=${res.status}: ${msg})`)
  }
  const detail = res?.result
  if (!detail) {
    throw new MapError('[map-core] TMap.service.Geocoder returned empty result')
  }
  const adInfo = detail.ad_info ?? {}
  const comp = detail.address_component ?? {}
  const province = cleanStr(adInfo.province ?? comp.province)
  const district = cleanStr(adInfo.district ?? comp.district)
  const address = cleanStr(detail.address)
  const adcode = cleanStr(adInfo.adcode)
  const city = resolveChineseCity(province, adInfo.city ?? comp.city, district, adcode)
  const streetFull = `${cleanStr(comp.street)}${cleanStr(comp.street_number)}`
  const name =
    cleanStr(detail.formatted_addresses?.recommend) ||
    cleanStr(detail.pois?.[0]?.title) ||
    streetFull ||
    address
  const country = cleanStr(adInfo.nation ?? comp.nation) || (province || adcode ? '中国' : '')
  const countryCode = country === '中国' ? 'CN' : undefined
  return {
    address,
    name,
    adcode,
    country,
    countryCode,
    province,
    city,
    _district: district,
  }
}

function runQqmapglSdkGeocoder(nativeLng: number, nativeLat: number): Promise<RawGeocoderPayload> {
  const ns = getVendorNamespace('qqmapgl')
  const GeocoderCtor = ns.service?.Geocoder
  const LatLngCtor = ns.LatLng
  if (!GeocoderCtor || !LatLngCtor) {
    return Promise.reject(
      new MapError(
        '[map-core] qqmapgl TMap.service.Geocoder is unavailable; ensure "service" library is loaded',
      ),
    )
  }
  const svc = new GeocoderCtor()
  return Promise.resolve(
    svc.getAddress({ location: new LatLngCtor(nativeLat, nativeLng) }),
  ).then(
    (res: any) => parseTmapGeocoderDetail(res),
    (rawErr: any) => {
      if (rawErr instanceof MapError) throw rawErr
      if (rawErr && typeof rawErr === 'object' && 'status' in rawErr) {
        return parseTmapGeocoderDetail(rawErr)
      }
      throw new MapError(
        `[map-core] qqmapgl geocoder failed${rawErr ? `: ${rawErr?.message ?? String(rawErr)}` : ''}`,
      )
    },
  )
}

function runQqmapV2Geocoder(nativeLng: number, nativeLat: number): Promise<RawGeocoderPayload> {
  const ns = getVendorNamespace('qqmap')
  if (!ns.Geocoder) {
    return Promise.reject(new MapError('[map-core] qqmap Geocoder is unavailable on qq.maps'))
  }
  return new Promise((resolve, reject) => {
    const geocoder = new ns.Geocoder({
      complete: (result: any) => {
        const detail = result?.detail
        if (detail && (detail.address || detail.addressComponents)) {
          const comp = detail.addressComponents ?? {}
          const province = cleanStr(comp.province)
          const district = cleanStr(comp.district)
          const rawCity = cleanStr(comp.city)
          const address = cleanStr(detail.address)
          const adcode = cleanStr(detail.ad_info?.adcode ?? comp.adcode)
          const city = resolveChineseCity(province, rawCity, district, adcode)
          const streetFull = `${cleanStr(comp.street)}${cleanStr(comp.streetNumber)}`
          const name =
            cleanStr(detail.nearPois?.[0]?.name) ||
            cleanStr(detail.formattedAddresses?.recommend) ||
            streetFull ||
            address
          const country = cleanStr(comp.country || comp.nation) || (province || adcode ? '中国' : '')
          const countryCode = country === '中国' ? 'CN' : undefined
          resolve({
            address,
            name,
            adcode,
            country,
            countryCode,
            province,
            city,
            _district: district,
          })
        } else {
          reject(new MapError('[map-core] qqmap geocoder returned empty detail'))
        }
      },
      error: (err: unknown) => {
        reject(new MapError(`[map-core] qqmap geocoder failed${err ? `: ${String(err)}` : ''}`))
      },
    })
    geocoder.getAddress(new ns.LatLng(nativeLat, nativeLng))
  })
}

function runQqmapSdkGeocoder(nativeLng: number, nativeLat: number): Promise<RawGeocoderPayload> {
  // 若同页已挂载腾讯 GL service 库（TMap.service.Geocoder），乐观尝试读取其官方实时 ad_info.adcode；
  // 若该 Key 未勾选 WebServiceAPI 域名白名单导致 TMap.service 失败，自动无感降级回 2D qq.maps.Geocoder，绝不污染 2D 模式。
  const tmap = (globalThis as Record<string, any>).TMap
  if (tmap?.service?.Geocoder && tmap?.LatLng) {
    const svc = new tmap.service.Geocoder()
    if (typeof svc.getAddress === 'function') {
      return Promise.resolve(
        svc.getAddress({ location: new tmap.LatLng(nativeLat, nativeLng) }),
      )
        .then((res: any) => parseTmapGeocoderDetail(res))
        .catch(() => runQqmapV2Geocoder(nativeLng, nativeLat))
    }
  }

  return runQqmapV2Geocoder(nativeLng, nativeLat)
}

function runGoogleSdkGeocoder(nativeLng: number, nativeLat: number): Promise<RawGeocoderPayload> {
  const ns = getVendorNamespace('google')
  if (!ns.Geocoder) {
    return Promise.reject(new MapError('[map-core] google.maps.Geocoder is unavailable'))
  }
  return new Promise((resolve, reject) => {
    const geocoder = new ns.Geocoder()
    const location = ns.LatLng
      ? new ns.LatLng(nativeLat, nativeLng)
      : { lat: nativeLat, lng: nativeLng }
    geocoder.geocode({ location }, (results: any[], status: string) => {
      if (status === 'OK' && Array.isArray(results) && results.length > 0) {
        const primary = results[0]
        const components: any[] = primary.address_components ?? []
        const findComp = (...types: string[]) =>
          components.find((c) => Array.isArray(c?.types) && types.some((t) => c.types.includes(t)))

        const countryComp = findComp('country')
        const provinceComp = findComp('administrative_area_level_1')
        const cityComp =
          findComp('locality') ??
          findComp('postal_town') ??
          findComp('administrative_area_level_2') ??
          findComp('sublocality_level_1', 'sublocality')
        const districtComp =
          findComp('sublocality_level_1', 'sublocality') ??
          findComp('administrative_area_level_3')
        const poiComp = findComp(
          'point_of_interest',
          'establishment',
          'premise',
          'natural_feature',
        )
        const routeComp = findComp('route')
        const streetNumComp = findComp('street_number')

        const poiResult = results.find(
          (r) =>
            Array.isArray(r?.types) &&
            r.types.some((t: string) =>
              ['point_of_interest', 'establishment', 'premise'].includes(t),
            ),
        )
        const poiResultHead = cleanStr(poiResult?.address_components?.[0]?.long_name)
        const routeFull = routeComp
          ? `${cleanStr(routeComp.long_name)}${streetNumComp ? ` ${cleanStr(streetNumComp.long_name)}` : ''}`
          : ''
        const address = cleanStr(primary.formatted_address)
        const firstSegment = address.split(/[,，]/)[0]?.trim() ?? ''
        const name =
          cleanStr(poiComp?.long_name) ||
          poiResultHead ||
          routeFull ||
          firstSegment ||
          address

        const province = cleanStr(provinceComp?.long_name)
        const city = cleanStr(cityComp?.long_name) || province
        const district = cleanStr(districtComp?.long_name)
        const country = cleanStr(countryComp?.long_name)
        const countryCode = cleanStr(countryComp?.short_name) || undefined

        resolve({
          address,
          name,
          adcode: '',
          country,
          countryCode,
          province,
          city,
          _district: district,
        })
      } else {
        reject(new MapError(`[map-core] google geocoder failed: ${status || 'UNKNOWN'}`))
      }
    })
  })
}

function runBmapglSdkGeocoder(nativeLng: number, nativeLat: number): Promise<RawGeocoderPayload> {
  const ns = getVendorNamespace('bmapgl')
  if (!ns.Geocoder) {
    return Promise.reject(new MapError('[map-core] BMapGL.Geocoder is unavailable'))
  }
  return new Promise((resolve, reject) => {
    const geocoder = new ns.Geocoder()
    geocoder.getLocation(new ns.Point(nativeLng, nativeLat), (res: any) => {
      const comp = res?.addressComponents ?? res?.content?.address_detail
      const detail = res?.content?.address_detail
      const address = cleanStr(res?.address)
      if (res && (address || comp)) {
        const province = cleanStr(comp?.province)
        const district = cleanStr(comp?.district)
        const rawCity = cleanStr(comp?.city)
        const adcode = cleanStr(detail?.adcode ?? comp?.adcode)
        const city = resolveChineseCity(province, rawCity, district, adcode)
        const streetFull = `${cleanStr(comp?.street)}${cleanStr(comp?.streetNumber ?? comp?.street_number)}`
        const name =
          cleanStr(res?.surroundingPois?.[0]?.title) ||
          cleanStr(res?.content?.poi_desc) ||
          streetFull ||
          address
        const country =
          cleanStr(detail?.country ?? comp?.country) || (province || adcode ? '中国' : '')
        const countryCode = country === '中国' ? 'CN' : undefined
        resolve({
          address,
          name,
          adcode,
          country,
          countryCode,
          province,
          city,
          _district: district,
        })
      } else {
        reject(new MapError('[map-core] bmapgl geocoder returned empty result'))
      }
    })
  })
}

export async function resolveMissingAdcodeIfConfigured(
  partial: RawGeocoderPayload | undefined,
  lng: number,
  lat: number,
  vendor: VendorId,
  overrideResolver?: AdcodeResolver,
): Promise<IGeocoder> {
  const base = normalizeGeocoderOutput(partial, lng, lat)
  if (base.adcode) return base

  const resolver = overrideResolver ?? getVendorAdcodeResolver(vendor)
  if (!resolver) return base

  if (!isGreaterChinaCountry(base.country, base.countryCode)) {
    return base
  }

  const resolved = await Promise.resolve(
    resolver({
      province: base.province,
      city: base.city,
      district: cleanStr(partial?._district),
      address: base.address,
      lng,
      lat,
      vendor,
    }),
  )
  return {
    ...base,
    adcode: cleanStr(resolved),
  }
}

export async function runSdkGeocoder(
  vendor: VendorId,
  lng: number,
  lat: number,
  options?: {
    signal?: AbortSignal
    coordinateType?: CoordinateSystem
    adcodeResolver?: AdcodeResolver
  },
): Promise<IGeocoder> {
  const [nativeLng, nativeLat] = toVendorNativeCoords(
    vendor,
    lng,
    lat,
    options?.coordinateType,
  )
  const rawPromise =
    vendor === 'amap'
      ? runAmapSdkGeocoder(nativeLng, nativeLat)
      : vendor === 'qqmap'
        ? runQqmapSdkGeocoder(nativeLng, nativeLat)
        : vendor === 'qqmapgl'
          ? runQqmapglSdkGeocoder(nativeLng, nativeLat)
          : vendor === 'google'
            ? runGoogleSdkGeocoder(nativeLng, nativeLat)
            : runBmapglSdkGeocoder(nativeLng, nativeLat)

  const partial = await withAbort(rawPromise, options?.signal)
  return resolveMissingAdcodeIfConfigured(partial, lng, lat, vendor, options?.adcodeResolver)
}
