import { describe, expect, it } from 'vitest'
import * as tools from '../src/map/base/location'
import { MapConfigError } from '../src/errors'

const { bd09ToGcj02, gcj02ToBd09, wgs84ToGcj02, gcj02ToWgs84, transform } = tools

const approx = (a: number[], b: number[], tolerance = 1e-4) => {
  expect(Math.abs(a[0] - b[0])).toBeLessThan(tolerance)
  expect(Math.abs(a[1] - b[1])).toBeLessThan(tolerance)
}

describe('coordinate tools', () => {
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

  it('exports tools namespace with all transform functions', () => {
    expect(typeof tools.bd09ToGcj02).toBe('function')
    expect(typeof tools.gcj02ToBd09).toBe('function')
    expect(typeof tools.wgs84ToGcj02).toBe('function')
    expect(typeof tools.gcj02ToWgs84).toBe('function')
    expect('gcj02towgs84' in tools).toBe(false)
  })
})
