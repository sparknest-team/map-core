import type { ILngLat } from './ILngLat'
import type { IBase } from './IBase'

export interface IBounds extends IBase {
  equals(bounds: IBounds): boolean

  contains(lngLat: ILngLat): boolean

  getCenter(): ILngLat

  getSouthWest(): ILngLat

  getNorthEast(): ILngLat

  toString(): void

  extend(lngLat: ILngLat): IBounds
}
