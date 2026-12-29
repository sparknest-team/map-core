import type { ISize } from '../interface/ISize'
import Basic from '../base/Basic'
import { getVendorNamespace } from '../vendor-ns'

export default class Size extends Basic implements ISize {
  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('qqmap').Size)(width, height)
    }
  }

  public getWidth(): number {
    return typeof this.self.getWidth === 'function' ? this.self.getWidth() : this.self.width
  }

  public getHeight(): number {
    return typeof this.self.getHeight === 'function' ? this.self.getHeight() : this.self.height
  }

  public toString(): string {
    return this.self?.toString?.() ?? `${this.getWidth()},${this.getHeight()}`
  }
}
