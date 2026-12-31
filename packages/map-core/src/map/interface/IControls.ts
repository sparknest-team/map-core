import type { MapLocateError } from '../../errors'
import type { CoordinateSystem } from '../base/location'
import type { ILngLat } from './ILngLat'

export type MapControlPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'

export type MapControlTheme = 'auto' | 'light' | 'dark'

export interface MapMoveEndEvent {
  lngLat: ILngLat
  lng: number
  lat: number
}

export interface MapZoomEndEvent {
  zoom: number
}

export interface MapLocateEvent {
  /** 统一坐标包装实例（遵循当前 MapContext.coordinateType） */
  lngLat: ILngLat
  /** 经度（遵循当前 MapContext.coordinateType） */
  lng: number
  /** 纬度（遵循当前 MapContext.coordinateType） */
  lat: number
  /** 当前输出坐标系 */
  coordinateType: CoordinateSystem
  /** 定位精度半径（米，浏览器提供时返回） */
  accuracy?: number
}

export interface MapFullscreenChangeEvent {
  fullscreen: boolean
}

export interface MapLocateRequestOptions {
  signal?: AbortSignal
  timeoutMs?: number
  enableHighAccuracy?: boolean
  maximumAge?: number
}

export interface MapLocateControlOptions {
  /** 是否启用定位控件，默认 true */
  enabled?: boolean
  /** 停靠位置，默认 'bottom-right' */
  position?: MapControlPosition
  /** 定位超时时间（ms），默认 10000 */
  timeoutMs?: number
  /** 是否开启高精度定位，默认 true */
  enableHighAccuracy?: boolean
  /** 定位缓存有效期（ms），默认 30000 */
  maximumAge?: number
  /** 定位成功回调 */
  onSuccess?: (event: MapLocateEvent) => void
  /** 定位失败回调 */
  onError?: (error: MapLocateError) => void
}

export interface MapZoomControlOptions {
  /** 是否启用缩放控件，默认 true */
  enabled?: boolean
  /** 停靠位置，默认 'bottom-right' */
  position?: MapControlPosition
  /** 每次点击缩放步进，默认 1 */
  step?: number
  /** 最小缩放级别，默认 3 */
  minZoom?: number
  /** 最大缩放级别，默认 20 */
  maxZoom?: number
}

export interface MapScaleControlOptions {
  /** 是否启用比例尺控件，默认 false */
  enabled?: boolean
  /** 停靠位置，默认 'bottom-left' */
  position?: MapControlPosition
}

export interface MapFullscreenControlOptions {
  /** 是否启用全屏控件，默认 false */
  enabled?: boolean
  /** 停靠位置，默认 'top-right' */
  position?: MapControlPosition
}

export interface MapControlsConfig {
  /** 明暗皮肤模式，默认 'auto'（自动同步组件库 ThemeProvider 与宿主暗黑模式） */
  theme?: MapControlTheme
  /** 四角安全边距 [x, y]（px），默认 [14, 24]（自动避让底部厂商版权与审图号） */
  offset?: number | [number, number]
  /** 定位控件 —— 默认开启 (true) */
  locate?: boolean | MapLocateControlOptions
  /** 缩放控件 —— 默认开启 (true) */
  zoom?: boolean | MapZoomControlOptions
  /** 比例尺控件 —— 默认关闭 (false) */
  scale?: boolean | MapScaleControlOptions
  /** 全屏控件 —— 默认关闭 (false) */
  fullscreen?: boolean | MapFullscreenControlOptions
}
