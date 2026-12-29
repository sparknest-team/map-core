import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IOffset } from '../interface/IOffset'

export default class Offset extends Basic implements IOffset {
  static get defaultAdapter() {
    return {}
  }

  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('bmapgl').Size)(width, height)
    }
  }

  public getWidth(): number {
    return typeof this.self.getWidth === 'function' ? this.self.getWidth() : this.self.width
  }

  public getHeight(): number {
    return typeof this.self.getHeight === 'function' ? this.self.getHeight() : this.self.height
  }
}
