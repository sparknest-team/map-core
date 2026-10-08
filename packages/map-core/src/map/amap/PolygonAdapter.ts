import Map from './Map'
import LngLat from './LngLat'

export interface PolygonAdapter {
  path: LngLat[]
  strokeColor?: string
  strokeWeight?: number
  strokeOpacity?: number
  strokeStyle?: string
  map: Map
}
