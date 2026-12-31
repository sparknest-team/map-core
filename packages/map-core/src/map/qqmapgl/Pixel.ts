import { getVendorNamespace } from '../vendor-ns'
import type { IPixel } from '../interface/IPixel'
import Basic from '../base/Basic'

export default class Pixel extends Basic implements IPixel {
  static get defaultAdapter() {
    return {}
  }

  constructor(x: number, y: number) {
    super()
    if (typeof x === 'undefined' || typeof y === 'undefined') {
      throw new Error('params is invalid')
    }
    const PointCtor = getVendorNamespace('qqmapgl').Point
    this.self = PointCtor ? new PointCtor(+x, +y) : { x: +x, y: +y }
  }

  public getX(): number {
    return this.self.x
  }

  public getY(): number {
    return this.self.y
  }

  public equals(pixel: IPixel): boolean {
    if (!pixel) return false
    return this.getX() === pixel.getX() && this.getY() === pixel.getY()
  }

  public toString(): string {
    return `${this.getX()},${this.getY()}`
  }
}
