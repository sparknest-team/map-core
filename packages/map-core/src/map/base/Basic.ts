import type { VendorId } from '../../types'

export default class Basic {
  static get defaultAdapter() {
    return {}
  }

  public readonly vendor?: VendorId
  protected self: any

  public getOrg() {
    return this.self
  }

  public isExist(value: any) {
    return typeof value !== 'undefined'
  }
}
