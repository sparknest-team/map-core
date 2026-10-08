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

  public getWidth() {
    return this.self.getWidth()
  }

  public getHeight() {
    return this.self.getHeight()
  }

  public toString() {
    this.self.toString()
  }
}
