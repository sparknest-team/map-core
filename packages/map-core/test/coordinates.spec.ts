import { afterEach, describe, expect, it } from 'vitest'
import * as tools from '../src/map/base/location'
import {
  DEFAULT_VENDOR_CRS,
  NATIVE_VENDOR_CRS,
  fromVendorNativeCoords,
  getVendorCoordinateType,
  resetVendorCoordinateTypes,
  setVendorCoordinateType,
  toVendorNativeCoords,
} from '../src/map/base/vendor-coord'
import { createAdcodeResolver } from '../src/map/base/adcode-resolver'
import { MapConfigError } from '../src/errors'

const { bd09ToGcj02, gcj02ToBd09, wgs84ToGcj02, gcj02ToWgs84, transform } = tools

const approx = (a: number[], b: number[], tolerance = 1e-4) => {
  expect(Math.abs(a[0] - b[0])).toBeLessThan(tolerance)
  expect(Math.abs(a[1] - b[1])).toBeLessThan(tolerance)
}

describe('coordinate tools & pluggable adcodeResolver', () => {
  afterEach(() => {
    resetVendorCoordinateTypes()
  })

  it('bd09 ⇄ gcj02 roundtrip is lossless within tolerance', () => {
    const bd09: [number, number] = [116.404, 39.915]
    const gcj = bd09ToGcj02(bd09)
    approx(gcj02ToBd09(gcj), bd09)
  })

  it('bd09ToGcj02 applies the documented offset direction', () => {
    const [lng, lat] = bd09ToGcj02([116.404, 39.915])
    expect(lng).toBeLessThan(116.404)
    expect(lat).toBeLessThan(39.915)
  })

  it('wgs84 ⇄ gcj02 roundtrip is lossless within tolerance', () => {
    const wgs: [number, number] = [116.404, 39.915]
    approx(gcj02ToWgs84(wgs84ToGcj02(wgs)), wgs, 1e-3)
  })

  it('transform() supports all combinations of bd09 / gcj02 / wgs84 and throws on unknown CRS', () => {
    const pt: [number, number] = [116.404, 39.915]
    expect(transform(pt[0], pt[1], 'gcj02', 'gcj02')).toEqual(pt)
    approx(transform(pt[0], pt[1], 'bd09', 'gcj02'), bd09ToGcj02(pt))
    approx(transform(pt[0], pt[1], 'gcj02', 'bd09'), gcj02ToBd09(pt))
    approx(transform(pt[0], pt[1], 'wgs84', 'gcj02'), wgs84ToGcj02(pt))
    approx(transform(pt[0], pt[1], 'gcj02', 'wgs84'), gcj02ToWgs84(pt))

    const bdToWgs = transform(pt[0], pt[1], 'bd09', 'wgs84')
    approx(transform(bdToWgs[0], bdToWgs[1], 'wgs84', 'bd09'), pt, 1e-3)

    expect(() => transform(pt[0], pt[1], 'epsg3857', 'gcj02')).toThrow(MapConfigError)
  })

  it('enforces default CRS matrix: google -> wgs84 (raw), amap/qqmap/qqmapgl/bmapgl -> gcj02, and supports bd09 on amap/qqmap/qqmapgl', () => {
    expect(DEFAULT_VENDOR_CRS).toEqual({
      amap: 'gcj02',
      qqmap: 'gcj02',
      qqmapgl: 'gcj02',
      bmapgl: 'gcj02',
      google: 'wgs84',
    })
    expect(NATIVE_VENDOR_CRS).toEqual({
      amap: 'gcj02',
      qqmap: 'gcj02',
      qqmapgl: 'gcj02',
      bmapgl: 'bd09',
      google: 'wgs84',
    })

    expect(getVendorCoordinateType('google')).toBe('wgs84')
    expect(toVendorNativeCoords('google', 139.7454, 35.6585)).toEqual([139.7454, 35.6585])

    setVendorCoordinateType('amap', 'bd09')
    setVendorCoordinateType('qqmap', 'bd09')
    setVendorCoordinateType('qqmapgl', 'bd09')
    const bdPt: [number, number] = [116.404, 39.915]
    const expectedGcj = bd09ToGcj02(bdPt)
    approx(toVendorNativeCoords('amap', bdPt[0], bdPt[1]), expectedGcj)
    approx(toVendorNativeCoords('qqmap', bdPt[0], bdPt[1]), expectedGcj)
    approx(toVendorNativeCoords('qqmapgl', bdPt[0], bdPt[1]), expectedGcj)
    approx(fromVendorNativeCoords('amap', expectedGcj[0], expectedGcj[1]), bdPt)
    approx(fromVendorNativeCoords('qqmap', expectedGcj[0], expectedGcj[1]), bdPt)
    approx(fromVendorNativeCoords('qqmapgl', expectedGcj[0], expectedGcj[1]), bdPt)

    expect(() => setVendorCoordinateType('amap', 'epsg4326' as any)).toThrow(MapConfigError)
  })

  it('createAdcodeResolver matches SparkNest { value, label, children } trees and custom fieldNames without bundling static data', () => {
    const sampleTree = [
      {
        value: '310000',
        label: '上海市',
        children: [
          {
            value: '310100',
            label: '上海市',
            children: [{ value: '310101', label: '黄浦区' }],
          },
        ],
      },
      {
        value: '410000',
        label: '河南省',
        children: [{ value: '419001', label: '济源市' }],
      },
    ]
    const resolve = createAdcodeResolver(sampleTree)
    expect(
      resolve({
        province: '上海市',
        city: '上海市',
        district: '黄浦区',
        address: '上海市黄浦区人民大道200号',
        lng: 121.47,
        lat: 31.23,
        vendor: 'qqmap',
      }),
    ).toBe('310101')
    expect(
      resolve({
        province: '河南省',
        city: '',
        district: '济源市',
        address: '',
        lng: 112.6,
        lat: 35.06,
        vendor: 'bmapgl',
      }),
    ).toBe('419001')
    expect(
      resolve({
        province: 'Tokyo',
        city: 'Minato City',
        district: '',
        address: 'Tokyo Tower',
        lng: 139.74,
        lat: 35.65,
        vendor: 'google',
      }),
    ).toBe('')

    // Custom fieldNames (e.g. backend GIS tree { code, name, subList })
    const customResolve = createAdcodeResolver(
      [
        {
          code: '110000',
          name: '北京市',
          subList: [{ code: '110108', name: '海淀区' }],
        },
      ],
      { fieldNames: { value: 'code', label: 'name', children: 'subList' } },
    )
    expect(
      customResolve({
        province: '北京市',
        city: '北京市',
        district: '海淀区',
        address: '',
        lng: 116.3,
        lat: 39.9,
        vendor: 'bmapgl',
      }),
    ).toBe('110108')
  })

  it('exports tools namespace with standard transform & createAdcodeResolver functions', () => {
    expect(typeof tools.bd09ToGcj02).toBe('function')
    expect(typeof tools.gcj02ToBd09).toBe('function')
    expect(typeof tools.wgs84ToGcj02).toBe('function')
    expect(typeof tools.gcj02ToWgs84).toBe('function')
    expect(typeof tools.createAdcodeResolver).toBe('function')
    expect('gcj02towgs84' in tools).toBe(false)
  })
})
