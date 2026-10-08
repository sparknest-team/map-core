import { getVendorNamespace } from '../vendor-ns'
import type { IMarker } from '../interface/IMarker'
import Basic from '../base/Basic'
import LngLat from './LngLat'
import util from './util'
import Map from './Map'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'
import Pixel from './Pixel'

export default class Marker extends Basic implements IMarker {
  static get defaultAdapter() {
    return {}
  }

  /**
   *
   * ../..param {IAdapter} adapter
   */
  constructor(adapter: IMarkerAdapter) {
    super()
    const {
      onClick,
      map,
      position,
      offset,
      content,
      autoRotation,
      angle,
      icon,
    } = adapter
    const param: any = {
      content,
      autoRotation,
      angle,
    }
    if (map) {
      param.map = map.getOrg()
    }
    if (position) {
      param.position = position.getOrg()
    }
    if (offset) {
      param.offset = offset.getOrg()
    }
    if (icon) {
      if (typeof icon === 'string') {
        param.icon = icon
      } else {
        param.icon = new (getVendorNamespace('amap').Icon)({
          size: icon.size?.getOrg(),    // 图标尺寸
          imageSize: icon.size?.getOrg(),  // 根据所设置的大小拉伸或压缩图片
          image: icon.url,  // Icon的图像
          imageOffset: new Pixel(0, 0).getOrg(),  // 图像相对展示区域的偏移量，适于雪碧图等
        })
        // 如果有icon的时候，重置 offset 和 anchor
        param.offset = new Pixel(icon.anchor?.getX() as number, 0).getOrg()
        param.anchor = 'bottom-left'
      }
    }
    this.self = new (getVendorNamespace('amap').Marker)(param)

    if (onClick) {
      this.on('click', onClick, this)
    }
  }

  public setZIndex(index: number) {
    this.self.setzIndex(index)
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

  public resumeMove() {
    this.self.resumeMove()
  }

  public stopMove() {
    this.self.stopMove()
  }

  public pauseMove() {
    this.self.pauseMove()
  }

  public moveAlong(lngLats: LngLat[], speed: number) {
    const lngLatsTemp = [] as any[]
    lngLats.forEach((lngLat: LngLat) => {
      lngLatsTemp.push(lngLat.getOrg())
    })
    this.self.moveAlong(lngLatsTemp, speed)
  }

  public setMap(map: Map | null): void {
    if (map) {
      this.self.setMap(map.getOrg())
    } else {
      this.self.setMap(null)
    }
  }

  public moveTo(lngLat: LngLat, time: number) {
    this.self.moveTo(lngLat.getOrg(), time)
  }

  public on(method: string, callback: (e: any) => void, context: any) {
    if (method === 'moving') {
      this.self.on('moving', ({ passedPath }: { passedPath: any[] }) => {
        const lngLatsTemp = [] as any[]
        passedPath.forEach((lngLat) => {
          lngLatsTemp.push(new LngLat(lngLat.getLng(), lngLat.getLat()))
        })
        callback.apply(context, [{ passedPath: lngLatsTemp }])
      }, context)
    }
    if (method === 'moveend') {
      this.self.on('moveend', callback, context)
    }
    if (method === 'click') {
      this.self.on('click', (e: any) => {
        return callback({
          latLng: new LngLat(e.lnglat.lng, e.lnglat.lat),
          pixel: new Pixel(e.pixel.x, e.pixel.y),
        })
      }, context)
    }
  }

  public off(method: string, callback: (e: any) => void, context: any) {
    if (method === 'moving') {
      this.self.off('moving', (lngLats: [any]) => {
        const lngLatsTemp = [] as any[]
        lngLats.forEach((lngLat) => {
          lngLatsTemp.push(new LngLat(lngLat.getLng(), lngLat.getLat()))
        })
        callback(lngLatsTemp)
      }, context)
    }
    if (method === 'moveend') {
      this.self.off('moveend', callback, context)
    }
    if (method === 'click') {
      this.self.off('click', callback, context)
    }
  }

}
