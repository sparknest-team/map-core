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
import GoogleMap from '../src/map/google/Map'
import GoogleLngLat from '../src/map/google/LngLat'
import GoogleBounds from '../src/map/google/Bounds'
import GooglePolygon from '../src/map/google/Polygon'
import BmapMap from '../src/map/bmapgl/Map'
import BmapLngLat from '../src/map/bmapgl/LngLat'
import BmapBounds from '../src/map/bmapgl/Bounds'
import {
  createMapContext,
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
import { fetchRequestAdapter } from '../src/request/fetch-adapter'

describe('vendor adapters regression suite', () => {
  afterEach(() => {
    clearVendorNamespaces()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('amap: binds/unbinds moveend (mapmove) & click, constructs Polyline with strokeOpacity, and updates InfoWindow content', () => {
    const bus = new Map<string, Set<Function>>()
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {
        on(ev: string, fn: Function) {
          if (!bus.has(ev)) bus.set(ev, new Set())
          bus.get(ev)!.add(fn)
        }
        off(ev: string, fn: Function) {
          bus.get(ev)?.delete(fn)
        }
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
    const map = new AmapMap({ container: el, zoom: 12 })
    expect(el.classList.contains('sparknest-map-wrapper')).toBe(true)

    const onMove = vi.fn()
    const onClick = vi.fn()
    map.on('moveend', onMove, null)
    map.on('click', onClick, null)
    bus.get('mapmove')?.forEach((fn) => fn())
    bus.get('click')?.forEach((fn) => fn({ lnglat: { getLng: () => 121.4, getLat: () => 31.2 } }))
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onClick).toHaveBeenCalledTimes(1)

    map.off('moveend', onMove, null)
    map.off('click', onClick, null)
    expect(bus.get('mapmove')?.size ?? 0).toBe(0)
    expect(bus.get('click')?.size ?? 0).toBe(0)

    const poly = new AmapPolyline({
      path: [new AmapLngLat(121, 31)],
      strokeColor: '#ff0000',
      strokeOpacity: 0.5,
    } as any)
    expect(poly.getStrokeColor()).toBe('#ff0000')
    expect(poly.getStrokeOpacity()).toBe(0.5)

    // InfoWindow without map initially should not throw, and setContent updates content
    const iw = new AmapInfoWindow({
      content: 'init',
      position: new AmapLngLat(121, 31),
    } as any)
    iw.setContent('updated')
    expect(iw.getContent()).toBe('updated')
  })

  it('qqmap: unbinds map/marker events via event.removeListener and splices polyline cache on setMap(null)', () => {
    const removed: any[] = []
    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {},
      Marker: class {
        setMap = vi.fn()
      },
      Polyline: class {
        setMap = vi.fn()
      },
      event: {
        addListener: (_target: any, eventName: string, fn: Function) => ({ eventName, fn }),
        removeListener: (handle: any) => removed.push(handle),
      },
    })

    const el = document.createElement('div')
    const map = new QqmapMap({ container: el })
    const cb = vi.fn()
    map.on('moveend', cb, null)
    map.off('moveend', cb, null)
    expect(removed).toHaveLength(1)
    expect(removed[0].eventName).toBe('center_changed')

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

  it('google: removes listener handles, reads Bounds lat/lng functions, passes visible to Polygon, and rejects failed geocoder', async () => {
    const removeFn = vi.fn()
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
        addListener() { return { remove: removeFn } }
        getCenter() { return undefined }
      },
      Polygon: class {
        visible = true
        setVisible = vi.fn((v: boolean) => { this.visible = v })
      },
      Geocoder: class {
        geocode(_req: any, cb: Function) {
          cb([], 'ZERO_RESULTS')
        }
      },
    })

    const el = document.createElement('div')
    const map = new GoogleMap({ container: el, center: new GoogleLngLat(120, 30) })
    expect(el.classList.contains('sparknest-map-wrapper')).toBe(true)

    const cb = vi.fn()
    map.on('zoomend', cb, null)
    map.off('zoomend', cb, null)
    expect(removeFn).toHaveBeenCalledTimes(1)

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

  it('bmapgl: removes wrapped event listeners, reads Point lng/lat in Bounds, and resolves geocoder address', async () => {
    const bus = new Map<string, Set<Function>>()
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
        addEventListener(ev: string, fn: Function) {
          if (!bus.has(ev)) bus.set(ev, new Set())
          bus.get(ev)!.add(fn)
        }
        removeEventListener(ev: string, fn: Function) {
          bus.get(ev)?.delete(fn)
        }
      },
      Geocoder: class {
        getLocation(_pt: any, cb: Function) {
          cb({
            address: '北京市海淀区',
            addressComponents: { province: '北京市', city: '北京市', district: '海淀区', street: '中关村', streetNumber: '1号' },
          })
        }
      },
    })

    const el = document.createElement('div')
    const map = new BmapMap({ container: el, center: new BmapLngLat(116.3, 39.9) })
    expect((map.getOrg() as any).enableDragging).toHaveBeenCalled()
    expect((map.getOrg() as any).enableScrollWheelZoom).toHaveBeenCalled()

    const cb = vi.fn()
    map.on('moveend', cb, null)
    expect(bus.get('moveend')?.size).toBe(1)
    map.off('moveend', cb, null)
    expect(bus.get('moveend')?.size).toBe(0)

    const bounds = new BmapBounds(new BmapLngLat(116, 39), new BmapLngLat(117, 40))
    expect(bounds.getSouthWest().getLng()).toBe(116)
    expect(bounds.getNorthEast().getLat()).toBe(40)

    const geo: any = await map.geocoder(new BmapLngLat(116.3, 39.9))
    expect(geo.address).toBe('北京市海淀区')
    expect(geo.addressComponent.district).toBe('海淀区')
  })

  it('fetchRequestAdapter passes timeoutMs abort signal and uses __sparknest_jsonp_ prefix', async () => {
    vi.useFakeTimers()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason ?? new Error('aborted'))
        })
      })
    })

    const reqPromise = fetchRequestAdapter.get('https://example.com/api', { timeoutMs: 50 })
    const assertion = expect(reqPromise).rejects.toThrow(/timed out/)
    await vi.advanceTimersByTimeAsync(60)
    await assertion
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    // Verify JSONP callback prefix
    const appendSpy = vi.spyOn(document.head, 'appendChild').mockImplementation((node: any) => {
      const url = new URL(node.src)
      const cbName = url.searchParams.get('callback')!
      expect(cbName).toMatch(/^__sparknest_jsonp_\d+$/)
      ;(window as any)[cbName]({ ok: true })
      return node
    })
    const res = await fetchRequestAdapter.jsonp('https://example.com/jsonp')
    expect(res).toEqual({ ok: true })
    appendSpy.mockRestore()
  })

  it('multi-vendor coexistence: two MapContexts (amap + google) run side-by-side with isolated classes, states, and cross-vendor guards', async () => {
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
      ToolBar: class {},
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
      const amapCtx = await createMapContext({ vendor: 'amap', key: 'AMAP_K' })
      const googleCtx = await createMapContext({ vendor: 'google', key: 'GOOGLE_K' })

      // 1. 各自暴露独立的厂商工厂类与状态机记录
      expect(amapCtx.Map).not.toBe(googleCtx.Map)
      expect(amapCtx.LngLat).not.toBe(googleCtx.LngLat)
      expect(getSdkState('amap').status).toBe('loaded')
      expect(getSdkState('google').status).toBe('loaded')

      const amapPt = new amapCtx.LngLat(121.47, 31.23)
      const googlePt = new googleCtx.LngLat(121.47, 31.23)
      expect(amapPt.getOrg().brand).toBe('AMap.LngLat')
      expect(googlePt.getOrg().brand).toBe('google.maps.LatLng')

      const amapMap = new amapCtx.Map({ container: document.createElement('div'), center: amapPt })
      const googleMap = new googleCtx.Map({ container: document.createElement('div'), center: googlePt })

      // 2. 跨 Context 传入 ILngLat 值对象时自动转换为目标厂商原生坐标，不串原生对象
      googleMap.setCenter(amapPt)
      expect((googleMap.getOrg() as any).center.brand).toBe('google.maps.LatLng')

      // 3. 跨厂商混挂 Map 与覆盖物时立即抛出清晰的 MapConfigError
      expect(
        () => new googleCtx.Marker({ map: amapMap, position: googlePt }),
      ).toThrow(MapConfigError)

      // 4. 支持直接解构 MapContext 的所有工厂类与方法，且类型精确推导（含按 vendor 窄化 Polygon）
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

      // qqmap 下解构 Polygon 类型自动推导为 undefined；动态 VendorId 下推导为可选构造器
      type QqCtx = Awaited<ReturnType<typeof createMapContext<'qqmap'>>>
      type DynamicCtx = Awaited<ReturnType<typeof createMapContext<VendorId>>>
      expectTypeOf<QqCtx['Polygon']>().toEqualTypeOf<undefined>()
      expectTypeOf<DynamicCtx['Polygon']>().toEqualTypeOf<
        (new (adapter: IPolygonAdapter) => IPolygon) | undefined
      >()
    } finally {
      delete g.AMap
      delete g.google
      resetSdkState()
    }
  })
})
