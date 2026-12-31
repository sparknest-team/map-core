import { getVendorNamespace } from '../vendor-ns'
import { unwrapVendorLngLat, unwrapVendorMap } from '../base/interop'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { ILngLat } from '../interface/ILngLat'
import type { IMap } from '../interface/IMap'
import type { IPolygon } from '../interface/IPolygon'
import type { IPolygonAdapter } from '../interface/IPolygonAdapter'
import Bounds from './Bounds'
import LngLat from './LngLat'
import type Map from './Map'
import { toRgbaColor } from './util'

let polygonSeq = 0

export default class Polygon extends Basic implements IPolygon {
  public readonly vendor = 'qqmapgl' as const

  private readonly geomId = `sparknest_qqgl_poly_${++polygonSeq}`
  private readonly styleId = 'default'
  private map?: Map
  private path: ILngLat[] = []

  constructor(adapter: IPolygonAdapter) {
    super()
    if (adapter.path) {
      this.path = [...adapter.path]
    }
    const ns = getVendorNamespace('qqmapgl')
    const nativeMap = adapter.map ? unwrapVendorMap(adapter.map, 'qqmapgl') : null
    if (adapter.map) {
      this.map = adapter.map as Map
      this.map.registerOverlay(this)
    }

    const isDashed = adapter.strokeStyle === 'dash' || adapter.strokeStyle === 'dashed'
    const styleOpts: Record<string, any> = {
      color: toRgbaColor(adapter.fillColor ?? '#3777FF', adapter.fillOpacity ?? 0.25),
      showBorder: true,
      borderColor: toRgbaColor(adapter.strokeColor ?? '#3777FF', adapter.strokeOpacity ?? 1),
      borderWidth: adapter.strokeWeight ?? 2,
      ...(isDashed ? { borderDashArray: [8, 6] } : {}),
    }
    const style = ns.PolygonStyle ? new ns.PolygonStyle(styleOpts) : styleOpts

    this.self = new ns.MultiPolygon({
      map: nativeMap,
      styles: {
        [this.styleId]: style,
      },
      geometries: this.path.length ? [this.buildGeometry()] : [],
    })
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

  public setVisible(visible: boolean): void {
    if (typeof this.self.setVisible === 'function') {
      this.self.setVisible(visible)
    } else if (visible && this.map) {
      this.self.setMap(this.map.getOrg())
    } else if (!visible) {
      this.self.setMap(null)
    }
  }

  public getBounds(): IBounds {
    const pts = this.getPath()
    if (!pts.length) {
      throw new Error('[map-core] polygon has an empty path')
    }
    const bounds = new Bounds(pts[0], pts[0])
    for (const pt of pts) {
      bounds.extend(pt)
    }
    return bounds
  }

  private buildGeometry() {
    return {
      id: this.geomId,
      styleId: this.styleId,
      paths: this.path.map((pt) => unwrapVendorLngLat(pt, 'qqmapgl', LngLat)),
    }
  }

  public destroy(): void {
    this.setMap(null)
    this.self.destroy?.()
  }
}
