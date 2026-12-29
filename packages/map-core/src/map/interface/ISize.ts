import type { IBase } from './IBase'

export interface ISize extends IBase {
  getWidth(): number

  getHeight(): number

  toString(): string
}
