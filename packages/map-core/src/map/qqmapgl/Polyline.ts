import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IPolyline } from '../interface/IPolyline'
import type { IPolylineAdapter } from '../interface/IPolylineAdapter'
import LngLat from './LngLat'
import type Map from './Map'
import { toRgbaColor } from './util'

let polylineSeq = 0

export default class Polyline extends Basic implements IPolyline {
  public readonly vendor = 'qqmapgl' as const

  private readonly geomId = `sparknest_qqgl_line_${++polylineSeq}`
  private readonly styleId = 'default'
  private map?: Map
  private path: ILngLat[] = []
  private strokeColor = '#3777FF'
  private strokeOpacity = 1
  private strokeWeight = 4
  private strokeStyle = 'solid'

  constructor(adapter: IPolylineAdapter) {
    super()
    if (adapter.path) {
      this.path = [...adapter.path]
    }
    if (adapter.strokeColor !== undefined) {
      this.strokeColor = adapter.strokeColor
    }
    if (adapter.strokeOpacity !== undefined) {
      this.strokeOpacity = adapter.strokeOpacity
    }
    if (adapter.strokeWeight !== undefined) {
      this.strokeWeight = adapter.strokeWeight
    }
    if (adapter.strokeStyle) {
      this.strokeStyle = adapter.strokeStyle
    }

    const ns = getVendorNamespace('qqmapgl')
    const nativeMap = adapter.map ? unwrapVendorMap(adapter.map, 'qqmapgl') : null
    if (adapter.map) {
      this.map = adapter.map as Map
      this.map.registerOverlay(this)
    }

    this.self = new ns.MultiPolyline({
      map: nativeMap,
      styles: {
        [this.styleId]: this.buildNativeStyle(),
      },
      geometries: this.path.length ? [this.buildGeometry()] : [],
    })
  }

  public getMap(): IMap {
    return this.map as IMap
  }

  public setMap(map: IMap | null): void {
    if (map) {
      const nativeMap = unwrapVendorMap(map, 'qqmapgl')
      if (this.map && this.map !== map) {
        this.map.unregisterOverlay(this)
      }
      this.map = map as Map
      this.map.registerOverlay(this)
      this.self.setMap(nativeMap)
    } else {
      this.self.setMap(null)
      this.map?.unregisterOverlay(this)
      this.map = undefined
    }
  }

  public setPath(lngLats: ILngLat[]): void {
    this.path = [...lngLats]
    const next = this.path.length ? [this.buildGeometry()] : []
    if (typeof this.self.setGeometries === 'function') {
      this.self.setGeometries(next)
    } else if (next.length && typeof this.self.updateGeometries === 'function') {
      this.self.updateGeometries(next)
    }
  }

  public getPath(): ILngLat[] {
    const geoms = this.self.getGeometries?.()
    const paths = geoms?.[0]?.paths
    if (Array.isArray(paths) && paths.length) {
      return paths.map((pt: any) => LngLat.fromNative(pt))
    }
    return this.path.map((pt) =>
      pt instanceof LngLat ? pt : new LngLat(pt.getLng(), pt.getLat()),
    )
  }

  public setStrokeColor(color: string): void {
    this.strokeColor = color
    this.refreshStyle()
  }

  public getStrokeColor(): string {
    return this.strokeColor
  }

  public setStrokeOpacity(opacity: number): void {
    this.strokeOpacity = opacity
    this.refreshStyle()
  }

  public getStrokeOpacity(): number {
    return this.strokeOpacity
  }

  public setStrokeWeight(weight: number): void {
    this.strokeWeight = weight
    this.refreshStyle()
  }

  public getStrokeWeight(): number {
    return this.strokeWeight
  }

  public setStrokeStyle(style: string): void {
    this.strokeStyle = style
    this.refreshStyle()
  }

  public getStrokeStyle(): string {
    return this.strokeStyle
  }

  private buildNativeStyle() {
    const ns = getVendorNamespace('qqmapgl')
    const isDashed = this.strokeStyle === 'dash' || this.strokeStyle === 'dashed'
    const opts: Record<string, any> = {
      color: toRgbaColor(this.strokeColor, this.strokeOpacity),
      width: this.strokeWeight,
      ...(isDashed ? { dashArray: [8, 6] } : { dashArray: [0, 0] }),
    }
    return ns.PolylineStyle ? new ns.PolylineStyle(opts) : opts
  }

  private buildGeometry() {
    return {
      id: this.geomId,
      styleId: this.styleId,
      paths: this.path.map((pt) => unwrapVendorLngLat(pt, 'qqmapgl', LngLat)),
    }
  }

  private refreshStyle(): void {
    this.self.setStyles?.({
      [this.styleId]: this.buildNativeStyle(),
    })
  }

  public destroy(): void {
    this.setMap(null)
    this.self.destroy?.()
  }
}
