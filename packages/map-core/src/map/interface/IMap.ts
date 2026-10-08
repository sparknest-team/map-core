import type { ILngLat } from './ILngLat'
import type { IBounds } from './IBounds'
import type { IPixel } from './IPixel'
import type { IBase } from './IBase'

export interface IMap extends IBase {

  getDistance(lngLat1: ILngLat, lngLat2: ILngLat): number

  addControl(type: string): void

  on(method: string, callback: (e?: any) => void, context: any): void

  off(method: string, callback: (e?: any) => void, context: any): void

  clearMap(): void

  destroy?(): void

  clearInfoWindow(): void

  getZoom(): number

  setZoom(level: number): void

  setCenter(ILngLat: ILngLat): void

  getCenter(): ILngLat

  getContainer(): HTMLElement

  getBounds(): IBounds

  setBounds(IBounds: IBounds): void

  getBoundsFromPoints(points: Array<[number, number]>): {
    northEast: ILngLat,
    southWest: ILngLat,
  }

  geocoder(ILngLat: ILngLat): Promise<any>

  fromPixelToLngLat(pixel: IPixel): ILngLat

  formLngLatToPixel(ILngLat: ILngLat): IPixel
}
