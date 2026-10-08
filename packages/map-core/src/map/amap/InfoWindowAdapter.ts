import LngLat from './LngLat'
import Offset from './Offset'
import Map from './Map'

export default interface InfoWindowAdapter {
  width?: number
  height?: number
  offset?: Offset
  content?: string | any
  map?: Map
  position?: LngLat
  arrowOrientation?: string
  autoAdjust?: boolean
}
