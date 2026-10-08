import type Map from './Map'
import type LngLat from './LngLat'

export interface PolylineAdapter {
  path: LngLat[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: string
  map: Map
}
