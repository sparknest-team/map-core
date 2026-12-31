import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { IInfoWindow } from '../interface/IInfoWindow'
import type { IInfoWindowAdapter } from '../interface/IInfoWindowAdapter'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IOffset } from '../interface/IOffset'
import LngLat from './LngLat'
import type Map from './Map'

function serializeContent(content: any): string {
  if (typeof content === 'string') return content
  if (content && typeof content === 'object' && typeof content.outerHTML === 'string') {
    return content.outerHTML
  }
  return content == null ? '' : String(content)
}

export default class InfoWindow extends Basic implements IInfoWindow {
  public readonly vendor = 'qqmapgl' as const

  private map?: Map
  private position?: LngLat
  private contentStr = ''
  private arrowOrientation = 'BC'
  private autoAdjust = false

  constructor(adapter: IInfoWindowAdapter) {
    super()
    const ns = getVendorNamespace('qqmapgl')
    this.contentStr = serializeContent(adapter.content)
    this.arrowOrientation = adapter.arrowOrientation ?? 'BC'
    this.autoAdjust = Boolean(adapter.autoAdjust)
    if (adapter.position) {
      this.position =
        adapter.position instanceof LngLat
          ? adapter.position
          : new LngLat(adapter.position.getLng(), adapter.position.getLat())
    }
    const nativeMap = adapter.map ? unwrapVendorMap(adapter.map, 'qqmapgl') : null
    if (adapter.map) {
      this.map = adapter.map as Map
      this.map.registerInfoWindow(this)
    }

    const params: Record<string, any> = {
      map: nativeMap,
      content: this.contentStr,
    }
    if (this.position) {
      params.position = unwrapVendorLngLat(this.position, 'qqmapgl', LngLat)
    }
    if (adapter.offset) {
      params.offset = { x: adapter.offset.getWidth(), y: adapter.offset.getHeight() }
    }

    this.self = new ns.InfoWindow(params)
    // TMap.InfoWindow 创建后默认打开；与其余四端对齐：仅显式调用 open() 后才展示
    this.self.close?.()
  }

  public open(): void {
    this.self.open?.()
  }

  public close(): void {
    this.self.close?.()
  }

  public getContent(): string {
    return this.contentStr
  }

  public setContent(content: string | Document): void {
    this.contentStr = serializeContent(content)
    this.self.setContent?.(this.contentStr)
  }

  public setPosition(lngLat: ILngLat): void {
    this.position =
      lngLat instanceof LngLat ? lngLat : new LngLat(lngLat.getLng(), lngLat.getLat())
    this.self.setPosition?.(unwrapVendorLngLat(this.position, 'qqmapgl', LngLat))
  }

  public getPosition(): ILngLat {
    return this.position ?? new LngLat(0, 0)
  }

  public setMap(map: IMap | null): void {
    if (map) {
      const nativeMap = unwrapVendorMap(map, 'qqmapgl')
      if (this.map && this.map !== map) {
        this.map.unregisterInfoWindow(this)
      }
      this.map = map as Map
      this.map.registerInfoWindow(this)
      this.self.setMap?.(nativeMap)
    } else {
      this.self.close?.()
      this.self.setMap?.(null)
      this.map?.unregisterInfoWindow(this)
      this.map = undefined
    }
  }

  public getArrowOrientation(): string {
    return this.arrowOrientation
  }

  public setAutoAdjust(autoAdjust: boolean): void {
    this.autoAdjust = autoAdjust
  }

  public getAutoAdjust(): boolean {
    return this.autoAdjust
  }

  public setOffset(offset: IOffset): void {
    this.self.setOffset?.({ x: offset.getWidth(), y: offset.getHeight() })
  }

  public destroy(): void {
    this.setMap(null)
    this.self.destroy?.()
  }
}
