import type { ILngLat } from './ILngLat'
import type { IBase } from './IBase'
import type { IMap } from './IMap'

export interface IMarker extends IBase {
  setZIndex(index: number): void

  setPosition(lngLat: ILngLat): void

  getPosition(): ILngLat

  setContent(content: string): void

  setMap(map: IMap | null): void

  on(method: string, callback: (e: any) => void, context?: any): void

  off(method: string, callback: (e: any) => void, context?: any): void

  moveTo?(lngLat: ILngLat, time: number): void

  resumeMove(): void

  stopMove(): void

  pauseMove(): void

  moveAlong(lngLats: ILngLat[], speed: number): void
}
