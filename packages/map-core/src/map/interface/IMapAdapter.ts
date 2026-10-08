import type { ILngLat } from './ILngLat'

export interface IMapAdapter {
  zoom?: number
  container?: string | HTMLElement
  mapStyle?: string | any[]
  center?: ILngLat
  dragEnable?: boolean
  keyboardEnable?: boolean
  zoomEnable?: boolean
  zoomControlPosition?: string
  doubleClickZoom?: boolean
  scrollWheelZoom?: boolean
  zoomControl?: boolean
  zoomControlOptions?: any
  panControl?: boolean
  panControlOptions?: any
  scaleControl?: boolean
  scaleControlOptions?: any
}
