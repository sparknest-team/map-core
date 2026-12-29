import type { ILngLat } from './ILngLat'
import type { IMap } from './IMap'
import type { IOffset } from './IOffset'

export interface IInfoWindowAdapter {
  width?: number
  height?: number
  offset?: IOffset
  content?: string | HTMLElement | Document | any
  map?: IMap
  position?: ILngLat
  arrowOrientation?: string
  autoAdjust?: boolean
}
