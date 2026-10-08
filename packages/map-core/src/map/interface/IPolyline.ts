import type { IMap } from './IMap'
import type { ILngLat } from './ILngLat'
import type { IBase } from './IBase'

export interface IPolyline extends IBase {
  getMap(): IMap

  setMap(map: IMap | null): void

  setPath(lngLats: ILngLat[]): void

  getPath(): ILngLat[]

  setStrokeColor(color: string): void

  getStrokeColor(color: string): void

  setStrokeOpacity(opacity: number): void

  getStrokeOpacity(): number

  setStrokeWeight(weight: number): void

  getStrokeWeight(): number

  setStrokeStyle(style: string): void

  getStrokeStyle(): string
}
