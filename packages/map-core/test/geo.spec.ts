import { describe, expect, it } from 'vitest'
import {
  boundsContains,
  boundsEquals,
  computeBearing,
  computeDistance,
  createBounds,
  extendBounds,
  getBoundsCenter,
  getBoundsFromPoints,
  lngLatEquals,
  normalizeLngLat,
  normalizePoint,
  normalizeSize,
  offsetLngLat,
  transform,
  transformTuple,
} from '../src/entries/geo'
import { isMapError } from '../src/core/errors'

describe('geo (v1.3 pure value objects)', () => {
  it('converts coordinates across wgs84 / gcj02 / bd09 with roundtrip precision', () => {
    const src = { lng: 116.397428, lat: 39.90923 }
    const gcj = transform(src, 'wgs84', 'gcj02')
    expect(gcj.lng).not.toBeCloseTo(src.lng, 4)
    const back = transform(gcj, 'gcj02', 'wgs84')
    expect(back.lng).toBeCloseTo(src.lng, 5)
    expect(back.lat).toBeCloseTo(src.lat, 5)

    const bd = transformTuple(src.lng, src.lat, 'gcj02', 'bd09')
    const backGcj = transformTuple(bd[0], bd[1], 'bd09', 'gcj02')
    expect(backGcj[0]).toBeCloseTo(src.lng, 5)
    expect(backGcj[1]).toBeCloseTo(src.lat, 5)

    const wgsToBd = transform(src, 'wgs84', 'bd09')
    const bdToWgs = transform(wgsToBd, 'bd09', 'wgs84')
    expect(bdToWgs.lng).toBeCloseTo(src.lng, 4)
    expect(bdToWgs.lat).toBeCloseTo(src.lat, 4)
  })

  it('throws MapError CONFIG_INVALID on invalid inputs', () => {
    try {
      normalizeLngLat([NaN, 39])
      expect.unreachable()
    } catch (err) {
      expect(isMapError(err, 'CONFIG_INVALID')).toBe(true)
    }
    try {
      transformTuple(116, 39, 'mars', 'gcj02')
      expect.unreachable()
    } catch (err) {
      expect(isMapError(err, 'CONFIG_INVALID')).toBe(true)
    }
  })

  it('normalizes tuples and objects uniformly', () => {
    expect(normalizeLngLat([121.47, 31.23])).toEqual({ lng: 121.47, lat: 31.23 })
    expect(normalizeLngLat({ lng: 121.47, lat: 31.23 })).toEqual({ lng: 121.47, lat: 31.23 })
    expect(normalizePoint([10, 20])).toEqual({ x: 10, y: 20 })
    expect(normalizeSize([32, 48])).toEqual({ width: 32, height: 48 })
  })

  it('computes distance, bearing, offset, and immutable bounds accurately', () => {
    const origin = { lng: 121.473701, lat: 31.230416 }
    const moved = offsetLngLat(origin, 450, 360)
    const dist = computeDistance(origin, moved)
    expect(dist).toBeCloseTo(Math.hypot(450, 360), -1)

    expect(computeBearing(origin, offsetLngLat(origin, 0, 500))).toBeCloseTo(0, 0)
    expect(computeBearing(origin, offsetLngLat(origin, 500, 0))).toBeCloseTo(90, 0)
    expect(lngLatEquals(origin, [121.473701, 31.230416])).toBe(true)

    const b1 = createBounds(moved, origin)
    expect(b1.southWest).toEqual(origin)
    expect(b1.northEast).toEqual(moved)
    expect(boundsContains(b1, getBoundsCenter(b1))).toBe(true)

    const far = offsetLngLat(origin, 1000, 1000)
    const b2 = extendBounds(b1, far)
    expect(boundsContains(b1, far)).toBe(false)
    expect(boundsContains(b2, far)).toBe(true)

    const b3 = getBoundsFromPoints([origin, moved, far])
    expect(boundsEquals(b2, b3)).toBe(true)
  })
})
