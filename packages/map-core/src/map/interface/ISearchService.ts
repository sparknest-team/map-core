import type { IBase } from './IBase'
import type { PoiInfo } from '../base/PoiInfo'
import type { SuggestInfo } from '../base/SuggestInfo'
import type { SearchResult } from '../base/SearchResult'

export interface IGeocoder {
  address: string
  name: string
  adcode: string
  country: string
  countryCode?: string
  province: string
  city: string
  latitude: number
  longitude: number
}

export type SearchCompleteCallback = (
  result: SearchResult<PoiInfo | SuggestInfo>,
  status: string,
) => void

export interface ISearchService extends IBase {
  setPageSize(pageSize: number): void

  setPageNumber(pageNumber: number): void

  search(keyword: string, complete?: SearchCompleteCallback): void

  geocoder(lng: number, lat: number): Promise<IGeocoder>

  destroy?(): void
}
