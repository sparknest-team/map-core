import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ISize } from '../interface/ISize'

export default class Size extends Basic implements ISize {
  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('google').Size)(width, height)
    }
  }

  public getWidth() {
    return this.self.width
  }

  public getHeight() {
    return this.self.height
  }

  public toString(): string {
    return this.self?.toString?.() ?? `(${this.getWidth()}, ${this.getHeight()})`
  }
}
