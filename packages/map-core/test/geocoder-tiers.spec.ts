import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import AmapSearchService from '../src/map/amap/SearchService'
import QqmapSearchService from '../src/map/qqmap/SearchService'
import QqmapglSearchService from '../src/map/qqmapgl/SearchService'
import GoogleSearchService from '../src/map/google/SearchService'
import BmapglSearchService from '../src/map/bmapgl/SearchService'
import AmapMap from '../src/map/amap/Map'
import AmapLngLat from '../src/map/amap/LngLat'
import { createAdcodeResolver, resetVendorAdcodeResolvers } from '../src/map/base/adcode-resolver'
import { resetVendorCoordinateTypes } from '../src/map/base/vendor-coord'
import { setVendorNamespace, clearVendorNamespaces } from '../src/map/vendor-ns'
import { MapConfigError, MapError } from '../src/errors'

describe('geocoder two-tier strategy (handler + 4-vendor built-in JSAPI Geocoder + pluggable adcodeResolver)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    clearVendorNamespaces()
    resetVendorCoordinateTypes()
    resetVendorAdcodeResolvers()
    delete (globalThis as Record<string, unknown>).TMap
    vi.useRealTimers()
  })

  it('tier 1: handler takes precedence, receives AbortSignal, and normalizes coordinates', async () => {
    setVendorNamespace('amap', { AutoComplete: class {} })
    let receivedSignal: AbortSignal | undefined
    const service = new AmapSearchService({
      geocoder: {
        handler: async (_lng, _lat, ctx) => {
          receivedSignal = ctx.signal
          return { address: 'handler-address', name: 'handler-poi', city: '北京市', adcode: '110101' }
        },
      },
    })
    const ac = new AbortController()
    const result = await service.geocoder(116.1, 39.1, { signal: ac.signal })
    expect(receivedSignal).toBe(ac.signal)
    expect(result.address).toBe('handler-address')
    expect(result.name).toBe('handler-poi')
    expect(result.longitude).toBe(116.1)
    expect(result.latitude).toBe(39.1)
  })

  it('rejects with MapConfigError only when sdk: false and no handler is provided', async () => {
    setVendorNamespace('amap', {})
    const service = new AmapSearchService({ geocoder: { sdk: false } })
    await expect(service.geocoder(116, 39)).rejects.toBeInstanceOf(MapConfigError)
  })

  it('amap built-in JSAPI Geocoder: resolves municipality without duplicate prefix, extracts AOI/POI name, coalesces debounced calls, and supports bd09 coordinateType', async () => {
    let receivedTarget: any
    const getAddressSpy = vi.fn((pt: any, cb: (...args: any[]) => void) => {
      receivedTarget = pt
      cb('complete', {
        info: 'OK',
        regeocode: {
          formattedAddress: '北京市东城区东华门街道天安门广场',
          aois: [{ name: '天安门广场' }],
          addressComponent: {
            province: '北京市',
            city: [],
            district: '东城区',
            adcode: '110101',
            street: '东长安街',
            streetNumber: '1号',
          },
        },
      })
    })
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {
        on() {}
        off() {}
      },
      Geocoder: class {
        constructor(public opts: any) {}
        getAddress = getAddressSpy
      },
    })

    const service = new AmapSearchService()
    const p1 = service.geocoder(116.397428, 39.90923)
    const p2 = service.geocoder(116.397428, 39.90923)
    await vi.advanceTimersByTimeAsync(250)
    const [r1, r2] = await Promise.all([p1, p2])

    expect(getAddressSpy).toHaveBeenCalledTimes(1)
    expect(r1).toEqual(r2)
    expect(r1.address).toBe('北京市东城区东华门街道天安门广场')
    expect(r1.address).not.toContain('北京市北京市')
    expect(r1.name).toBe('天安门广场')
    expect(r1.city).toBe('北京市')
    expect(r1.adcode).toBe('110101')
    expect(r1.country).toBe('中国')
    expect(r1.countryCode).toBe('CN')

    const map = new AmapMap({})
    const mapGeo = await map.geocoder(new AmapLngLat(116.397428, 39.90923))
    expect(mapGeo).toEqual(r1)

    // amap in bd09 coordinateType mode converts bd09 -> gcj02 before calling AMap.Geocoder
    const bdAmapService = new AmapSearchService({ geocoderDebounceMs: 0, coordinateType: 'bd09' })
    const bdRes = await bdAmapService.geocoder(116.404, 39.915)
    expect(bdRes.longitude).toBe(116.404)
    expect(receivedTarget.lng).toBeLessThan(116.404)
  })

  it('amap built-in JSAPI Geocoder: falls back to district for provincial county-level cities (e.g. 济源市) and rejects on NO_DATA', async () => {
    let shouldFail = false
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
      },
      Geocoder: class {
        getAddress(_pt: any, cb: (...args: any[]) => void) {
          if (shouldFail) {
            cb('no_data', { info: 'NO_DATA' })
            return
          }
          cb('complete', {
            info: 'OK',
            regeocode: {
              formattedAddress: '河南省济源市沁园街道黄河大道',
              pois: [{ name: '济源市政府' }],
              addressComponent: {
                province: '河南省',
                city: '',
                district: '济源市',
                adcode: '419001',
              },
            },
          })
        }
      },
    })

    const service = new AmapSearchService({ geocoderDebounceMs: 0 })
    const jiyuan = await service.geocoder(112.6019, 35.0672)
    expect(jiyuan.city).toBe('济源市')
    expect(jiyuan.name).toBe('济源市政府')
    expect(jiyuan.adcode).toBe('419001')

    shouldFail = true
    await expect(service.geocoder(140.0, 20.0)).rejects.toBeInstanceOf(MapError)
  })

  it('qqmap built-in JSAPI Geocoder: returns empty adcode by default, fills 6-digit adcode when adcodeResolver is injected, and rejects on error', async () => {
    let triggerError = false
    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
      },
      Geocoder: class {
        private opts: any
        constructor(opts: any) { this.opts = opts }
        getAddress() {
          if (triggerError) {
            this.opts.error('ERROR_SERVER')
            return
          }
          this.opts.complete({
            detail: {
              address: '上海市黄浦区人民大道200号',
              nearPois: [{ name: '上海博物馆' }],
              addressComponents: {
                country: '中国',
                province: '上海市',
                city: '上海市',
                district: '黄浦区',
              },
            },
          })
        }
      },
    })

    // Default without adcodeResolver: honestly returns '' (zero built-in stale dictionary)
    const rawService = new QqmapSearchService({ geocoderDebounceMs: 0 })
    const rawRes = await rawService.geocoder(121.4737, 31.2304)
    expect(rawRes.name).toBe('上海博物馆')
    expect(rawRes.address).toBe('上海市黄浦区人民大道200号')
    expect(rawRes.countryCode).toBe('CN')
    expect(rawRes.adcode).toBe('')

    // Injected adcodeResolver fills 6-digit adcode
    const injectedService = new QqmapSearchService({
      geocoderDebounceMs: 0,
      geocoder: {
        adcodeResolver: createAdcodeResolver([
          {
            value: '310000',
            label: '上海市',
            children: [{ value: '310101', label: '黄浦区' }],
          },
        ]),
      },
    })
    const filledRes = await injectedService.geocoder(121.4737, 31.2304)
    expect(filledRes.adcode).toBe('310101')

    triggerError = true
    await expect(rawService.geocoder(140, 20)).rejects.toBeInstanceOf(MapError)
  })

  it('google built-in JSAPI Geocoder: parses global address_components + ISO countryCode, and supports optional adcodeResolver in China', async () => {
    let mode: 'tokyo' | 'shanghai' | 'fail' = 'tokyo'
    setVendorNamespace('google', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
      },
      Geocoder: class {
        geocode(_req: any, cb: (...args: any[]) => void) {
          if (mode === 'fail') {
            cb([], 'ZERO_RESULTS')
            return
          }
          if (mode === 'shanghai') {
            cb(
              [
                {
                  formatted_address: '中国上海市黄浦区人民大道200号',
                  address_components: [
                    { long_name: '人民广场', short_name: '人民广场', types: ['point_of_interest'] },
                    { long_name: '黄浦区', short_name: '黄浦区', types: ['sublocality_level_1', 'sublocality'] },
                    { long_name: '上海市', short_name: '上海市', types: ['locality', 'administrative_area_level_1'] },
                    { long_name: '中国', short_name: 'CN', types: ['country'] },
                  ],
                },
              ],
              'OK',
            )
            return
          }
          cb(
            [
              {
                formatted_address: '4-chōme-2-8 Shibakōen, Minato City, Tokyo 105-0011, Japan',
                address_components: [
                  { long_name: 'Tokyo Tower', short_name: 'Tokyo Tower', types: ['point_of_interest', 'establishment'] },
                  { long_name: 'Minato City', short_name: 'Minato', types: ['locality', 'political'] },
                  { long_name: 'Tokyo', short_name: 'Tokyo', types: ['administrative_area_level_1', 'political'] },
                  { long_name: 'Japan', short_name: 'JP', types: ['country', 'political'] },
                ],
              },
            ],
            'OK',
          )
        }
      },
    })

    const service = new GoogleSearchService({
      geocoderDebounceMs: 0,
      geocoder: {
        adcodeResolver: createAdcodeResolver([
          { value: '310000', label: '上海市', children: [{ value: '310101', label: '黄浦区' }] },
        ]),
      },
    })
    const res = await service.geocoder(139.7454, 35.6585)
    expect(res.name).toBe('Tokyo Tower')
    expect(res.city).toBe('Minato City')
    expect(res.province).toBe('Tokyo')
    expect(res.country).toBe('Japan')
    expect(res.countryCode).toBe('JP')
    expect(res.adcode).toBe('') // Overseas skips adcodeResolver

    mode = 'shanghai'
    const cnRes = await service.geocoder(121.4737, 31.2304)
    expect(cnRes.countryCode).toBe('CN')
    expect(cnRes.adcode).toBe('310101')

    mode = 'fail'
    await expect(service.geocoder(140, 20)).rejects.toBeInstanceOf(MapError)
  })

  it('bmapgl built-in JSAPI Geocoder: extracts surroundingPois, supports injected adcodeResolver, supports gcj02/bd09 coordinateType, and rejects on null result', async () => {
    let receivedPt: any
    let returnNull = false
    setVendorNamespace('bmapgl', {
      Point: class {
        constructor(public lng: number, public lat: number) {}
      },
      Geocoder: class {
        getLocation(pt: any, cb: (...args: any[]) => void) {
          receivedPt = pt
          if (returnNull) {
            cb(null)
            return
          }
          cb({
            address: '北京市海淀区颐和园路5号',
            addressComponents: { province: '北京市', city: '北京市', district: '海淀区' },
            surroundingPois: [{ title: '北京大学' }],
          })
        }
      },
    })

    const gcjService = new BmapglSearchService({
      geocoderDebounceMs: 0,
      coordinateType: 'gcj02',
      geocoder: {
        adcodeResolver: createAdcodeResolver([
          { value: '110000', label: '北京市', children: [{ value: '110108', label: '海淀区' }] },
        ]),
      },
    })
    const res = await gcjService.geocoder(116.31, 39.992)
    expect(res.name).toBe('北京大学')
    expect(res.adcode).toBe('110108')
    expect(res.longitude).toBe(116.31)
    expect(receivedPt.lng).toBeGreaterThan(116.31)

    const bdService = new BmapglSearchService({ geocoderDebounceMs: 0, coordinateType: 'bd09' })
    await bdService.geocoder(116.316, 39.998)
    expect(receivedPt.lng).toBe(116.316)

    returnNull = true
    await expect(bdService.geocoder(0, 0)).rejects.toBeInstanceOf(MapError)
  })

  it('search is debounced, cancels pending search on empty keyword, and supports per-call callback', async () => {
    const searchFn = vi.fn()
    setVendorNamespace('amap', {
      AutoComplete: class {
        search = searchFn
      },
    })
    const complete = vi.fn()
    const perCall = vi.fn()
    const service = new AmapSearchService({ complete })
    service.search('人民')
    service.search('')
    await vi.advanceTimersByTimeAsync(250)
    expect(searchFn).not.toHaveBeenCalled()

    service.search('人民广场', perCall)
    await vi.advanceTimersByTimeAsync(250)
    expect(searchFn).toHaveBeenCalledTimes(1)
    const passedCb = searchFn.mock.calls[0][1]
    passedCb('complete', {
      tips: [{ name: '人民广场', address: '黄浦区', location: { lng: 121.47, lat: 31.23 } }],
    })
    expect(perCall).toHaveBeenCalledTimes(1)
    expect(complete).not.toHaveBeenCalled()
  })

  it('qqmapgl built-in TMap.service: returns native 6-digit adcode for Geocoder & Suggestion, and reports clear WebServiceAPI message on status 110/121', async () => {
    let geocoderStatus = 0
    let suggestionStatus = 0
    setVendorNamespace('qqmapgl', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      service: {
        Geocoder: class {
          async getAddress() {
            if (geocoderStatus !== 0) {
              return { status: geocoderStatus, message: '此key未开启WebServiceAPI功能' }
            }
            return {
              status: 0,
              result: {
                address: '上海市黄浦区人民大道200号',
                formatted_addresses: { recommend: '黄浦区人民广场' },
                ad_info: {
                  nation: '中国',
                  province: '上海市',
                  city: '上海市',
                  district: '黄浦区',
                  adcode: '310101',
                },
              },
            }
          }
        },
        Suggestion: class {
          async getSuggestions() {
            if (suggestionStatus !== 0) {
              return { status: suggestionStatus, message: '请求来源未被授权' }
            }
            return {
              status: 0,
              data: [
                {
                  title: '上海博物馆',
                  address: '上海市黄浦区人民大道201号',
                  province: '上海市',
                  city: '上海市',
                  adcode: 310101,
                  location: { lat: 31.2288, lng: 121.4754 },
                },
              ],
            }
          }
        },
      },
    })

    const onError = vi.fn()
    const service = new QqmapglSearchService({
      geocoderDebounceMs: 0,
      searchDebounceMs: 0,
      error: onError,
    })

    const geo = await service.geocoder(121.4737, 31.2304)
    expect(geo.adcode).toBe('310101')
    expect(geo.name).toBe('黄浦区人民广场')
    expect(geo.city).toBe('上海市')
    expect(geo.countryCode).toBe('CN')

    const onComplete = vi.fn()
    service.search('上海博物馆', onComplete)
    await vi.advanceTimersByTimeAsync(10)
    expect(onComplete).toHaveBeenCalledTimes(1)
    const [res, status] = onComplete.mock.calls[0]
    expect(status).toBe('success')
    expect(res.list[0]).toMatchObject({
      name: '上海博物馆',
      adcode: '310101',
      city: '上海市',
      longitude: 121.4754,
      latitude: 31.2288,
    })

    // Simulate missing WebServiceAPI checkbox in Tencent Console
    geocoderStatus = 121
    await expect(service.geocoder(121.47, 31.23)).rejects.toThrow(/WebServiceAPI/)

    suggestionStatus = 110
    const onFailComplete = vi.fn()
    service.search('外滩', onFailComplete)
    await vi.advanceTimersByTimeAsync(10)
    expect(onError).toHaveBeenCalledTimes(1)
    expect(String(onError.mock.calls[0][0])).toContain('WebServiceAPI')
    expect(onFailComplete).toHaveBeenCalledWith(expect.anything(), 'error')

    // Coexistence regression: when globalThis.TMap.service.Geocoder is mounted but rejects with status=121,
    // 2D qqmap geocoder must seamlessly fall back to qq.maps.Geocoder instead of failing!
    const g = globalThis as any
    g.TMap = {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
      },
      service: {
        Geocoder: class {
          async getAddress() {
            return { status: 121, message: '此key未开启WebServiceAPI功能' }
          }
        },
      },
    }
    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
      },
      Geocoder: class {
        constructor(private opts: any) {}
        getAddress() {
          this.opts.complete({
            detail: {
              address: '上海市黄浦区人民大道200号',
              addressComponents: { province: '上海市', city: '上海市', district: '黄浦区' },
            },
          })
        }
      },
    })
    try {
      const qq2dService = new QqmapSearchService({ geocoderDebounceMs: 0 })
      const fallbackRes = await qq2dService.geocoder(121.4737, 31.2304)
      expect(fallbackRes.address).toBe('上海市黄浦区人民大道200号')
      expect(fallbackRes.city).toBe('上海市')
    } finally {
      delete g.TMap
    }
  })
})
