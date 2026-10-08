import type { IBase } from './IBase'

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

export interface ISearchService extends IBase {
  setPageSize(pageSize: number): void

  setPageNumber(pageNumber: number): void

  search(keyword: string): void

  geocoder(lng: number, lat: number): Promise<IGeocoder>
}
