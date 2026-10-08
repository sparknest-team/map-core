import type { ILngLat } from './ILngLat'
import type { IBase } from './IBase'
import type { IMap } from './IMap'

export interface IMarker extends IBase {
  setZIndex(index: number): void

  setPosition(lngLat: ILngLat): void

  getPosition(): ILngLat

  setContent(content: string): void

  setMap(map: IMap | null): void

  resumeMove(): void

  stopMove(): void

  pauseMove(): void

  moveAlong(lngLats: ILngLat[], speed: number): void
}
