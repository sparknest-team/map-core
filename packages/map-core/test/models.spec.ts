import { afterEach, describe, expect, it } from 'vitest'
import pkg from '../package.json'
import { VERSION } from '../src/index'
import { PoiInfo } from '../src/map/base/PoiInfo'
import { SuggestInfo } from '../src/map/base/SuggestInfo'
import { SearchResult } from '../src/map/base/SearchResult'
import { MapNotInitializedError } from '../src/errors'
import { clearVendorNamespaces, getVendorNamespace, setVendorNamespace } from '../src/map/vendor-ns'
import { getBoundsFromPoints } from '../src/map/base/bounds'

describe('package metadata & VERSION', () => {
  it('uses @sparknest/map-core and keeps VERSION synced with package.json', () => {
    expect(pkg.name).toBe('@sparknest/map-core')
    expect(VERSION).toBe(pkg.version)
  })
})

describe('data models', () => {
  it('PoiInfo exposes the documented POI contract', () => {
    const poi = new PoiInfo()
    poi.name = 'name'
    poi.address = 'address'
    poi.longitude = 116
    poi.latitude = 39
    expect(poi.type).toBeUndefined()
    expect(poi.name).toBe('name')
  })

  it('SearchResult holds a typed list', () => {
    const result = new SearchResult<PoiInfo>()
    result.list = [new PoiInfo()]
    result.type = 'poi'
    expect(result.list).toHaveLength(1)
    expect(result.type).toBe('poi')
  })

  it('SuggestInfo shape stays stable', () => {
    const suggest = new SuggestInfo()
    expect(suggest).toBeInstanceOf(SuggestInfo)
  })
})

describe('vendor namespace registry', () => {
  it('throws MapNotInitializedError when vendor is not registered', () => {
    expect(() => getVendorNamespace('google')).toThrow(MapNotInitializedError)
  })
})

describe('getBoundsFromPoints', () => {
  afterEach(() => {
    clearVendorNamespaces()
  })

  it('requires at least one point', () => {
    expect(() => getVendorNamespace('amap')).toThrow(MapNotInitializedError)
    expect(() => getBoundsFromPoints('amap', [])).toThrow()
  })

  it('returns ILngLat instances across amap, qqmap, google, and bmapgl', () => {
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
    })
    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
    })
    setVendorNamespace('google', {
      LatLng: class {
        constructor(private _lat: number, private _lng: number) {}
        lng() { return this._lng }
        lat() { return this._lat }
      },
    })
    setVendorNamespace('bmapgl', {
      Point: class {
        constructor(public lng: number, public lat: number) {}
      },
    })

    const pts: Array<[number, number]> = [
      [116.3, 39.9],
      [116.5, 39.8],
      [116.4, 40.1],
    ]
    for (const vendor of ['amap', 'qqmap', 'google', 'bmapgl'] as const) {
      const { northEast, southWest } = getBoundsFromPoints(vendor, pts)
      expect(northEast.getLng()).toBe(116.5)
      expect(northEast.getLat()).toBe(40.1)
      expect(southWest.getLng()).toBe(116.3)
      expect(southWest.getLat()).toBe(39.8)
      expect(northEast.getOrg()).toBeDefined()
    }
  })
})
