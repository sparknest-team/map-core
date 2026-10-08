import type { ILngLat } from './ILngLat'
import type { IBase } from './IBase'
import type { IMap } from './IMap'
import type { IOffset } from './IOffset'

export interface IInfoWindow extends IBase {
  open(): void

  close(): void

  getContent(): string

  setContent(content: string | Document): void

  setPosition(lngLat: ILngLat): void

  getPosition(): ILngLat

  setMap(map: IMap | null): void

  getArrowOrientation(): string

  setAutoAdjust(autoAdjust: boolean): void

  getAutoAdjust(): boolean

  setOffset(offset: IOffset): void
}
