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

  public getWidth() {
    return this.self.getWidth()
  }

  public getHeight() {
    return this.self.getHeight()
  }
}
