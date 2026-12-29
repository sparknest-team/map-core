import { getVendorNamespace } from '../vendor-ns'
import { getBoundsFromPoints } from '../base/bounds'
import util from './util'
import LngLat from './LngLat'
import Bounds from './Bounds'
import Pixel from './Pixel'
import type { IMap, IMapAdapter } from '../interface'
import Basic from '../base/Basic'
import { bd09ToGcj02, gcj02ToBd09 } from '../base/location'

interface BmapListenerRecord {
  method: string
  eventName: string
  callback: (e?: any) => void
  context: any
  handler: (e?: any) => void
}

export default class Map extends Basic implements IMap {
  public readonly vendor = 'bmapgl' as const
  static get defaultAdapter() {
    return {}
  }

  private listeners: BmapListenerRecord[] = []

  constructor(adapter: IMapAdapter) {
    super()
    const params: any = {
      zoomEnable: true,
      resizeEnable: true,
    }
    if (typeof adapter.container === 'string') {
      const dom = document.getElementById(adapter.container)
      dom?.classList.add('sparknest-map-wrapper')
    } else if (adapter.container instanceof HTMLElement) {
      adapter.container.classList.add('sparknest-map-wrapper')
    }
    this.self = new (getVendorNamespace('bmapgl').Map)(adapter.container, params)
    if (adapter.center) {
      const center = adapter.center
      const [lng, lat] = gcj02ToBd09([center.getLng(), center.getLat()])
      // BMapGL 需要调用 centerAndZoom 初始化
      this.self.centerAndZoom(new LngLat(lng, lat).getOrg(), adapter.zoom ?? 15)
    }
    // 默认开启拖拽与滚轮/双击缩放，仅显式传 false 时禁用，与其余厂商行为一致
    if (adapter.dragEnable === false) {
      this.self.disableDragging()
    } else {
      this.self.enableDragging()
    }
    if (adapter.keyboardEnable) {
      this.self.enableKeyboard()
    } else {
      this.self.disableKeyboard()
    }
    const enableWheel =
      this.isExist(adapter.zoomEnable) ? Boolean(adapter.zoomEnable) : adapter.scrollWheelZoom !== false
    if (enableWheel) {
      this.self.enableScrollWheelZoom()
    } else {
      this.self.disableScrollWheelZoom()
    }
    const enableDblClick =
      this.isExist(adapter.zoomEnable) ? Boolean(adapter.zoomEnable) : adapter.doubleClickZoom !== false
    if (enableDblClick) {
      this.self.enableDoubleClickZoom()
    } else {
      this.self.disableDoubleClickZoom()
    }
    if (adapter.zoomControl) {
      this.addControl('zoom')
    }
  }

  public getDistance(lngLat1: LngLat, lngLat2: LngLat) {
    const lngLat1Local = lngLat1.getOrg()
    const lngLat2Local = lngLat2.getOrg()
    return this.self.getDistance(lngLat1Local, lngLat2Local)
  }

  public addControl(type: string) {
    switch (type) {
      case 'zoom':
        this.self.addControl(new (getVendorNamespace('bmapgl').ZoomControl)({ anchor: 0 }))
        break
      case 'scale':
        this.self.addControl(new (getVendorNamespace('bmapgl').ScaleControl)())
        break
      default:
        break
    }
  }

  public on(method: string, callback: (e?: any) => void, context: any) {
    let eventName = ''
    let handler: ((e?: any) => void) | undefined
    if (method === 'tilesloaded' || method === 'zoomend' || method === 'moveend') {
      eventName = method
      handler = () => {
        callback.apply(context)
      }
    } else if (method === 'click') {
      eventName = 'click'
      handler = (e: any) => {
        const pt = e?.latlng ?? e?.point
        const [lng, lat] = pt ? bd09ToGcj02([pt.lng, pt.lat]) : [0, 0]
        callback.apply(context, [
          {
            lngLat: new LngLat(lng, lat),
          },
        ] as any)
      }
    }
    if (!eventName || !handler) return
    this.self.addEventListener(eventName, handler)
    this.listeners.push({ method, eventName, callback, context, handler })
  }

