import type { ILngLat } from '../interface/ILngLat'
import type { IOffset } from '../interface/IOffset'
import type { IMap } from '../interface/IMap'

export default interface InfoWindowOptions {
  width?: number
  height?: number
  offset?: IOffset
  content?: string | any
  map?: IMap
  position?: ILngLat
  arrowOrientation?: string
  autoAdjust?: boolean
}
