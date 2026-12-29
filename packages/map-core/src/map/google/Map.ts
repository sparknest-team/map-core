import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import { unwrapVendorLngLat } from '../base/interop'
import util from './util'
import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'
import Basic from '../base/Basic'
import type { ILngLat, IMap, IMapAdapter } from '../interface'
import Marker from './Marker'
import Polyline from './Polyline'
import { styles } from './styles'

interface GoogleListenerRecord {
  method: string
  callback: (e?: any) => void
  context: any
  handle: any
  timer?: ReturnType<typeof setTimeout>
}

export default class Map extends Basic implements IMap {
  public readonly vendor = 'google' as const
  static get defaultAdapter() {
    return {}
  }

  private center: LngLat
  private listeners: GoogleListenerRecord[] = []
  private markerCache = [] as Marker[]
  private polylineCache = [] as Polyline[]

  constructor(adapter: IMapAdapter) {
    super()
    const params: any = {
      disableDefaultUI: true,
    }
    if (this.isExist(adapter.mapStyle)) {
      if (typeof adapter.mapStyle === 'string' && (styles as any)[adapter.mapStyle]) {
        params.styles = (styles as any)[adapter.mapStyle]
      } else {
        params.styles = adapter.mapStyle
      }
    }
    if (this.isExist(adapter.zoom)) {
      params.zoom = adapter.zoom
    }
    if (adapter.center) {
      params.center = unwrapVendorLngLat(adapter.center, 'google', LngLat)
    }
    if (this.isExist(adapter.dragEnable)) {
      params.gestureHandling = adapter.dragEnable ? 'auto' : 'none'
    }
    if (this.isExist(adapter.keyboardEnable)) {
      params.keyboardShortcuts = adapter.keyboardEnable
    }
    if (!this.isExist(adapter.zoomEnable)) {
      if (this.isExist(adapter.scrollWheelZoom)) {
        params.scrollwheel = adapter.scrollWheelZoom
      }
      if (this.isExist(adapter.doubleClickZoom)) {
        params.disableDoubleClickZoom = !adapter.doubleClickZoom
      }
      params.zoomControl = adapter.zoomEnable
    } else {
      params.zoomControl = adapter.zoomEnable
      params.scrollwheel = adapter.zoomEnable
      params.disableDoubleClickZoom = !adapter.zoomEnable
    }

    let container: HTMLElement | null | undefined
    if (typeof adapter.container === 'string') {
      container = document.getElementById(adapter.container)
      container?.classList.add('sparknest-map-wrapper', 'google-map-wrapper')
    } else if (adapter.container instanceof HTMLElement) {
      adapter.container.classList.add('sparknest-map-wrapper', 'google-map-wrapper')
      container = adapter.container
    }
    this.self = new (getVendorNamespace('google').Map)(container, params)
    // google SDK（v=weekly）异步初始化：首帧渲染前 getCenter() 返回 undefined，
    // 因此初始中心缓存调用方传入值，getCenter() 未就绪时回退缓存
    this.center = adapter.center as LngLat
  }

  public setMapCache(cache: Marker | Polyline) {
    if (cache instanceof Marker && this.markerCache.indexOf(cache) === -1) {
      this.markerCache.push(cache)
    }
    if (cache instanceof Polyline && this.polylineCache.indexOf(cache) === -1) {
      this.polylineCache.push(cache)
    }
  }

  public removeMapCache(cache: Marker | Polyline) {
    if (cache instanceof Marker) {
      const idx = this.markerCache.indexOf(cache)
      if (idx !== -1) this.markerCache.splice(idx, 1)
    }
    if (cache instanceof Polyline) {
      const idx = this.polylineCache.indexOf(cache)
      if (idx !== -1) this.polylineCache.splice(idx, 1)
    }
  }

  public getDistance(lngLat1: LngLat, lngLat2: LngLat) {
    const lngLat1Local = lngLat1.getOrg()
    const lngLat2Local = lngLat2.getOrg()
    const spherical = getVendorNamespace('google').geometry?.spherical
    if (spherical?.computeDistanceBetween) {
      return spherical.computeDistanceBetween(lngLat1Local, lngLat2Local)
    }
    return lngLat1Local.distance(lngLat2Local)
  }

