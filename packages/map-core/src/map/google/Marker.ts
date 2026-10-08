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

  private map!: Map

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
      icon,
      autoRotation,
      angle,
    } = adapter
    const param: any = {
      // autoRotation,
      rotation: angle,
    }
    if (map) {
      param.map = map.getOrg()
      this.map = map as Map
    }
    if (position) {
      param.position = position.getOrg()
    }
    if (offset) {
      param.offset = offset.getOrg()
    }
    if (icon) {
      if (typeof icon === 'string') {
        param.icon = {
          url: icon,
        }
      } else {
        param.icon = {
          url: icon.url,
          anchor: icon.anchor?.getOrg(),
          // origin: icon.origin?.getOrg(),
          size: icon.size?.getOrg(),
        }
      }
    }
    this.self = new (getVendorNamespace('google').Marker)(param)

    if (this.map) {
      this.map.setMapCache(this)
    }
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
    this.self.setLabel({ label: { text: content } })
  }

  public resumeMove() {
    throw new Error('not work')
    this.self.resumeMove()
  }

  public stopMove() {
    throw new Error('not work')
    this.self.stopMove()
  }

  public pauseMove() {
    throw new Error('not work')
    this.self.pauseMove()
  }

  public moveAlong(lngLats: LngLat[], speed: number) {
    throw new Error('not work')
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
    throw new Error('not work')
    this.self.moveTo(lngLat.getOrg(), time)
  }

  public on(method: string, callback: (e: any) => void, context: any) {
    if (method === 'moving') {
      throw new Error('not work')
      this.self.addListener('moving', callback)
    }
    if (method === 'moveend') {
      throw new Error('not work')
      this.self.addListener('moveend', callback)
    }
    if (method === 'click') {
      this.self.addListener('click', (e: any) => {
        return callback({
          latLng: new LngLat(e.latLng.lng(), e.latLng.lat()),
          pixel: new Pixel(e.pixel.x, e.pixel.y),
        })
      })
    }
  }

  public off(method: string, callback: (e: any) => void, context: any) {
    if (method === 'moving') {
      this.self.removeListener(callback)
    }
    if (method === 'moveend') {
      this.self.removeListener(callback)
    }
    if (method === 'click') {
      this.self.removeListener('click', callback)
    }
  }

}
