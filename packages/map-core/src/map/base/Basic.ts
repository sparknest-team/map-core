export default class Basic {
  static get defaultAdapter() {
    return {}
  }

  protected self: any

  public getOrg() {
    return this.self
  }

  public isExist(value: any) {
    return typeof value !== 'undefined'
  }
}
