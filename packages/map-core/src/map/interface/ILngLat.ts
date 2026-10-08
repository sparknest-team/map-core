import type { IBase } from './IBase'

export interface ILngLat extends IBase {
  getLng(): number

  getLat(): number

  offset(w: number, s: number): ILngLat

  equals(lngLat: ILngLat): boolean
}
