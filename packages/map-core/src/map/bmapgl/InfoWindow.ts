import type { IInfoWindow } from '../interface/IInfoWindow'
import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type InfoWindowAdapter from './InfoWindowAdapter'
import Map from './Map'
import Offset from './Offset'

export default class InfoWindow extends Basic implements IInfoWindow {
  private autoAdjust: boolean = false
  private arrowOrientation: string = ''
  private map?: Map
  private position?: LngLat

  constructor(adapter: InfoWindowAdapter) {
    super()
    if (adapter.arrowOrientation) {
      this.arrowOrientation = adapter.arrowOrientation
    }
    this.self = new (getVendorNamespace('bmapgl').InfoWindow)(adapter.content, this.getDefault(adapter))
    if (adapter.position && this.map) {
      this.open()
    }
  }

  public open(): void {
    if (this.map && this.position) {
      this.map.getOrg().openInfoWindow(this.self, this.position.getOrg())
    }
  }

  public close(): void {
    this.map?.getOrg().closeInfoWindow()
  }

  public getContent(): string {
    return this.self.getContent()
  }

  public setContent(content: string | any): void {
    this.self.setContent(content)
  }

  public setPosition(lngLat: LngLat): void {
    this.position = lngLat
  }

  public getPosition(): LngLat {
    return this.position as LngLat
  }

  public setMap(map: Map | null): void {
    this.map = map ?? undefined
    if (map) {
      this.open()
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

  public setOffset(_offset: Offset) {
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
