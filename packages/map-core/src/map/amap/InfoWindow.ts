import type { IInfoWindow } from '../interface'
import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type InfoWindowAdapter from './InfoWindowAdapter'
import Offset from './Offset'
import Map from './Map'
import util from './util'

export default class InfoWindow extends Basic implements IInfoWindow {
  private map?: Map
  private autoAdjust: boolean = false
  private arrowOrientation: string = ''

  constructor(adapter: InfoWindowAdapter) {
    super()
    if (adapter.arrowOrientation) {
      this.arrowOrientation = adapter.arrowOrientation
    }
    this.self = new (getVendorNamespace('amap').InfoWindow)(this.getDefault(adapter))
    if (adapter.position) {
      this.self.setPosition(adapter.position.getOrg())
      if (this.map) {
        this.self.open(this.map.getOrg(), adapter.position.getOrg())
      }
    }
  }

  public open(): void {
    if (this.map) {
      this.self.open(this.map.getOrg(), this.self.getPosition())
    }
  }

  public close(): void {
    this.self.close()
  }

  public getContent(): string {
    return this.self.getContent()
  }

  public setContent(content: string | any): void {
    this.self.setContent(content)
  }

  public setPosition(lngLat: LngLat): void {
    this.self.setPosition(lngLat.getOrg())
  }

  public getPosition(): LngLat {
    return util.convertLngLat(this.self.getPosition())
  }

  public setMap(map: Map | null): void {
    this.map = map ?? undefined
    if (map) {
      this.self.setMap?.(map.getOrg())
    } else {
      this.close()
    }
  }

  public getArrowOrientation(): string {
    return this.arrowOrientation
  }

  public setAutoAdjust(autoAdjust: boolean) {
    this.autoAdjust = autoAdjust
  }

  public getAutoAdjust() {
    return this.autoAdjust
  }

  public setOffset(offset: Offset) {
    this.self.setOffset(offset.getOrg())
  }

  private getDefault(adapter: InfoWindowAdapter): InfoWindowAdapter {
    const params: any = {
      autoMove: adapter.autoAdjust || this.autoAdjust,
    }
    if (adapter.offset) {
      params.offset = adapter.offset.getOrg()
    }
    if (adapter.content) {
      params.content = adapter.content
    }
    if (adapter.map) {
      this.map = adapter.map
    }
    return params
  }
}
