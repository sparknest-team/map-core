import type { ILngLat } from './ILngLat'
import type { IMap } from './IMap'

export interface IPolylineAdapter {
  path: ILngLat[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: 'dash' | 'solid' | string
  map?: IMap
}