  public off(method: string, callback: (e?: any) => void, context: any) {
    this.listeners = this.listeners.filter((item) => {
      const matched =
        item.method === method &&
        item.callback === callback &&
        (context === undefined || item.context === context)
      if (matched) {
        this.self.removeEventListener(item.eventName, item.handler)
      }
      return !matched
    })
  }

  public clearInfoWindow() {
    this.self.closeInfoWindow?.()
  }

  public clearMap() {
    this.self.clearOverlays ? this.self.clearOverlays() : this.self.clearMap?.()
  }

  public destroy() {
    for (const item of this.listeners) {
      this.self.removeEventListener?.(item.eventName, item.handler)
    }
    this.listeners = []
    this.self.destroy?.()
  }

  public getZoom() {
    return this.self.getZoom()
  }

  public setZoom(level: number) {
    this.self.setZoom(level)
  }

  public setCenter(lngLat: LngLat) {
    const [lng, lat] = gcj02ToBd09([lngLat.getLng(), lngLat.getLat()])
    this.self.setCenter(new LngLat(lng, lat).getOrg())
  }

  public getCenter() {
    const lngLatLocal = this.self.getCenter()
    // 转换成 GCJ02 坐标系
    const [lng, lat] = bd09ToGcj02([lngLatLocal.lng, lngLatLocal.lat])
    return new LngLat(lng, lat)
  }

  public getContainer(): HTMLElement {
    return this.self.getContainer()
  }

  public getBounds() {
    const b = this.self.getBounds()
    const swRaw = b.getSouthWest()
    const neRaw = b.getNorthEast()
    const [swLng, swLat] = bd09ToGcj02([swRaw.lng, swRaw.lat])
    const [neLng, neLat] = bd09ToGcj02([neRaw.lng, neRaw.lat])
    return new Bounds(new LngLat(swLng, swLat), new LngLat(neLng, neLat))
  }

  public setBounds(bounds: Bounds) {
    const sw = bounds.getSouthWest()
    const ne = bounds.getNorthEast()
    const [swLng, swLat] = gcj02ToBd09([sw.getLng(), sw.getLat()])
    const [neLng, neLat] = gcj02ToBd09([ne.getLng(), ne.getLat()])
    if (this.self.setViewport) {
      this.self.setViewport([new LngLat(swLng, swLat).getOrg(), new LngLat(neLng, neLat).getOrg()])
    } else {
      this.self.setBounds?.(new Bounds(new LngLat(swLng, swLat), new LngLat(neLng, neLat)).getOrg())
    }
  }

  public getBoundsFromPoints(points: Array<[number, number]>) {
    return getBoundsFromPoints('bmapgl', points)
  }

  public geocoder(lngLat: LngLat) {
    return new Promise((resolve, reject) => {
      const geocoder = new (getVendorNamespace('bmapgl').Geocoder)()
      const [bLng, bLat] = gcj02ToBd09([lngLat.getLng(), lngLat.getLat()])
      geocoder.getLocation(new LngLat(bLng, bLat).getOrg(), (result: any) => {
        const comp = result?.addressComponents ?? result?.content?.address_detail
        if (result && (result.address || comp)) {
          let city = comp?.city ?? null
          if (city === '') {
            city = comp?.district ?? null
          }
          resolve({
            address: result.address ?? '',
            addressComponent: {
              country: comp?.country ?? null,
              province: comp?.province ?? null,
              city,
              district: comp?.district ?? null,
              street: comp?.street ?? null,
              streetNumber: comp?.streetNumber ?? comp?.street_number ?? null,
            },
          })
        } else {
          reject(new Error('geocoder error'))
        }
      })
    })
  }

  public fromPixelToLngLat(pixel: Pixel) {
    return util.convertLngLat(
      this.self.pixelToLngLat(pixel.getOrg(), this.self.getZoom()),
    )
  }

  public formLngLatToPixel(lngLat: LngLat) {
    return util.convertPixel(
      this.self.lnglatToPixel(lngLat.getOrg(), this.self.getZoom()),
    )
  }
}
