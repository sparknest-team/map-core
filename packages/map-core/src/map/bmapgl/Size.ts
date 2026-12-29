import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { ISize } from '../interface/ISize'

export default class Size extends Basic implements ISize {
  static get defaultAdapter() {
    return {}
  }

  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw Error('params is invalid')
    }
    this.self = new (getVendorNamespace('bmapgl').Size)(width, height)
  }

  public getWidth(): number {
    return typeof this.self.getWidth === 'function' ? this.self.getWidth() : this.self.width
  }

  public getHeight(): number {
    return typeof this.self.getHeight === 'function' ? this.self.getHeight() : this.self.height
  }

  public toString(): string {
    return `${this.getWidth()},${this.getHeight()}`
  }
}
