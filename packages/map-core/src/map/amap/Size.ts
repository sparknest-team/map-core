import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ISize } from '../interface/ISize'

export default class Size extends Basic implements ISize {
  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('amap').Size)(width, height)
    }
  }

  public getWidth() {
    return this.self.getWidth()
  }

  public getHeight() {
    return this.self.getHeight()
  }

  public toString(): string {
    return this.self?.toString?.() ?? `${this.getWidth()},${this.getHeight()}`
  }
}
