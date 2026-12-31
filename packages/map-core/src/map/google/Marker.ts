import { getVendorNamespace } from '../vendor-ns'
import { createClickPayload, unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import type { IMarker } from '../interface/IMarker'
import Basic from '../base/Basic'
import LngLat from './LngLat'
import util from './util'
import Map from './Map'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'
import Pixel from './Pixel'

export default class Marker extends Basic implements IMarker {
  public readonly vendor = 'google' as const
  static get defaultAdapter() {
    return {}
  }

  private map?: Map
  private listeners: Array<{
    method: string
    callback: (e: any) => void
    context: any
    handle: any
  }> = []

  constructor(adapter: IMarkerAdapter) {
    super()
    const {
      onClick,
      map,
      position,
      offset,
      icon,
      angle,
    } = adapter
    const param: any = {
      rotation: angle,
    }
    if (map) {
      param.map = unwrapVendorMap(map, 'google')
      this.map = map as Map
    }
    if (position) {
      param.position = unwrapVendorLngLat(position, 'google', LngLat)
    }
    if (offset) {
      param.offset = offset.getOrg()
    }
    if (icon) {
      if (typeof icon === 'string') {
        param.icon = { url: icon }
      } else {
        param.icon = {
          url: icon.url,
          anchor: icon.anchor?.getOrg(),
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
    if (this.self.setZIndex) {
      this.self.setZIndex(index)
    } else {
      this.self.setzIndex?.(index)
    }
  }

  public setPosition(lngLat: LngLat) {
    this.self.setPosition(unwrapVendorLngLat(lngLat, 'google', LngLat))
  }

  public getPosition() {
    return util.convertLngLat(this.self.getPosition())
  }

  public setContent(content: string) {
    this.self.setLabel({ text: content })
  }

  public resumeMove() {
    throw new Error('not supported by google maps Marker')
  }

  public stopMove() {
    throw new Error('not supported by google maps Marker')
  }

  public pauseMove() {
    throw new Error('not supported by google maps Marker')
  }

  public moveAlong(_lngLats: LngLat[], _speed: number) {
    throw new Error('not supported by google maps Marker')
  }

  public setMap(map: Map | null): void {
    if (map) {
      const orgMap = unwrapVendorMap(map, 'google')
      this.map = map
      this.self.setMap(orgMap)
      this.map.setMapCache(this)
    } else {
      this.self.setMap(null)
      this.map?.removeMapCache(this)
    }
  }

  public moveTo(_lngLat: LngLat, _time: number) {
    throw new Error('not supported by google maps Marker')
  }

  public on(method: string, callback: (e: any) => void, context?: any) {
    if (method === 'moving' || method === 'moveEnd') {
      throw new Error(`"${method}" is not supported by google maps Marker`)
    }
    if (method === 'click') {
      const handle = this.self.addListener('click', (e: any) => {
        const pt = LngLat.fromNative(e.latLng)
        const px = e?.pixel ? new Pixel(e.pixel.x, e.pixel.y) : undefined
        return callback.call(context, createClickPayload(pt, px, e))
      })
      this.listeners.push({ method, callback, context, handle })
    }
  }

  public off(method: string, callback: (e: any) => void, context?: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        if (item.handle?.remove) {
          item.handle.remove()
        } else {
          getVendorNamespace('google').event?.removeListener?.(item.handle)
        }
      }
      return !matched
    })
  }
}
