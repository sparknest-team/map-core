import type { IBase } from './IBase'
import type { ILngLat } from './ILngLat'
import type { IMap, MapClickEvent } from './IMap'

export interface MarkerMovingEvent {
  passedPath: ILngLat[]
}

export interface MarkerEventMap {
  click: MapClickEvent
  moving: MarkerMovingEvent
  moveEnd: any
}

export type MarkerEventName = keyof MarkerEventMap

export interface IMarker extends IBase {
  setZIndex(index: number): void

  setPosition(lngLat: ILngLat): void

  getPosition(): ILngLat

  setContent(content: string): void

  setMap(map: IMap | null): void

  on<K extends MarkerEventName>(
    event: K,
    callback: (payload: MarkerEventMap[K]) => void,
    context?: any,
  ): void
  on(event: string, callback: (e: any) => void, context?: any): void

  off<K extends MarkerEventName>(
    event: K,
    callback: (payload: MarkerEventMap[K]) => void,
    context?: any,
  ): void
  off(event: string, callback: (e: any) => void, context?: any): void

  moveTo?(lngLat: ILngLat, time: number): void

  resumeMove(): void

  stopMove(): void

  pauseMove(): void

  moveAlong(lngLats: ILngLat[], speed: number): void
}
