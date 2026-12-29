import type { IInfoWindow } from '../interface/IInfoWindow'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IOffset } from '../interface/IOffset'
import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type InfoWindowAdapter from './InfoWindowAdapter'
import { ensureOverlayInfoWindowCtor } from './custom/OverlayInfoWindow'
import util from './util'
import Pixel from './Pixel'

export default class InfoWindow extends Basic implements IInfoWindow {
  public readonly vendor = 'qqmap' as const
  private autoAdjust: boolean = false
  private map?: IMap

  constructor(adapter: InfoWindowAdapter) {
    super()
    this.autoAdjust = adapter.autoAdjust || this.autoAdjust
    this.map = adapter.map
    const ns = getVendorNamespace('qqmap')
    const OverlayCtor = ensureOverlayInfoWindowCtor(ns)
    this.self = new OverlayCtor(this.getDefault(adapter))
    if (adapter.map) {
      this.self.setMap?.(unwrapVendorMap(adapter.map, 'qqmap'))
    }
  }

  public open(): void {
    this.self.open()
    this.autoAdjustWindow()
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

  public setPosition(lngLat: ILngLat): void {
    this.self.setPosition(unwrapVendorLngLat(lngLat, 'qqmap', LngLat))
  }

  public getPosition(): ILngLat {
    return util.convertLngLat(this.self.getPosition())
  }

  public setMap(map: IMap | null): void {
    this.map = map ?? undefined
    if (map) {
      this.self.setMap?.(unwrapVendorMap(map, 'qqmap'))
    } else {
      this.self.setMap?.(null)
    }
  }

  public getArrowOrientation() {
    return this.self.getArrowOrientation()
  }

  public setAutoAdjust(autoAdjust: boolean) {
    this.autoAdjust = autoAdjust
  }

  public getAutoAdjust() {
    return this.autoAdjust
  }

  public setOffset(offset: IOffset) {
    this.self.setOffset(offset)
  }

  private getDefault(adapter: InfoWindowAdapter): any {
    const params: any = {
      autoAdjust: adapter.autoAdjust || this.autoAdjust,
    }
    if (adapter.arrowOrientation) {
      params.arrowOrientation = adapter.arrowOrientation
    }
    if (adapter.offset) {
      params.offset = adapter.offset.getOrg()
    }
    if (adapter.content) {
      params.content = adapter.content
    }
    if (adapter.position) {
      params.position = unwrapVendorLngLat(adapter.position, 'qqmap', LngLat)
    }
    if (adapter.position) {
      params.onInit = () => {
        this.open()
      }
    }
    return params
  }

  private autoAdjustWindow() {
    if (this.autoAdjust && this.map) {
      const overlayProjection = this.self.getProjection()
      // 返回覆盖物容器的相对像素坐标
      const pixelOrg = overlayProjection.fromLatLngToDivPixel(this.map.getCenter().getOrg())
      const pixel: { x: number, y: number } = {
        x: 0,
        y: 0,
      }
      const transform = this.self.contentWrapper.parentNode.parentNode.parentNode.style.transform
      const str = transform.replace(/matrix\(/g, '').replace(/\)/g, '')
      const array: any = str.split(',')
      pixel.x = parseInt(array[4], 10) + this.self.contentWrapper.offsetLeft
      pixel.y = parseInt(array[5], 10) + this.self.contentWrapper.offsetTop

      const infoWindowBounds: {
        northWestX: number,
        northWestY: number,
        southEastX: number,
        southEastY: number,
      } = {
        northWestX: pixel.x,
        northWestY: pixel.y,
        southEastX: pixel.x + this.self.contentWrapper.offsetWidth,
        southEastY: pixel.y + this.self.contentWrapper.offsetHeight,
      }
      const mapBounds: {
        northWestX: number,
        northWestY: number,
        southEastX: number,
        southEastY: number,
      } = {
        northWestX: 0,
        northWestY: 0,
        southEastX: this.map.getContainer().offsetWidth,
        southEastY: this.map.getContainer().offsetHeight,
      }

      let diffX: number = 0
      let diffY: number = 0
      let needMove = false
      const padding = 10
      if (infoWindowBounds.northWestX < mapBounds.northWestX) {
        diffX = mapBounds.northWestX - infoWindowBounds.northWestX + padding
        needMove = true
      } else if (infoWindowBounds.southEastX > mapBounds.southEastX) {
        diffX = mapBounds.southEastX - infoWindowBounds.southEastX - padding
        needMove = true
      }
      if (infoWindowBounds.northWestY < mapBounds.northWestY) {
        diffY = mapBounds.northWestY - infoWindowBounds.northWestY + padding
        needMove = true
      }
      if (needMove) {
        const lngLat = util.convertLngLat(
          overlayProjection.fromDivPixelToLatLng(
            new Pixel(pixelOrg.x - diffX, pixelOrg.y - diffY).getOrg(),
          ),
        )
        this.map.setCenter(lngLat)
      }
    }
  }

}
