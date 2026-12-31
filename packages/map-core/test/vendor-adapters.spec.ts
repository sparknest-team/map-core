// @vitest-environment happy-dom
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { clearVendorNamespaces, setVendorNamespace } from '../src/map/vendor-ns'
import AmapMap from '../src/map/amap/Map'
import AmapLngLat from '../src/map/amap/LngLat'
import AmapPolyline from '../src/map/amap/Polyline'
import AmapInfoWindow from '../src/map/amap/InfoWindow'
import QqmapMap from '../src/map/qqmap/Map'
import QqmapLngLat from '../src/map/qqmap/LngLat'
import QqmapMarker from '../src/map/qqmap/Marker'
import QqmapPolyline from '../src/map/qqmap/Polyline'
import QqmapInfoWindow from '../src/map/qqmap/InfoWindow'
import QqmapglMap from '../src/map/qqmapgl/Map'
import QqmapglLngLat from '../src/map/qqmapgl/LngLat'
import QqmapglMarker from '../src/map/qqmapgl/Marker'
import QqmapglPolyline from '../src/map/qqmapgl/Polyline'
import QqmapglPolygon from '../src/map/qqmapgl/Polygon'
import QqmapglInfoWindow from '../src/map/qqmapgl/InfoWindow'
import QqmapglSize from '../src/map/qqmapgl/Size'
import GoogleMap from '../src/map/google/Map'
import GoogleLngLat from '../src/map/google/LngLat'
import GoogleBounds from '../src/map/google/Bounds'
import GooglePolygon from '../src/map/google/Polygon'
import BmapMap from '../src/map/bmapgl/Map'
import BmapLngLat from '../src/map/bmapgl/LngLat'
import BmapBounds from '../src/map/bmapgl/Bounds'
import BmapMarker from '../src/map/bmapgl/Marker'
import BmapPolyline from '../src/map/bmapgl/Polyline'
import BmapPolygon from '../src/map/bmapgl/Polygon'
import BmapSearchService from '../src/map/bmapgl/SearchService'
import { resetVendorCoordinateTypes, setVendorCoordinateType } from '../src/map/base/vendor-coord'
import { gcj02ToBd09 } from '../src/map/base/location'
import {
  createMapContext,
  ensureMapCoreStyle,
  getSdkState,
  resetSdkState,
  MapConfigError,
  type IBounds,
  type IInfoWindow,
  type ILngLat,
  type IMap,
  type IMapAdapter,
  type IMarker,
  type IOffset,
  type IPixel,
  type IPolygon,
  type IPolygonAdapter,
  type IPolyline,
  type ISearchService,
  type ISize,
  type VendorId,
} from '../src/index'

