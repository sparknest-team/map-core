import type { ILngLat } from './ILngLat'
import type { IMap, MapClickEvent } from './IMap'
import type { IOffset } from './IOffset'
import type { ISize } from './ISize'
import type { IPixel } from './IPixel'

export interface IMarkerAdapter {
  onClick?: (e: MapClickEvent) => void
  map?: IMap
  position?: ILngLat
  offset?: IOffset
  content?: string
  icon?:
    | string
    | {
        url: string
        size?: ISize
        anchor?: IPixel
        origin?: IPixel
      }
  autoRotation?: boolean
  angle?: number
}
