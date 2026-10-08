import type { ILngLat } from './ILngLat'
import type { IBounds } from './IBounds'
import type { IBase } from './IBase'
import type { IMap } from './IMap'

export interface IPolygon extends IBase {
  getBounds(): IBounds

  setMap(map: IMap | null): void

  setPath(lngLats: ILngLat[]): void

  getPath(): ILngLat[]

  setVisible(visible: boolean): void
}
