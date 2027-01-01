import { afterEach, describe, expect, it, vi } from 'vitest'
import { isMapError, locatePosition, reverseGeocode, transformTuple } from '../src'

describe('standalone locatePosition & reverseGeocode helpers', () => {
  const originalNavigator = globalThis.navigator

  afterEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      configurable: true,
      writable: true,
    })
  })

  function mockGeolocation(lng: number, lat: number, accuracy = 12) {
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        geolocation: {
          getCurrentPosition: (ok: PositionCallback) => {
            ok({
              coords: { longitude: lng, latitude: lat, accuracy },
              timestamp: Date.now(),
            } as GeolocationPosition)
          },
        },
      },
      configurable: true,
      writable: true,
    })
  }

  it('converts browser WGS-84 coordinates per vendor default or explicit coordinateType', async () => {
    mockGeolocation(116.4, 39.9, 15)

    const amap = await locatePosition({ vendor: 'amap' })
    const [expectedGcjLng, expectedGcjLat] = transformTuple(116.4, 39.9, 'wgs84', 'gcj02')
    expect(amap.coordinateType).toBe('gcj02')
    expect(amap.lng).toBeCloseTo(expectedGcjLng, 6)
    expect(amap.lat).toBeCloseTo(expectedGcjLat, 6)
    expect(amap.accuracy).toBe(15)

    const google = await locatePosition({ vendor: 'google' })
    expect(google.coordinateType).toBe('wgs84')
    expect(google.location).toEqual({ lng: 116.4, lat: 39.9 })

    const bd09 = await locatePosition({ vendor: 'bmapgl', coordinateType: 'bd09' })
    const [expectedBdLng, expectedBdLat] = transformTuple(116.4, 39.9, 'wgs84', 'bd09')
    expect(bd09.coordinateType).toBe('bd09')
    expect(bd09.lng).toBeCloseTo(expectedBdLng, 6)
    expect(bd09.lat).toBeCloseTo(expectedBdLat, 6)
  })

  it('passes through custom locator results already in target CRS without double conversion', async () => {
    const result = await locatePosition({
      vendor: 'amap',
      locator: async () => ({ lng: 121.47, lat: 31.23, coordinateType: 'gcj02', accuracy: 5 }),
    })
    expect(result).toEqual({
      location: { lng: 121.47, lat: 31.23 },
      lng: 121.47,
      lat: 31.23,
      coordinateType: 'gcj02',
      accuracy: 5,
    })
  })

  it('rejects aborted signal and missing geolocation with MapError', async () => {
    const ac = new AbortController()
    ac.abort()
    await expect(locatePosition({ signal: ac.signal })).rejects.toSatisfy((err: unknown) =>
      isMapError(err, 'ABORTED'),
    )

    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true,
    })
    await expect(locatePosition()).rejects.toSatisfy((err: unknown) =>
      isMapError(err, 'LOCATE_UNSUPPORTED'),
    )
  })

  it('runs reverseGeocode handler and fills missing adcode for Greater China or omitted country', async () => {
    const resolver = vi.fn().mockResolvedValue('110108')
    const handler = vi.fn().mockResolvedValue({
      address: '中关村大街1号',
      province: '北京市',
      city: '北京市',
      district: '海淀区',
    })

    const result = await reverseGeocode([116.3168, 39.9834], {
      vendor: 'qqmapgl',
      handler,
      adcodeResolver: resolver,
    })

    expect(handler).toHaveBeenCalledWith(
      { lng: 116.3168, lat: 39.9834 },
      expect.objectContaining({ vendor: 'qqmapgl', signal: expect.any(AbortSignal) }),
    )
    expect(resolver).toHaveBeenCalledWith(
      expect.objectContaining({
        province: '北京市',
        district: '海淀区',
        vendor: 'qqmapgl',
      }),
    )
    expect(result.adcode).toBe('110108')
    expect(result.name).toBe('中关村大街1号')
    expect(result.location).toEqual({ lng: 116.3168, lat: 39.9834 })

    const resolverCn = vi.fn().mockResolvedValue('310115')
    const cnResult = await reverseGeocode(
      { lng: 121.5, lat: 31.2 },
      {
        handler: async () => ({ address: '浦东', countryCode: 'CN', province: '上海市' }),
        adcodeResolver: resolverCn,
      },
    )
    expect(resolverCn).toHaveBeenCalledTimes(1)
    expect(cnResult.adcode).toBe('310115')
  })

  it('skips adcodeResolver outside Greater China and rejects aborted signals', async () => {
    const resolver = vi.fn().mockResolvedValue('000000')
    const res = await reverseGeocode([-122.4194, 37.7749], {
      vendor: 'google',
      handler: async () => ({ address: 'San Francisco', countryCode: 'US' }),
      adcodeResolver: resolver,
    })
    expect(resolver).not.toHaveBeenCalled()
    expect(res.adcode).toBe('')

    const ac = new AbortController()
    ac.abort()
    await expect(
      reverseGeocode([116.4, 39.9], {
        handler: async () => ({ address: 'unused' }),
        signal: ac.signal,
      }),
    ).rejects.toSatisfy((err: unknown) => isMapError(err, 'ABORTED'))
  })
})
