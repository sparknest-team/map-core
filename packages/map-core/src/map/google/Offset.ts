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
      this.self = new (getVendorNamespace('google').Point)(width, height)
    }
  }

  public getWidth(): number {
    return typeof this.self.getX === 'function' ? this.self.getX() : this.self.x
  }

  public getHeight(): number {
    return typeof this.self.getY === 'function' ? this.self.getY() : this.self.y
  }
}
