import type { MapControlsConfig } from './IControls'
import type { ILngLat } from './ILngLat'

export interface IMapAdapter {
  zoom?: number
  container?: string | HTMLElement
  mapStyle?: string | any[]
  center?: ILngLat
  dragEnable?: boolean
  keyboardEnable?: boolean
  zoomEnable?: boolean
  doubleClickZoom?: boolean
  scrollWheelZoom?: boolean
  controls?: boolean | MapControlsConfig
}
