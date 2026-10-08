import Basic from '../base/Basic'
import type { ISize } from '../interface/ISize'

export default class Size extends Basic implements ISize {
  static get defaultAdapter() {
    return {}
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
