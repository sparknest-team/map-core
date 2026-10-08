import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IPixel } from '../interface/IPixel'

export default class Pixel extends Basic implements IPixel {
  static get defaultAdapter() {
    return {}
  }

  constructor(x: number, y: number) {
    super()
    if (typeof x === 'undefined' || typeof y === 'undefined') {
      throw Error('params is invalid')
    } else {
      this.self = new (getVendorNamespace('amap').Pixel)(x, y)
    }
  }

  public getX() {
    return this.self.getX()
  }

  public getY() {
    return this.self.getY()
  }

  public equals(pixel: Pixel) {
    return this.self.equals(pixel.getOrg())
  }

  public toString() {
    this.self.toString()
  }
}
