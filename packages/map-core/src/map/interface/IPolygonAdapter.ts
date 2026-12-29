import type { ILngLat } from './ILngLat'
import type { IMap } from './IMap'

export interface IPolygonAdapter {
  path: ILngLat[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: 'dash' | 'solid' | string
  fillColor?: string
  fillOpacity?: number
  map?: IMap
}
