import { getVendorNamespace } from '../vendor-ns'
import { createClickPayload, unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import type { IMarker } from '../interface/IMarker'
import Basic from '../base/Basic'
import LngLat from './LngLat'
import util from './util'
import Map from './Map'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'
import Pixel from './Pixel'

interface MarkerListenerRecord {
  method: string
  eventName: string
  callback: (e: any) => void
  context: any
  handler: (e: any) => void
}

export default class Marker extends Basic implements IMarker {
  public readonly vendor = 'amap' as const
  static get defaultAdapter() {
    return {}
  }

  private listeners: MarkerListenerRecord[] = []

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
      param.map = unwrapVendorMap(map, 'amap')
    }
    if (position) {
      param.position = unwrapVendorLngLat(position, 'amap', LngLat)
    }
    if (offset) {
      param.offset = offset.getOrg()
    }
    if (icon) {
      if (typeof icon === 'string') {
        param.icon = icon
      } else {
        param.icon = new (getVendorNamespace('amap').Icon)({
          size: icon.size?.getOrg(),
          imageSize: icon.size?.getOrg(),
          image: icon.url,
          imageOffset: new Pixel(0, 0).getOrg(),
        })
        if (icon.anchor) {
          param.offset = new Pixel(icon.anchor.getX(), 0).getOrg()
        }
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
    this.self.setPosition(unwrapVendorLngLat(lngLat, 'amap', LngLat))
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
    const lngLatsTemp = lngLats.map((lngLat) => lngLat.getOrg())
    this.self.moveAlong(lngLatsTemp, speed)
  }

  public setMap(map: Map | null): void {
    if (map) {
      this.self.setMap(unwrapVendorMap(map, 'amap'))
    } else {
      this.self.setMap(null)
    }
  }

  public moveTo(lngLat: LngLat, time: number) {
    this.self.moveTo(lngLat.getOrg(), time)
  }

  public on(method: string, callback: (e: any) => void, context?: any) {
    let eventName = ''
    let handler: ((e: any) => void) | undefined
    if (method === 'moving') {
      eventName = 'moving'
      handler = ({ passedPath }: { passedPath: any[] }) => {
        const lngLatsTemp = (passedPath ?? []).map((pt) => LngLat.fromNative(pt))
        callback.apply(context, [{ passedPath: lngLatsTemp }])
      }
    } else if (method === 'moveEnd') {
      eventName = 'moveend'
      handler = callback
    } else if (method === 'click') {
      eventName = 'click'
      handler = (e: any) => {
        const pt = LngLat.fromNative(e?.lnglat)
        const px = e?.pixel ? util.convertPixel(e.pixel) : undefined
        return callback.call(context, createClickPayload(pt, px, e))
      }
    }
    if (!eventName || !handler) return
    this.self.on(eventName, handler, context)
    this.listeners.push({ method, eventName, callback, context, handler })
  }

  public off(method: string, callback: (e: any) => void, context?: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.self.off(item.eventName, item.handler, item.context)
      }
      return !matched
    })
  }
}
