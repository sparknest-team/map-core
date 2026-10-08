import { describe, expect, it } from 'vitest'
import * as tools from '../src/map/base/location'

const { bd09ToGcj02, gcj02ToBd09, wgs84ToGcj02, gcj02towgs84 } = tools

const approx = (a: number[], b: number[], tolerance = 1e-4) => {
  expect(Math.abs(a[0] - b[0])).toBeLessThan(tolerance)
  expect(Math.abs(a[1] - b[1])).toBeLessThan(tolerance)
}

describe('coordinate tools', () => {
  it('bd09 ⇄ gcj02 roundtrip is lossless within tolerance', () => {
    const bd09: [number, number] = [116.404, 39.915]
    const gcj = bd09ToGcj02(bd09)
    approx(gcj02ToBd09(gcj as [number, number]), bd09)
  })

  it('bd09ToGcj02 applies the documented offset direction', () => {
    // BD-09 相对 GCJ-02 有固定的正向偏移，转换后经纬度应略减
    const [lng, lat] = bd09ToGcj02([116.404, 39.915])
    expect(lng).toBeLessThan(116.404)
    expect(lat).toBeLessThan(39.915)
  })

  it('wgs84 ⇄ gcj02 roundtrip is lossless within tolerance', () => {
    const wgs: [number, number] = [116.404, 39.915]
    approx(gcj02towgs84(wgs84ToGcj02(wgs) as [number, number]), wgs, 1e-3)
  })

  it('exports tools namespace with all transform functions', () => {
    expect(typeof tools.bd09ToGcj02).toBe('function')
    expect(typeof tools.gcj02ToBd09).toBe('function')
    expect(typeof tools.wgs84ToGcj02).toBe('function')
    expect(typeof tools.gcj02towgs84).toBe('function')
  })
})
