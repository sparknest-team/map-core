import type { IBase } from './IBase'
import type { PoiInfo } from '../base/PoiInfo'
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

export interface GeocoderRequestOptions {
  signal?: AbortSignal
}

export type SearchCompleteCallback = (result: SearchResult<PoiInfo>, status: string) => void

export interface ISearchService extends IBase {
  setPageSize(pageSize: number): void

  setPageNumber(pageNumber: number): void

  search(keyword: string, complete?: SearchCompleteCallback): void

  geocoder(lng: number, lat: number, options?: GeocoderRequestOptions): Promise<IGeocoder>

  destroy(): void
}
