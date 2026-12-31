// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createMap, type MapProvider, type LngLat } from '../src/index'
import { createAdcodeResolver } from '../src/entries/adcode'
import { transformTuple } from '../src/entries/geo'

function makeMockProvider(vendor: string, nativeCrs: 'gcj02' | 'wgs84' | 'bd09'): {
  provider: MapProvider
  capturedNativeCenters: LngLat[]
  capturedGeocodeNative: LngLat[]
} {
  const capturedNativeCenters: LngLat[] = []
  const capturedGeocodeNative: LngLat[] = []

  const provider: MapProvider = {
    vendor,
    nativeCrs,
    defaultCrs: nativeCrs,
    capabilities: {
      pitch: false,
      rotation: false,
      nativeAdcode: false,
      domMarker: true,
      batchMarkerLayer: false,
      vectorCircle: true,
    },
    load: async () => {},
    createMapDriver(_container, init) {
      let center = init.center
      capturedNativeCenters.push(center)
      return {
        bindEvents: () => () => {},
        getCamera: () => ({ center, zoom: init.zoom, pitch: 0, rotation: 0 }),
        setCamera: (opts) => {
          if (opts.center) {
            center = opts.center
            capturedNativeCenters.push(center)
          }
        },
        getBounds: () => ({ southWest: center, northEast: center }),
        fitBounds: () => {},
        resize: () => {},
        project: () => ({ x: 0, y: 0 }),
        unproject: () => center,
        setInteraction: () => {},
        createMarker: () => ({ update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createPolyline: () => ({ update: () => {}, onClick: () => () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createPolygon: () => ({ update: () => {}, onClick: () => () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createCircle: () => ({ update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createInfoWindow: () => ({ open: () => {}, close: () => {}, update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        destroy: () => {},
        getNativeInstance: () => ({}),
      }
    },
    createServiceDriver: () => ({
      reverseGeocode: async (nativePos) => {
        capturedGeocodeNative.push(nativePos)
        return {
          address: '上海市黄浦区人民广场',
          name: '人民广场',
          country: '中国',
          countryCode: 'CN',
          province: '上海市',
          city: '上海市',
          district: '黄浦区',
          adcode: '',
        }
      },
    }),
  }

  return { provider, capturedNativeCenters, capturedGeocodeNative }
}

describe('multi-instance isolation (zero global CRS/adcode state)', () => {
  it('isolates coordinateType, adcodeResolver, and geocoder handlers across simultaneous same-vendor maps', async () => {
    const el1 = document.createElement('div')
    const el2 = document.createElement('div')
    const el3 = document.createElement('div')

    const m1 = makeMockProvider('amap', 'gcj02')
    const m2 = makeMockProvider('amap', 'gcj02')
    const m3 = makeMockProvider('amap', 'gcj02')

    const inputCoord = { lng: 121.473701, lat: 31.230416 }
    const [expectedGcjLng, expectedGcjLat] = transformTuple(
      inputCoord.lng,
      inputCoord.lat,
      'wgs84',
      'gcj02',
    )

    const resolverA = createAdcodeResolver([
      {
        value: '310000',
        label: '上海市',
        children: [{ value: '310101', label: '黄浦区' }],
      },
    ])
    const resolverB = createAdcodeResolver([
      {
        value: '310000',
        label: '上海市',
        children: [{ value: '319999', label: '黄浦区' }],
      },
    ])
    const customHandler = vi.fn(async (pos: LngLat) => ({
      address: `CUSTOM@${pos.lng.toFixed(2)}`,
      name: 'Custom',
      country: '中国',
      province: '上海市',
      city: '上海市',
      district: '静安区',
      adcode: '310106',
    }))

    const mapGcj = await createMap({
      container: el1,
      provider: m1.provider,
      center: inputCoord,
      coordinateType: 'gcj02',
      adcodeResolver: resolverA,
    })

    const mapWgs = await createMap({
      container: el2,
      provider: m2.provider,
      center: inputCoord,
      coordinateType: 'wgs84',
      adcodeResolver: resolverB,
    })

    const mapCustom = await createMap({
      container: el3,
      provider: m3.provider,
      center: inputCoord,
      coordinateType: 'gcj02',
      geocoder: customHandler,
    })

    // mapGcj 原生透传，未受后续创建的 mapWgs 覆盖！
    expect(m1.capturedNativeCenters[0].lng).toBeCloseTo(inputCoord.lng, 6)
    expect(m2.capturedNativeCenters[0].lng).toBeCloseTo(expectedGcjLng, 5)
    expect(m2.capturedNativeCenters[0].lat).toBeCloseTo(expectedGcjLat, 5)

    // 同时逆地理：各自使用自己的 coordinateType 和 adcodeResolver
    const [geo1, geo2, geo3] = await Promise.all([
      mapGcj.reverseGeocode(inputCoord),
      mapWgs.reverseGeocode(inputCoord),
      mapCustom.reverseGeocode(inputCoord),
    ])

    expect(geo1.adcode).toBe('310101')
    expect(geo2.adcode).toBe('319999')
    expect(geo3.adcode).toBe('310106')
    expect(customHandler).toHaveBeenCalledTimes(1)

    expect(m1.capturedGeocodeNative[0].lng).toBeCloseTo(inputCoord.lng, 6)
    expect(m2.capturedGeocodeNative[0].lng).toBeCloseTo(expectedGcjLng, 5)

    mapGcj.destroy()
    mapWgs.destroy()
    mapCustom.destroy()
  })
})
