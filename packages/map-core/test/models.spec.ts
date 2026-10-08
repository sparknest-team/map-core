import { describe, expect, it } from 'vitest'
import { PoiInfo } from '../src/map/base/PoiInfo'
import { SuggestInfo } from '../src/map/base/SuggestInfo'
import { SearchResult } from '../src/map/base/SearchResult'
import { MapNotInitializedError } from '../src/errors'
import { getVendorNamespace } from '../src/map/vendor-ns'
import { getBoundsFromPoints } from '../src/map/base/bounds'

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
  it('requires at least one point', () => {
    expect(() => getBoundsFromPoints('amap', [])).toThrow()
  })
})
