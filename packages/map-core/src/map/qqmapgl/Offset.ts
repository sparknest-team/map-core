import Basic from '../base/Basic'
import type { IOffset } from '../interface/IOffset'
import { getVendorNamespace } from '../vendor-ns'

export default class Offset extends Basic implements IOffset {
  static get defaultAdapter() {
    return {}
  }

  constructor(width: number, height: number) {
    super()
    if (typeof width === 'undefined' || typeof height === 'undefined') {
      throw new Error('params is invalid')
    }
    getVendorNamespace('qqmapgl')
    // TMap.InfoWindow / MarkerStyle 的 offset 格式为 { x, y }
    this.self = { x: +width, y: +height, width: +width, height: +height }
  }

  public getWidth(): number {
    return this.self.width
  }

  public getHeight(): number {
    return this.self.height
  }
}
