import type { ISize } from '../interface/ISize'
import Basic from '../base/Basic'
import { getVendorNamespace } from '../vendor-ns'

export default class Size extends Basic implements ISize {
  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw new Error('params is invalid')
    }
    getVendorNamespace('qqmapgl')
    this.self = { width: +width, height: +height }
  }

  public getWidth(): number {
    return this.self.width
  }

  public getHeight(): number {
    return this.self.height
  }

  public toString(): string {
    return `${this.getWidth()},${this.getHeight()}`
  }
}
