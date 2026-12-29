import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import util from './util'
import Map from './Map'
import LngLat from './LngLat'
import Basic from '../base/Basic'
import type { IMarker } from '../interface/IMarker'
import type { IMap } from '../interface/IMap'
import Pixel from './Pixel'
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'

export default class Marker extends Basic implements IMarker {
  public readonly vendor = 'qqmap' as const
  static get defaultAdapter() {
    return {}
  }

  private listeners: Array<{
    method: string
    callback: (e: any) => void
    context: any
    handle: any
  }> = []
  private map?: Map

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
      param.map = unwrapVendorMap(map, 'qqmap')
      this.map = map as Map
    }
    if (position) {
      param.position = unwrapVendorLngLat(position, 'qqmap', LngLat)
    }
    if (content) {
      param.content = content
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
        param.rotation = angle
      }
      if (icon) {
        if (typeof icon === 'string') {
          param.icon = new (getVendorNamespace('qqmap').MarkerImage)(icon)
        } else {
          param.icon = new (getVendorNamespace('qqmap').MarkerImage)(
            icon.url,
            icon.size?.getOrg(),
            null,
            icon.anchor?.getOrg(),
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
    this.self.setPosition(unwrapVendorLngLat(lngLat, 'qqmap', LngLat))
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
    this.self.moveAlong(
      lngLats.map((lngLat) => lngLat.getOrg()),
      speed,
    )
  }

  public setMap(map: IMap | null): void {
    if (map) {
      const orgMap = unwrapVendorMap(map, 'qqmap')
      this.map = map as Map
      this.self.setMap(orgMap)
      this.map.setMapCache(this)
    } else {
      this.self.setMap(null)
      this.map?.removeMapCache(this)
    }
  }

  public moveTo(lngLat: LngLat, time: number) {
    this.self.moveTo(lngLat.getOrg(), time)
  }

  public on(method: string, callback: (e: any) => void, context: any) {
    const addListener = getVendorNamespace('qqmap').event.addListener
    let handle: any
    if (method === 'moving') {
      handle = addListener(this.self, 'moving', ({ passedLatlngs }: { passedLatlngs: any[] }) => {
        const lngLatsTemp = (passedLatlngs ?? []).map(
          (lngLat) => new LngLat(lngLat.getLng(), lngLat.getLat()),
        )
        callback.apply(context, [{ passedPath: lngLatsTemp }])
      })
    } else if (method === 'moveend') {
      handle = addListener(this.self, 'moveend', (e: any) => callback.call(context, e))
    } else if (method === 'click') {
      handle = addListener(this.self, 'click', (e: any) => {
        const lng = typeof e.latLng.getLng === 'function' ? e.latLng.getLng() : e.latLng.lng
        const lat = typeof e.latLng.getLat === 'function' ? e.latLng.getLat() : e.latLng.lat
        return callback.call(context, {
          latLng: new LngLat(lng, lat),
          pixel: new Pixel(e.pixel.x, e.pixel.y),
        })
      })
    }
    if (!handle) return
    this.listeners.push({ method, callback, context, handle })
  }

  public off(method: string, callback: (e: any) => void, context: any) {
    const removeListener = getVendorNamespace('qqmap').event.removeListener
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched && item.handle) {
        removeListener(item.handle)
      }
      return !matched
    })
  }
}
