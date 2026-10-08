import { getVendorNamespace } from '../vendor-ns'
import util from './util'
import Map from './Map'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IMarker } from '../interface/IMarker'
import type { IMap } from '../interface/IMap'
import Pixel from './Pixel'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'

export default class Marker extends Basic implements IMarker {
  static get defaultAdapter() {
    return {}
  }

  private listenerMoving: any
  private listenerMoveend: any
  private clickMoveend: any
  private map!: Map

  constructor(adapter: IMarkerAdapter) {
    super()
    const {
      onClick,
      map,
      position,
      content,
      autoRotation,
      angle,
      icon,
    } = adapter
    const param: any = {
      visible: true,
    }
    if (map) {
      param.map = map.getOrg()
      this.map = map as Map
    }
    if (position) {
      param.position = position.getOrg()
    }
    // 如果想用 icon 等属性，在此处进行拓展，初始化为 Marker.mVendor.Marker
    if (content) {
      if (autoRotation) {
        param.rotation = angle
      }
      this.self = new (getVendorNamespace('qqmap').Label)(param)
    } else {
      param.style = {
        border: '0 none;',
        padding: '0',
        backgroundColor: 'transparent;',
      }
      if (autoRotation) {
        param.autoRotation = autoRotation
      }
      if (autoRotation) {
        param.rotation = angle
      }
      if (icon) {
        if (typeof icon === 'string') {
          param.icon = new (getVendorNamespace('qqmap').MarkerImage)(
            icon,
          )
        } else {
          param.icon = new (getVendorNamespace('qqmap').MarkerImage)(
            icon.url,
            icon.size?.getOrg(),
            null, // icon.origin?.getOrg()
            icon.anchor?.getOrg(), // anchor
          )
        }
      }
      this.self = new (getVendorNamespace('qqmap').Marker)(param)
    }
    if (this.map) {
      this.map.setMapCache(this)
    }
    if (onClick) {
      this.on('click', onClick, this)
    }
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

  public setMap(map: IMap | null): void {
    if (map) {
      this.map = map as Map
      this.self.setMap(map.getOrg())
      this.map.setMapCache(this)
    } else {
      this.self.setMap(null)
      this.map.removeMapCache(this)
    }
  }

  public moveTo(lngLat: LngLat, time: number) {
    this.self.moveTo(lngLat.getOrg(), time)
  }

  public on(method: string, callback: (e: any) => void, context: any) {
    if (method === 'moving') {
      this.listenerMoving = callback
      getVendorNamespace('qqmap').event.addListener(this.self, 'moving', ({ passedLatlngs }: { passedLatlngs: any[] }) => {
        const lngLatsTemp = [] as any[]
        passedLatlngs.forEach((lngLat) => {
          lngLatsTemp.push(new LngLat(lngLat.getLng(), lngLat.getLat()))
        })
        callback.apply(context, [{ passedPath: lngLatsTemp }])
      })
    }
    if (method === 'moveend') {
      this.listenerMoveend = callback
      getVendorNamespace('qqmap').event.addListener(this.self, 'moveend', callback)
    }
    if (method === 'click') {
      const fun = (e: any) => {
        return callback({
          latLng: new LngLat(e.latLng.lng, e.latLng.lat),
          pixel: new Pixel(e.pixel.x, e.pixel.y),
        })
      }
      getVendorNamespace('qqmap').event.addListener(this.self, 'click', fun)
      this.clickMoveend = fun
    }
  }

  public off(method: string, callback: (e: any) => void, context: any) {
    if (method === 'moving') {
      getVendorNamespace('qqmap').event.removeListener(this.listenerMoving)
      this.listenerMoving = null
    }
    if (method === 'moveend') {
      getVendorNamespace('qqmap').event.removeListener(this.listenerMoveend)
      this.listenerMoveend = null
    }
    if (method === 'click') {
      getVendorNamespace('qqmap').event.removeListener(this.listenerMoveend)
      this.clickMoveend = null
    }
  }
}
