import type { IBase } from './IBase'

export interface IPixel extends IBase {
  getX(): number

  getY(): number

  equals(pixel: IPixel): boolean

  toString(): string
}
