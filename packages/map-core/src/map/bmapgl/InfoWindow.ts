import type { IInfoWindow } from '../interface/IInfoWindow'
import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type InfoWindowAdapter from './InfoWindowAdapter'
import Map from './Map'
import Offset from './Offset'

export default class InfoWindow extends Basic implements IInfoWindow {
  private autoAdjust: boolean = false
  private map!: Map
  private position!: LngLat

  constructor(adapter: InfoWindowAdapter) {
    super()
    this.self = new (getVendorNamespace('bmapgl').InfoWindow)(adapter.content, this.getDefault(adapter))
    if (adapter.position) {
      this.open()
    }
  }

  public open(): void {
    this.map.getOrg().openInfoWindow(this.self, this.position.getOrg())
    this.self.open()
  }

  public close(): void {
    this.map.getOrg().closeInfoWindow()
  }

  public getContent(): string {
    return this.self.getContent()
  }

  public setContent(content: string | any): void {
    this.self.getContent(content)
  }

  public setPosition(lngLat: LngLat): void {
    this.position = lngLat
  }

  public getPosition(): LngLat {
    return this.position
  }

  public setMap(map: Map | null): void {
    if (map) {
      this.open()
    } else {
      this.close()
    }
  }

  public getArrowOrientation() {
    throw new Error('implements it')
    return this.self.getArrowOrientation()
  }

  public setAutoAdjust(autoAdjust: boolean) {
    throw new Error('implements it')
  }

  public getAutoAdjust() {
    throw new Error('implements it')
    return true
  }

  public setOffset(offset: Offset) {
    throw new Error('implements it')
  }

  private getDefault(adapter: InfoWindowAdapter): InfoWindowAdapter {
    const params: any = {
      width: 0,
      height: 0,
      enableAutoPan: false,
      enableCloseOnClick: false,
      autoAdjust: adapter.autoAdjust || this.autoAdjust,
    }
    if (adapter.arrowOrientation) {
      // TODO:
      // params.arrowOrientation = adapter.arrowOrientation;
    }
    if (adapter.offset) {
      params.offset = adapter.offset.getOrg()
    }
    if (adapter.position) {
      this.position = adapter.position
    }
    if (adapter.map) {
      this.map = adapter.map
    }
    return params
  }
}