  public addControl(_type: string) {}

  private removeHandle(record: GoogleListenerRecord) {
    if (record.timer) {
      clearTimeout(record.timer)
      record.timer = undefined
    }
    if (record.handle?.remove) {
      record.handle.remove()
    } else {
      getVendorNamespace('google').event?.removeListener?.(record.handle)
    }
  }

  public on(method: string, callback: (e?: any) => void, context: any) {
    const record: GoogleListenerRecord = { method, callback, context, handle: null }
    if (method === 'tilesloaded') {
      record.handle = this.self.addListener('tilesloaded', () => callback.apply(context))
    } else if (method === 'zoomend') {
      record.handle = this.self.addListener('zoom_changed', () => callback.apply(context))
    } else if (method === 'moveend') {
      record.handle = this.self.addListener('center_changed', () => {
        const nextCenter = this.getCenter()
        if (this.center && nextCenter && this.center.equals(nextCenter)) {
          return
        }
        this.center = nextCenter
        if (record.timer) clearTimeout(record.timer)
        record.timer = setTimeout(() => {
          record.timer = undefined
          callback.apply(context)
        }, 300)
      })
    } else if (method === 'click') {
      record.handle = this.self.addListener('click', (e: any) => {
        if (e?.latLng) {
          const lng = typeof e.latLng.lng === 'function' ? e.latLng.lng() : e.latLng.lng
          const lat = typeof e.latLng.lat === 'function' ? e.latLng.lat() : e.latLng.lat
          callback.apply(context, [{ lngLat: new LngLat(lng, lat) }] as any)
        } else {
          callback.apply(context, [e] as any)
        }
      })
    } else {
      return
    }
    this.listeners.push(record)
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.removeHandle(item)
      }
      return !matched
    })
  }

  public destroy() {
    this.listeners.forEach((item) => this.removeHandle(item))
    this.listeners = []
    this.clearMap()
    this.markerCache = []
    this.polylineCache = []
  }

  public clearMap() {
    ;[...this.polylineCache].forEach((item) => {
      item.setMap(null)
    })
    ;[...this.markerCache].forEach((item) => {
      item.setMap(null)
    })
  }

  public clearInfoWindow() {}

  public getZoom() {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: ILngLat) {
    this.center = lngLat instanceof LngLat ? lngLat : new LngLat(lngLat.getLng(), lngLat.getLat())
    this.self.setCenter(unwrapVendorLngLat(lngLat, 'google', LngLat))
  }

  public getCenter() {
    const lngLatLocal = this.self.getCenter()
    // SDK 未完成首次渲染时 getCenter() 为 undefined，回退到缓存中心
    if (!lngLatLocal || typeof lngLatLocal.lng !== 'function') {
      return this.center
    }
    const result = new LngLat(lngLatLocal.lng(), lngLatLocal.lat())
    this.center = result
    return result
  }

  public getContainer(): HTMLElement {
    return this.self.getDiv ? this.self.getDiv() : this.self.getContainer()
  }

  public getBounds() {
    return util.convertBounds(this.self.getBounds())
  }

  public setBounds(bounds: Bounds) {
    this.self.fitBounds(bounds.getOrg())
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('google', points)
  }

  public geocoder(lngLat: LngLat) {
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('google').Geocoder)()
      geocoder.geocode({ location: lngLat.getOrg() }, (results: any, status: any) => {
        if (status === 'OK' && results?.[0]) {
          const select = results[0]
          resolve({
            address: select.formatted_address,
            addressComponent: {
              country: null,
              province: null,
              city: null,
              district: null,
              street: null,
              streetNumber: null,
            },
          })
        } else {
          reject(new Error(`geocoder error${status ? `: ${status}` : ''}`))
        }
      })
    })
  }

  public fromPixelToLngLat(pixel: Pixel) {
    return util.convertLngLat(this.self.pixelToLngLat(pixel.getOrg(), this.self.getZoom()))
  }

  public formLngLatToPixel(lngLat: LngLat) {
    return util.convertPixel(this.self.lnglatToPixel(lngLat.getOrg(), this.self.getZoom()))
  }
}