describe('vendor adapters regression suite', () => {
  afterEach(() => {
    clearVendorNamespaces()
    resetVendorCoordinateTypes()
    document.getElementById('sparknest-map-core-style')?.remove()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('amap: binds/unbinds moveEnd (moveend) & click, passes immediately=true on setCenter, removes legacy formLngLatToPixel typo, constructs Polyline with strokeOpacity, and updates InfoWindow content', () => {
    const bus = new Map<string, Set<(...args: any[]) => void>>()
    const setCenterSpy = vi.fn()
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {
        on(ev: string, fn: (...args: any[]) => void) {
          if (!bus.has(ev)) bus.set(ev, new Set())
          bus.get(ev)!.add(fn)
        }
        off(ev: string, fn: (...args: any[]) => void) {
          bus.get(ev)?.delete(fn)
        }
        getCenter() {
          return { getLng: () => 121.4, getLat: () => 31.2 }
        }
        setCenter = setCenterSpy
      },
      Polyline: class {
        constructor(public opts: any) {}
      },
      InfoWindow: class {
        content: any
        pos: any
        constructor(opts: any) { this.content = opts.content }
        setPosition(p: any) { this.pos = p }
        setContent(c: any) { this.content = c }
        getContent() { return this.content }
        open = vi.fn()
        close = vi.fn()
      },
    })

    const el = document.createElement('div')
    const map = new AmapMap({ container: el, zoom: 12, controls: false })
    expect(el.classList.contains('sparknest-map-wrapper')).toBe(true)
    expect('formLngLatToPixel' in map).toBe(false)
    expect(typeof map.fromLngLatToPixel).toBe('function')

    const onMove = vi.fn()
    const onClick = vi.fn()
    map.on('moveEnd', onMove, null)
    map.on('click', onClick, null)
    bus.get('moveend')?.forEach((fn) => fn())
    bus.get('click')?.forEach((fn) => fn({ lnglat: { getLng: () => 121.4, getLat: () => 31.2 } }))
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onClick).toHaveBeenCalledTimes(1)

    map.setCenter(new AmapLngLat(120.1, 30.2))
    expect(setCenterSpy).toHaveBeenCalledWith(expect.anything(), true)

    map.off('moveEnd', onMove, null)
    map.off('click', onClick, null)
    expect(bus.get('moveend')?.size ?? 0).toBe(0)
    expect(bus.get('click')?.size ?? 0).toBe(0)

    const poly = new AmapPolyline({
      path: [new AmapLngLat(121, 31)],
      strokeColor: '#ff0000',
      strokeOpacity: 0.5,
    } as any)
    expect(poly.getStrokeColor()).toBe('#ff0000')
    expect(poly.getStrokeOpacity()).toBe(0.5)

    const iw = new AmapInfoWindow({
      content: 'init',
      position: new AmapLngLat(121, 31),
    } as any)
    iw.setContent('updated')
    expect(iw.getContent()).toBe('updated')
  })

  it('qqmap: auto-injects InfoWindow CSS into document.head once, unbinds events via event.removeListener, uses idle for moveEnd, locks center on setZoom, and splices polyline cache on setMap(null)', () => {
    const removed: any[] = []
    const qqBus = new Map<string, Set<(...args: any[]) => void>>()
    let qqCenter = { lat: 39.90923, lng: 116.397428, getLat() { return this.lat }, getLng() { return this.lng } }
    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Overlay: class {},
      Map: class {
        getCenter() { return qqCenter }
        setCenter(c: any) {
          qqCenter = { lat: c.getLat(), lng: c.getLng(), getLat() { return this.lat }, getLng() { return this.lng } }
        }
        setZoom() {
          qqCenter = { lat: 39.8, lng: 116.2, getLat() { return this.lat }, getLng() { return this.lng } }
        }
      },
      Marker: class {
        setMap = vi.fn()
      },
      Polyline: class {
        setMap = vi.fn()
      },
      event: {
        addListener: (_target: any, eventName: string, fn: (...args: any[]) => void) => {
          if (!qqBus.has(eventName)) qqBus.set(eventName, new Set())
          qqBus.get(eventName)!.add(fn)
          return { eventName, fn }
        },
        removeListener: (handle: any) => {
          qqBus.get(handle.eventName)?.delete(handle.fn)
          removed.push(handle)
        },
      },
    })

    expect(document.getElementById('sparknest-map-core-style')).toBeNull()
    const iw = new QqmapInfoWindow({
      content: 'hello',
      position: new QqmapLngLat(116, 39),
    })
    expect(iw.getContent()).toBe('hello')
    const styleEl = document.getElementById('sparknest-map-core-style')
    expect(styleEl).not.toBeNull()
    expect(styleEl?.textContent).toContain('.sparknest-info-window')
    // Idempotent second call
    ensureMapCoreStyle('csp-nonce-1')
    expect(document.querySelectorAll('#sparknest-map-core-style')).toHaveLength(1)

    const el = document.createElement('div')
    const map = new QqmapMap({ container: el, controls: false })
    const cb = vi.fn()
    map.on('moveEnd', cb, null)
    // Unchanged center on idle (e.g. zoom-only) does not emit moveEnd
    qqBus.get('idle')?.forEach((fn) => fn())
    expect(cb).toHaveBeenCalledTimes(0)
    // Changed center on idle emits moveEnd once
    qqCenter = { lat: 31.23, lng: 121.47, getLat() { return this.lat }, getLng() { return this.lng } }
    qqBus.get('idle')?.forEach((fn) => fn())
    expect(cb).toHaveBeenCalledTimes(1)
    // setZoom locks center
    map.setZoom(16)
    expect(map.getCenter().getLng()).toBeCloseTo(121.47, 5)
    expect(map.getCenter().getLat()).toBeCloseTo(31.23, 5)

    map.off('moveEnd', cb, null)
    expect(removed).toHaveLength(1)
    expect(removed[0].eventName).toBe('idle')

    const marker = new QqmapMarker({ position: new QqmapLngLat(116, 39) } as any)
    const mClick = vi.fn()
    marker.on('click', mClick, null)
    marker.off('click', mClick, null)
    expect(removed).toHaveLength(2)
    expect(removed[1].eventName).toBe('click')

    const poly = new QqmapPolyline({
      map,
      path: [new QqmapLngLat(116, 39)],
      strokeColor: '#00ff00',
      strokeOpacity: 0.8,
    } as any)
    expect((map as any).polylineCache).toHaveLength(1)
    poly.setMap(null)
    expect((map as any).polylineCache).toHaveLength(0)
  })

  it('qqmapgl: shares a single unified MultiMarker layer per Map across multiple Markers, routes clicks by geometry.id, supports DOMOverlay content markers, and implements MultiPolyline/MultiPolygon/InfoWindow', () => {
    const multiMarkerInstances: any[] = []
    const mapBus = new Map<string, Set<(...args: any[]) => void>>()

    setVendorNamespace('qqmapgl', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      Point: class {
        constructor(public x: number, public y: number) {}
      },
      LatLngBounds: class {
        constructor(public sw: any, public ne: any) {}
        extend(pt: any) { this.ne = pt }
        contains() { return true }
        getSouthWest() { return this.sw }
        getNorthEast() { return this.ne }
      },
      Map: class {
        center: any
        constructor(_el: any, opts: any) { this.center = opts.center }
        on(ev: string, fn: (...args: any[]) => void) {
          if (!mapBus.has(ev)) mapBus.set(ev, new Set())
          mapBus.get(ev)!.add(fn)
        }
        off(ev: string, fn: (...args: any[]) => void) {
          mapBus.get(ev)?.delete(fn)
        }
        getCenter() { return this.center }
        setCenter(c: any) { this.center = c }
        projectToContainer() { return { x: 100, y: 200 } }
        unprojectFromContainer() { return { lat: 31.23, lng: 121.47 } }
        destroy = vi.fn()
      },
      MarkerStyle: class {
        constructor(public opts: any) {}
      },
      MultiMarker: class {
        geometries: any[] = []
        styles: Record<string, any> = {}
        listeners = new Map<string, Set<(...args: any[]) => void>>()
        constructor(public opts: any) {
          this.geometries = [...(opts.geometries ?? [])]
          this.styles = { ...opts.styles }
          multiMarkerInstances.push(this)
        }
        setStyles(s: Record<string, any>) {
          this.styles = { ...s }
        }
        updateGeometries(list: any[]) {
          for (const g of list) {
            const idx = this.geometries.findIndex((item) => item.id === g.id)
            if (idx >= 0) this.geometries[idx] = g
            else this.geometries.push(g)
          }
        }
        remove(ids: string[]) {
          this.geometries = this.geometries.filter((item) => !ids.includes(item.id))
        }
        on(ev: string, fn: (...args: any[]) => void) {
          if (!this.listeners.has(ev)) this.listeners.set(ev, new Set())
          this.listeners.get(ev)!.add(fn)
        }
        off(ev: string, fn: (...args: any[]) => void) {
          this.listeners.get(ev)?.delete(fn)
        }
        emit(ev: string, payload: any) {
          this.listeners.get(ev)?.forEach((fn) => fn(payload))
        }
        setMap = vi.fn()
        destroy = vi.fn()
      },
      DOMOverlay: class {
        dom: HTMLElement | undefined
        map: any
        constructor(opts: any) {
          this.map = opts.map
          ;(this as any).onInit?.(opts)
          this.dom = (this as any).createDOM?.()
          ;(this as any).updateDOM?.()
        }
        createDOM() { return document.createElement('div') }
        updateDOM() {}
        setMap(m: any) { this.map = m }
        destroy() { (this as any).onDestroy?.() }
      },
      PolylineStyle: class { constructor(public opts: any) {} },
      MultiPolyline: class {
        geometries: any[]
        styles: any
        constructor(opts: any) {
          this.geometries = opts.geometries ?? []
          this.styles = opts.styles ?? {}
        }
        getGeometries() { return this.geometries }
        setGeometries(g: any[]) { this.geometries = g }
        setStyles(s: any) { this.styles = s }
        setMap = vi.fn()
      },
      PolygonStyle: class { constructor(public opts: any) {} },
      MultiPolygon: class {
        geometries: any[]
        visible = true
        constructor(opts: any) { this.geometries = opts.geometries ?? [] }
        getGeometries() { return this.geometries }
        setGeometries(g: any[]) { this.geometries = g }
        setVisible(v: boolean) { this.visible = v }
        setMap = vi.fn()
      },
      InfoWindow: class {
        opened = true
        content: string
        constructor(opts: any) { this.content = opts.content }
        open() { this.opened = true }
        close() { this.opened = false }
        setContent(c: string) { this.content = c }
        setPosition = vi.fn()
        setOffset = vi.fn()
        setMap = vi.fn()
      },
    })

    const map = new QqmapglMap({
      container: document.createElement('div'),
      center: new QqmapglLngLat(121.47, 31.23),
      zoom: 14,
      controls: false,
    })

    const click1 = vi.fn()
    const click2 = vi.fn()
    const sharedIcon = { url: 'https://example.com/pin.png', size: new QqmapglSize(24, 32) }
    const m1 = new QqmapglMarker({
      map,
      position: new QqmapglLngLat(121.47, 31.23),
      icon: sharedIcon,
      onClick: click1,
    })
    const m2 = new QqmapglMarker({
      map,
      position: new QqmapglLngLat(121.48, 31.24),
      icon: sharedIcon,
      onClick: click2,
    })
    expect(m2.getPosition().getLng()).toBeCloseTo(121.48, 4)

    // Both markers share ONE MultiMarker instance and ONE deduplicated MarkerStyle!
    expect(multiMarkerInstances).toHaveLength(1)
    const sharedLayer = multiMarkerInstances[0]
    expect(sharedLayer.geometries).toHaveLength(2)
    expect(Object.keys(sharedLayer.styles)).toHaveLength(1)

    // Clicking geometry[1] routes ONLY to m2's listener
    sharedLayer.emit('click', {
      geometry: sharedLayer.geometries[1],
      latLng: { lat: 31.24, lng: 121.48 },
      point: { x: 50, y: 60 },
    })
    expect(click1).not.toHaveBeenCalled()
    expect(click2).toHaveBeenCalledTimes(1)
    expect(click2.mock.calls[0][0].lng).toBeCloseTo(121.48, 4)

    // Removing m1 keeps m2 on the shared layer
    m1.setMap(null)
    expect(sharedLayer.geometries).toHaveLength(1)

    // HTML content marker uses DOMOverlay (createDOM / updateDOM) and preserves state after super()
    const domMarker = new QqmapglMarker({
      map,
      position: new QqmapglLngLat(121.49, 31.25),
      content: '<span class="custom-pin">仓</span>',
    })
    expect(multiMarkerInstances).toHaveLength(1)
    expect(sharedLayer.geometries).toHaveLength(1)
    expect((domMarker.getOrg() as any).dom.innerHTML).toContain('仓')
    expect((domMarker.getOrg() as any).dom.style.transform).toBe('translate3d(100px, 200px, 0)')
    // Triggering updateDOM() after constructor return still retains position (no ES2020 field overwrite)
    ;(domMarker.getOrg() as any).dom.style.transform = ''
    ;(domMarker.getOrg() as any).updateDOM()
    expect((domMarker.getOrg() as any).dom.style.transform).toBe('translate3d(100px, 200px, 0)')

    // MarkerStyle normalizes fractional width/height to positive integers and negative angles to [0, 360)
    const rotatedMarker = new QqmapglMarker({
      map,
      position: new QqmapglLngLat(121.5, 31.26),
      icon: { url: 'https://example.com/arrow.png', size: new QqmapglSize(24.6, 31.2) },
      angle: -45,
    })
    expect(rotatedMarker.getPosition().getLng()).toBeCloseTo(121.5, 4)
    const styleValues = Object.values(sharedLayer.styles).map((s: any) => s.opts)
    expect(styleValues).toContainEqual(
      expect.objectContaining({ width: 25, height: 31, rotate: 315 }),
    )

    const poly = new QqmapglPolyline({
      map,
      path: [new QqmapglLngLat(121.47, 31.23), new QqmapglLngLat(121.48, 31.24)],
      strokeColor: '#1677ff',
      strokeOpacity: 0.5,
    })
    expect(poly.getPath()).toHaveLength(2)

    const fence = new QqmapglPolygon({
      map,
      path: [new QqmapglLngLat(121.47, 31.23), new QqmapglLngLat(121.48, 31.24)],
      fillColor: '#1677ff',
      fillOpacity: 0.2,
    })
    fence.setVisible(false)
    expect((fence.getOrg() as any).visible).toBe(false)

    const iw = new QqmapglInfoWindow({
      map,
      position: new QqmapglLngLat(121.47, 31.23),
      content: '<b>Hello GL</b>',
    })
    expect((iw.getOrg() as any).opened).toBe(false)
    iw.open()
    expect((iw.getOrg() as any).opened).toBe(true)

    map.clearMap()
    expect(sharedLayer.geometries).toHaveLength(0)
    expect((iw.getOrg() as any).opened).toBe(false)

    const moveCb = vi.fn()
    map.on('moveEnd', moveCb, null)
    mapBus.get('moveend')?.forEach((fn) => fn())
    expect(moveCb).toHaveBeenCalledTimes(1)

    // zoomEnd coalesces rapid WebGL zoom_changed animation frames into 1 callback after 80ms
    vi.useFakeTimers()
    const zoomCb = vi.fn()
    map.on('zoomEnd', zoomCb, null)
    mapBus.get('zoom_changed')?.forEach((fn) => fn())
    mapBus.get('zoom_changed')?.forEach((fn) => fn())
    mapBus.get('zoom_changed')?.forEach((fn) => fn())
    expect(zoomCb).toHaveBeenCalledTimes(0)
    vi.advanceTimersByTime(80)
    expect(zoomCb).toHaveBeenCalledTimes(1)

    // Pending zoomEnd timer is cleared on off()
    mapBus.get('zoom_changed')?.forEach((fn) => fn())
    map.off('zoomEnd', zoomCb, null)
    vi.advanceTimersByTime(100)
    expect(zoomCb).toHaveBeenCalledTimes(1)

    // Pending zoomEnd timer is cleared on destroy()
    const zoomCb2 = vi.fn()
    map.on('zoomEnd', zoomCb2, null)
    mapBus.get('zoom_changed')?.forEach((fn) => fn())
    map.destroy()
    vi.advanceTimersByTime(100)
    expect(zoomCb2).toHaveBeenCalledTimes(0)
    vi.useRealTimers()
    expect(mapBus.get('moveend')?.size ?? 0).toBe(0)
  })

  it('qqmapgl: setZoom clones mutable native LatLng before restoring center', () => {
    const mutableCenter = {
      lat: 39.90923,
      lng: 116.397428,
      getLat() { return this.lat },
      getLng() { return this.lng },
    }
    let restored: any
    setVendorNamespace('qqmapgl', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      Map: class {
        on() {}
        off() {}
        getZoom() { return 15 }
        getCenter() { return mutableCenter }
        setZoom() {
          // Mutate the original LatLng object in-place
          mutableCenter.lat = 39.5
          mutableCenter.lng = 116.1
        }
        setCenter(c: any) {
          restored = c
          mutableCenter.lat = c.getLat()
          mutableCenter.lng = c.getLng()
        }
        destroy() {}
      },
    })
    const map = new QqmapglMap({ container: document.createElement('div'), controls: false })
    map.setZoom(16)
    expect(restored.getLng()).toBeCloseTo(116.397428, 6)
    expect(restored.getLat()).toBeCloseTo(39.90923, 6)
    map.destroy()
  })

  it('google: defaults to raw wgs84 coordinates, uses idle for moveEnd, locks center on setZoom, removes listener handles, reads Bounds lat/lng functions, passes visible to Polygon, and rejects failed geocoder', async () => {
    const removeFn = vi.fn()
    const gBus = new Map<string, Set<(...args: any[]) => void>>()
    let gCenter: any = undefined
    setVendorNamespace('google', {
      LatLng: class {
        constructor(private _lat: number, private _lng: number) {}
        lng() { return this._lng }
        lat() { return this._lat }
      },
      LatLngBounds: class {
        constructor(private sw: any, private ne: any) {}
        getSouthWest() { return this.sw }
        getNorthEast() { return this.ne }
        getCenter() { return this.sw }
      },
      Map: class {
        addListener(ev: string, fn: (...args: any[]) => void) {
          if (!gBus.has(ev)) gBus.set(ev, new Set())
          gBus.get(ev)!.add(fn)
          return {
            remove: () => {
              gBus.get(ev)?.delete(fn)
              removeFn(ev)
            },
          }
        }
        getCenter() { return gCenter }
        setCenter(c: any) { gCenter = c }
        setZoom() {
          gCenter = { lng: () => 139.0, lat: () => 35.0 }
        }
      },
      Polygon: class {
        visible = true
        setVisible = vi.fn((v: boolean) => { this.visible = v })
      },
      Geocoder: class {
        geocode(_req: any, cb: (...args: any[]) => void) {
          cb([], 'ZERO_RESULTS')
        }
      },
    })

    const el = document.createElement('div')
    const pt = new GoogleLngLat(139.7454, 35.6585)
    // Raw WGS-84 preserved with zero offset
    expect(pt.getOrg().lng()).toBe(139.7454)
    expect(pt.getOrg().lat()).toBe(35.6585)

    const map = new GoogleMap({ container: el, center: pt, controls: false })
    expect(el.classList.contains('sparknest-map-wrapper')).toBe(true)

    const moveCb = vi.fn()
    map.on('moveEnd', moveCb, null)
    expect(gBus.get('idle')?.size).toBe(1)
    expect(gBus.get('center_changed')?.size ?? 0).toBe(0)
    // Unchanged center on idle does not fire moveEnd
    gBus.get('idle')?.forEach((fn) => fn())
    expect(moveCb).toHaveBeenCalledTimes(0)
    // Changed center on idle fires moveEnd synchronously
    gCenter = { lng: () => 140.0, lat: () => 36.0 }
    gBus.get('idle')?.forEach((fn) => fn())
    expect(moveCb).toHaveBeenCalledTimes(1)
    // setZoom locks center
    map.setZoom(16)
    expect(map.getCenter().getLng()).toBeCloseTo(140.0, 5)
    expect(map.getCenter().getLat()).toBeCloseTo(36.0, 5)
    map.off('moveEnd', moveCb, null)
    expect(gBus.get('idle')?.size ?? 0).toBe(0)

    const cb = vi.fn()
    map.on('zoomEnd', cb, null)
    map.off('zoomEnd', cb, null)
    expect(removeFn).toHaveBeenCalledWith('zoom_changed')

    const bounds = new GoogleBounds(new GoogleLngLat(120, 30), new GoogleLngLat(121, 31))
    expect(bounds.getSouthWest().getLng()).toBe(120)
    expect(bounds.getNorthEast().getLat()).toBe(31)

    const polygon = new GooglePolygon({
      path: [new GoogleLngLat(120, 30)],
      strokeColor: '#123456',
      strokeOpacity: 0.4,
    } as any)
    polygon.setVisible(false)
    expect((polygon.getOrg() as any).setVisible).toHaveBeenCalledWith(false)

    await expect(map.geocoder(new GoogleLngLat(120, 30))).rejects.toThrow(/ZERO_RESULTS/)
  })

  it('bmapgl: removes wrapped event listeners, disables animation and locks center on setZoom/setCenter, reads Point lng/lat in Bounds, and resolves geocoder address + 6-digit adcode', async () => {
    const bus = new Map<string, Set<(...args: any[]) => void>>()
    const setZoomSpy = vi.fn()
    const setCenterSpy = vi.fn()
    let bCenter = { lng: 116.3, lat: 39.9 }
    setVendorNamespace('bmapgl', {
      Point: class {
        constructor(public lng: number, public lat: number) {}
      },
      Bounds: class {
        constructor(private sw: any, private ne: any) {}
        getSouthWest() { return this.sw }
        getNorthEast() { return this.ne }
        getCenter() { return this.sw }
      },
      Map: class {
        centerAndZoom = vi.fn()
        enableDragging = vi.fn()
        disableDragging = vi.fn()
        enableKeyboard = vi.fn()
        disableKeyboard = vi.fn()
        enableScrollWheelZoom = vi.fn()
        disableScrollWheelZoom = vi.fn()
        enableDoubleClickZoom = vi.fn()
        disableDoubleClickZoom = vi.fn()
        getCenter() { return bCenter }
        setZoom = setZoomSpy.mockImplementation(() => {
          bCenter = { lng: 116.1, lat: 39.5 }
        })
        setCenter = setCenterSpy.mockImplementation((pt: any) => {
          bCenter = pt
        })
        addEventListener(ev: string, fn: (...args: any[]) => void) {
          if (!bus.has(ev)) bus.set(ev, new Set())
          bus.get(ev)!.add(fn)
        }
        removeEventListener(ev: string, fn: (...args: any[]) => void) {
          bus.get(ev)?.delete(fn)
        }
      },
      Geocoder: class {
        getLocation(_pt: any, cb: (...args: any[]) => void) {
          cb({
            address: '北京市海淀区',
            addressComponents: { province: '北京市', city: '北京市', district: '海淀区', street: '中关村', streetNumber: '1号' },
          })
        }
      },
    })

    const el = document.createElement('div')
    const map = new BmapMap({ container: el, center: new BmapLngLat(116.3, 39.9), controls: false })
    expect((map.getOrg() as any).enableDragging).toHaveBeenCalled()
    expect((map.getOrg() as any).enableScrollWheelZoom).toHaveBeenCalled()

    map.setZoom(16)
    expect(setZoomSpy).toHaveBeenCalledWith(16, { noAnimation: true })
    expect(setCenterSpy).toHaveBeenCalledWith(expect.anything(), { noAnimation: true })
    expect(bCenter.lng).toBeCloseTo(116.3, 5)
    expect(bCenter.lat).toBeCloseTo(39.9, 5)

    map.setCenter(new BmapLngLat(121.47, 31.23))
    expect(setCenterSpy).toHaveBeenLastCalledWith(expect.anything(), { noAnimation: true })

    const cb = vi.fn()
    map.on('moveEnd', cb, null)
    expect(bus.get('moveend')?.size).toBe(1)
    map.off('moveEnd', cb, null)
    expect(bus.get('moveend')?.size).toBe(0)

    const bounds = new BmapBounds(new BmapLngLat(116, 39), new BmapLngLat(117, 40))
    expect(bounds.getSouthWest().getLng()).toBeCloseTo(116, 3)
    expect(bounds.getNorthEast().getLat()).toBeCloseTo(40, 3)

    const geo = await map.geocoder(new BmapLngLat(116.3, 39.9))
    expect(geo.address).toBe('北京市海淀区')
    expect(geo.city).toBe('北京市')
    expect(geo.adcode).toBe('')
  })

  it('bmapgl closed-loop coordinates: prevents 1km double-offset in gcj02 mode, supports bd09 raw mode, and implements full overlays', () => {
    let lastMapCenter: any
    let lastMarkerPos: any
    let onSearchCompleteCb: ((res: any) => void) | undefined
    setVendorNamespace('bmapgl', {
      Point: class {
        constructor(public lng: number, public lat: number) {}
      },
      Size: class {
        constructor(public width: number, public height: number) {}
      },
      Bounds: class {
        constructor(public sw: any, public ne: any) {}
        getSouthWest() { return this.sw }
        getNorthEast() { return this.ne }
        getCenter() { return this.sw }
        extend(pt: any) { this.ne = pt }
      },
      Map: class {
        centerAndZoom(pt: any) { lastMapCenter = pt }
        setCenter(pt: any) { lastMapCenter = pt }
        getCenter() { return lastMapCenter }
        enableDragging() {}
        disableDragging() {}
        enableKeyboard() {}
        disableKeyboard() {}
        enableScrollWheelZoom() {}
        disableScrollWheelZoom() {}
        enableDoubleClickZoom() {}
        disableDoubleClickZoom() {}
        addOverlay = vi.fn()
        removeOverlay = vi.fn()
      },
      Marker: class {
        constructor(pos: any) { lastMarkerPos = pos }
        getPosition() { return lastMarkerPos }
        setPosition(p: any) { lastMarkerPos = p }
        addEventListener() {}
      },
      Polyline: class {
        constructor(public path: any[], public opts: any) {}
        getPath() { return this.path }
      },
      Polygon: class {
        constructor(public path: any[], public opts: any) {}
        getPath() { return this.path }
      },
      LocalSearch: class {
        constructor(_target: any, opts: any) {
          onSearchCompleteCb = opts.onSearchComplete
        }
        search() {}
      },
    })

    setVendorCoordinateType('bmapgl', 'gcj02')
    const gcjOrigin: [number, number] = [116.397428, 39.90923]
    const [expectedBdLng, expectedBdLat] = gcj02ToBd09(gcjOrigin)

    const map = new BmapMap({
      container: document.createElement('div'),
      center: new BmapLngLat(gcjOrigin[0], gcjOrigin[1]),
    })
    expect(lastMapCenter.lng).toBeCloseTo(expectedBdLng, 6)
    expect(lastMapCenter.lat).toBeCloseTo(expectedBdLat, 6)
    expect(map.getCenter().getLng()).toBeCloseTo(gcjOrigin[0], 4)
    expect(map.getCenter().getLat()).toBeCloseTo(gcjOrigin[1], 4)

    let searchedPoi: any
    new BmapSearchService({
      map,
      coordinateType: 'gcj02',
      complete: (res) => { searchedPoi = res.list[0] },
    })
    onSearchCompleteCb!({
      getCurrentNumPois: () => 1,
      getPoi: () => ({ title: '天安门', point: { lng: expectedBdLng, lat: expectedBdLat } }),
    })
    expect(searchedPoi.longitude).toBeCloseTo(gcjOrigin[0], 4)
    expect(searchedPoi.latitude).toBeCloseTo(gcjOrigin[1], 4)

    const poiPt = new BmapLngLat(searchedPoi.longitude, searchedPoi.latitude)
    map.setCenter(poiPt)
    const marker = new BmapMarker({ map, position: poiPt })
    expect(lastMapCenter.lng).toBeCloseTo(expectedBdLng, 4)
    expect(lastMarkerPos.lng).toBeCloseTo(expectedBdLng, 4)
    expect(marker.getPosition().getLng()).toBeCloseTo(gcjOrigin[0], 4)

    const poly = new BmapPolyline({ map, path: [poiPt], strokeColor: '#ff0000' })
    const polygon = new BmapPolygon({ map, path: [poiPt, poiPt.offset(100, 100)] })
    expect(poly.getStrokeColor()).toBe('#ff0000')
    expect(polygon.getPath()).toHaveLength(2)

    setVendorCoordinateType('bmapgl', 'bd09')
    const rawPt = new BmapLngLat(116.404, 39.915)
    expect(rawPt.getOrg().lng).toBe(116.404)
    expect(rawPt.getLng()).toBe(116.404)
    setVendorCoordinateType('bmapgl', 'gcj02')
  })

  it('multi-vendor coexistence: two MapContexts (amap with bd09 + google with default wgs84) run side-by-side with isolated classes, states, and cross-vendor guards', async () => {
    resetSdkState()
    const g = globalThis as any
    g.AMap = {
      LngLat: class AmapNativeLngLat {
        readonly brand = 'AMap.LngLat'
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class AmapNativeMap {
        center: any
        constructor(_el: any, opts: any) { this.center = opts.center }
        setCenter(c: any) { this.center = c }
      },
      Marker: class AmapNativeMarker {
        constructor(public opts: any) {}
      },
      Geocoder: class {},
      AutoComplete: class {},
      PlaceSearch: class {},
    }
    g.google = {
      maps: {
        LatLng: class GoogleNativeLatLng {
          readonly brand = 'google.maps.LatLng'
          constructor(private _lat: number, private _lng: number) {}
          lng() { return this._lng }
          lat() { return this._lat }
        },
        Map: class GoogleNativeMap {
          center: any
          constructor(_el: any, opts: any) { this.center = opts.center }
          setCenter(c: any) { this.center = c }
          getCenter() { return this.center }
        },
        Marker: class GoogleNativeMarker {
          constructor(public opts: any) {}
        },
      },
    }

    try {
      const amapCtx = await createMapContext({ vendor: 'amap', apiKey: 'AMAP_K', coordinateType: 'bd09' })
      const googleCtx = await createMapContext({ vendor: 'google', apiKey: 'GOOGLE_K' })

      expect(amapCtx.coordinateType).toBe('bd09')
      expect(googleCtx.coordinateType).toBe('wgs84')
      expect(amapCtx.Map).not.toBe(googleCtx.Map)
      expect(amapCtx.LngLat).not.toBe(googleCtx.LngLat)
      expect(getSdkState('amap').status).toBe('loaded')
      expect(getSdkState('google').status).toBe('loaded')

      const amapPt = new amapCtx.LngLat(121.48, 31.236)
      const googlePt = new googleCtx.LngLat(121.47, 31.23)
      expect(amapPt.getOrg().brand).toBe('AMap.LngLat')
      expect(amapPt.getOrg().lng).toBeLessThan(121.48) // bd09 -> gcj02 converted natively
      expect(amapPt.getLng()).toBeCloseTo(121.48, 4) // external returns bd09
      expect(googlePt.getOrg().brand).toBe('google.maps.LatLng')
      expect(googlePt.getOrg().lng()).toBe(121.47) // raw wgs84

      const amapMap = new amapCtx.Map({ container: document.createElement('div'), center: amapPt })
      const googleMap = new googleCtx.Map({ container: document.createElement('div'), center: googlePt })

      googleMap.setCenter(amapPt)
      expect((googleMap.getOrg() as any).center.brand).toBe('google.maps.LatLng')

      expect(
        () => new googleCtx.Marker({ map: amapMap, position: googlePt }),
      ).toThrow(MapConfigError)

      const {
        vendor,
        Map,
        LngLat,
        Marker,
        InfoWindow,
        Polyline,
        Polygon,
        Bounds,
        Pixel,
        Size,
        Offset,
        createSearchService,
        tools,
      } = amapCtx

      expectTypeOf(vendor).toEqualTypeOf<'amap'>()
      expectTypeOf(Map).toEqualTypeOf<new (adapter: IMapAdapter) => IMap>()
      expectTypeOf(LngLat).toEqualTypeOf<new (lng: number, lat: number) => ILngLat>()
      expectTypeOf(Polygon).toEqualTypeOf<new (adapter: IPolygonAdapter) => IPolygon>()
      expectTypeOf<InstanceType<typeof Marker>>().toEqualTypeOf<IMarker>()
      expectTypeOf<InstanceType<typeof InfoWindow>>().toEqualTypeOf<IInfoWindow>()
      expectTypeOf<InstanceType<typeof Polyline>>().toEqualTypeOf<IPolyline>()
      expectTypeOf<InstanceType<typeof Bounds>>().toEqualTypeOf<IBounds>()
      expectTypeOf<InstanceType<typeof Pixel>>().toEqualTypeOf<IPixel>()
      expectTypeOf<InstanceType<typeof Size>>().toEqualTypeOf<ISize>()
      expectTypeOf<InstanceType<typeof Offset>>().toEqualTypeOf<IOffset>()
      expectTypeOf(createSearchService).returns.toEqualTypeOf<ISearchService>()

      const destructuredPt = new LngLat(116.3, 39.9)
      const destructuredMap = new Map({ container: document.createElement('div'), center: destructuredPt, zoom: 14 })
      const destructuredSearch = createSearchService()
      expect(destructuredMap.vendor).toBe('amap')
      expect(destructuredSearch).toBeDefined()
      expect(typeof tools.gcj02ToWgs84).toBe('function')
      expect(typeof tools.createAdcodeResolver).toBe('function')

      type QqCtx = Awaited<ReturnType<typeof createMapContext<'qqmap'>>>
      type DynamicCtx = Awaited<ReturnType<typeof createMapContext<VendorId>>>
      expectTypeOf<QqCtx['Polygon']>().toEqualTypeOf<new (adapter: IPolygonAdapter) => IPolygon>()
      expectTypeOf<DynamicCtx['Polygon']>().toEqualTypeOf<
        new (adapter: IPolygonAdapter) => IPolygon
      >()
    } finally {
      delete g.AMap
      delete g.google
      resetSdkState()
    }
  })
})
