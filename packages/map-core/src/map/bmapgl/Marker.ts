import { getVendorNamespace } from '../vendor-ns'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IMarker } from '../interface/IMarker'
import util from './util'

export default class Marker extends Basic implements IMarker {
  constructor(adapter: {
    map: any,
    position: LngLat,
    offset: LngLat,
    content: string,
  }) {
    super()
    const {
      offset,
      position,
    } = adapter
    const param: any = {}
    if (position) {
      param.position = position.getOrg()
    }
    if (offset) {
      param.offset = offset.getOrg()
    }
    this.self = new (getVendorNamespace('bmapgl').Label)(adapter.content, param)
  }

  public setZIndex(index: number) {
    this.self.setZIndex(index)
  }

  public setPosition(lngLat: LngLat) {
    this.self.setPosition(lngLat.getOrg())
  }

  public getPosition() {
    return util.convertLngLat(this.self.getPosition())
  }

  public setContent(content: string) {
    this.self.setContent(content)
  }

  public setMap(map: any) {
    if (map === null) {
      this.self.getMap().removeOverlay(this.self.getOrg())
    }
  }

  public moveAlong(lngLats: LngLat[], speed: number): void {
    throw Error('待实现')
  }

  public pauseMove(): void {
    throw Error('待实现')
  }

  public resumeMove(): void {
    throw Error('待实现')
  }

  public stopMove(): void {
    throw Error('待实现')
  }
}

