import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import SearchService from '../src/map/amap/SearchService'
import type { RequestAdapter } from '../src/request/adapter'
import { setVendorNamespace, clearVendorNamespaces } from '../src/map/vendor-ns'
import { MapConfigError } from '../src/errors'

function setupFakeAmapNamespace() {
  setVendorNamespace('amap', {
    AutoComplete: class {
      search = vi.fn()
      setPageCapacity = vi.fn()
      setPageIndex = vi.fn()
    },
  })
}

function makeRecorderAdapter(body: any) {
  const calls: Array<{ method: string; url: string; params: any }> = []
  const adapter: RequestAdapter = {
    get: async (url, options) => {
      calls.push({ method: 'get', url, params: options?.params })
      return body
    },
    post: async (url, options) => {
      calls.push({ method: 'post', url, params: options?.params })
      return body
    },
  }
  return { adapter, calls }
}

describe('geocoder three-tier strategy (amap SearchService)', () => {
  beforeEach(() => {
    setupFakeAmapNamespace()
    vi.useFakeTimers()
  })
  afterEach(() => {
    clearVendorNamespaces()
    vi.useRealTimers()
  })

  it('rejects with MapConfigError when no tier is configured', async () => {
    const service = new SearchService()
    await expect(service.geocoder(116, 39)).rejects.toBeInstanceOf(MapConfigError)
  })

  it('tier 1: handler takes precedence and returns immediately (no debounce)', async () => {
    const service = new SearchService({
      geocoder: {
        handler: async () => ({ address: 'handler-address', city: '北京' }),
        endpoint: '/should-not-be-called',
      },
    })
    const promise = service.geocoder(116.1, 39.1)
    const result = await promise
    expect(result.address).toBe('handler-address')
    expect(result.city).toBe('北京')
    // 经纬度以调用方原始值为准
    expect(result.longitude).toBe(116.1)
    expect(result.latitude).toBe(39.1)
  })

  it('tier 2: endpoint goes through request adapter with location params', async () => {
    const { adapter, calls } = makeRecorderAdapter({
      data: { address: 'ep-address', poi: 'ep-name', area_code: '110101', city: '北京市' },
    })
    const service = new SearchService({ request: adapter, geocoder: { endpoint: '/api/map/rgeo' } })
    const pending = service.geocoder(116.2, 39.2)
    await vi.advanceTimersByTimeAsync(250)
    const result = await pending
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('/api/map/rgeo')
    expect(calls[0].params.location).toBe('39.2,116.2')
    expect(result.address).toBe('ep-address')
    expect(result.name).toBe('ep-name')
    expect(result.adcode).toBe('110101')
  })

  it('tier 2: coalesces concurrent calls into one request and shares the result', async () => {
    const { adapter, calls } = makeRecorderAdapter({ data: { address: 'shared' } })
    const service = new SearchService({ request: adapter, geocoder: { endpoint: '/api/map/rgeo' } })
    const p1 = service.geocoder(116, 39)
    const p2 = service.geocoder(116, 39)
    await vi.advanceTimersByTimeAsync(250)
    expect(await p1).toEqual(await p2)
    expect(calls).toHaveLength(1)
  })

  it('tier 2: throws MapConfigError when request adapter is missing', async () => {
    const service = new SearchService({ geocoder: { endpoint: '/api/map/rgeo' } })
    // 先挂断言再推进时钟，避免 reject 发生在 handler 挂接前造成 unhandledRejection
    const assertion = expect(service.geocoder(116, 39)).rejects.toBeInstanceOf(MapConfigError)
    await vi.advanceTimersByTimeAsync(250)
    await assertion
  })

  it('tier 3: vendorDirect builds amap REST request and maps regeo response', async () => {
    const { adapter, calls } = makeRecorderAdapter({
      infocode: '10000',
      regeocode: {
        addressComponent: {
          province: '北京市',
          city: '',
          district: '东城区',
          adcode: '110101',
          streetNumber: { street: '长安街', number: '1号' },
        },
      },
    })
    const service = new SearchService({
      request: adapter,
      geocoder: { vendorDirect: { key: 'web-key' } },
    })
    const pending = service.geocoder(116.3, 39.3)
    await vi.advanceTimersByTimeAsync(250)
    const result = await pending
    expect(calls[0].url).toBe('https://restapi.amap.com/v3/geocode/regeo')
    expect(calls[0].params.key).toBe('web-key')
    expect(calls[0].params.location).toBe('116.3,39.3')
    // 直辖市 city 为空时回退到省
    expect(result.city).toBe('北京市')
    expect(result.address).toContain('长安街')
  })

  it('search is debounced, cancels pending search on empty keyword, and supports per-call callback', async () => {
    const complete = vi.fn()
    const perCall = vi.fn()
    const service = new SearchService({ complete })
    service.search('人民')
    service.search('')
    await vi.advanceTimersByTimeAsync(250)
    expect((service as any).self.search).not.toHaveBeenCalled()

    service.search('人民广场', perCall)
    await vi.advanceTimersByTimeAsync(250)
    expect((service as any).self.search).toHaveBeenCalledTimes(1)
    const passedCb = (service as any).self.search.mock.calls[0][1]
    passedCb('complete', {
      tips: [{ name: '人民广场', address: '黄浦区', location: { lng: 121.47, lat: 31.23 } }],
    })
    expect(perCall).toHaveBeenCalledTimes(1)
    expect(complete).not.toHaveBeenCalled()
  })
})
