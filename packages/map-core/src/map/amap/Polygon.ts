import LngLat from './LngLat'
import { getVendorNamespace } from '../vendor-ns'
import Basic from '../base/Basic'
import type { IBounds } from '../interface/IBounds'
import type { IMap } from '../interface/IMap'
import type { PolygonAdapter } from './PolygonAdapter'
import util from './util'
import type { IPolygon } from '../interface/IPolygon'

export default class Polygon extends Basic implements IPolygon {
  private readonly adapter!: {
    path: LngLat[];
    strokeColor?: string;
    strokeWeight?: number;
    strokeDashStyle?: string;
    map: IMap;
  }

  constructor(adapter: PolygonAdapter) {
    super()
    if (typeof adapter.strokeColor !== 'undefined' && typeof adapter.strokeOpacity !== 'undefined') {
      // TODO: strokeColor: new (getVendorNamespace('amap').Color)(0, 0, 0, 0.5),
      this.adapter.strokeColor = adapter.strokeColor
    }
    this.adapter = {} as any
    if (adapter.map) {
      this.adapter.map = adapter.map.getOrg()
    }
    if (adapter.path) {
      const lngLatsTemp = [] as any[]
      adapter.path.forEach((lngLat: LngLat) => {
        lngLatsTemp.push(lngLat.getOrg())
      })
      this.adapter.path = lngLatsTemp
    }
    if (adapter.strokeColor) {
      this.adapter.strokeColor = adapter.strokeColor
    }
    if (adapter.strokeStyle) {
      this.adapter.strokeDashStyle = adapter.strokeStyle
    }
    if (adapter.strokeWeight) {
      this.adapter.strokeWeight = adapter.strokeWeight
    }
    this.self = new (getVendorNamespace('amap').Polygon)(this.adapter)
  }

  public setMap(map: IMap | null): void {
    if (map) {
      this.self.setMap(map.getOrg())
    } else {
      this.self.setMap(null)
    }
  }

  public setPath(lngLats: LngLat[]): void {
    const lngLatsTemp = [] as any[]
    lngLats.forEach((lngLat: LngLat) => {
      lngLatsTemp.push(lngLat.getOrg())
    })
    this.self.setPath(lngLatsTemp)
  }

  public getPath(): LngLat[] {
    const lngLatsTemp = [] as LngLat[]
    this.self.getPath().forEach((lngLat: any) => {
      lngLatsTemp.push(new LngLat(lngLat.getLng(), lngLat.getLat()))
    })
    return lngLatsTemp
  }


  public setVisible(visible: boolean) {
    if (visible) {
      this.self.show()
    } else {
      this.self.hide()
    }
  }

  public getBounds(): IBounds {
    return util.convertBounds(this.self.getBounds())
  }
}
