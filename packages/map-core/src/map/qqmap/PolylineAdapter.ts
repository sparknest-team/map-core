import Map from './Map'
import LngLat from './LngLat'

export interface PolylineAdapter {
  path: LngLat[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: string
  map: Map
}
