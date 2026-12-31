// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMap } from '../src/index'
import { amap } from '../src/entries/amap'
import { qqmap } from '../src/entries/qqmap'
import { qqmapgl } from '../src/entries/qqmapgl'
import { google } from '../src/entries/google'
import { bmapgl } from '../src/entries/bmapgl'

function installAmapMock() {
  const createdMarkers: any[] = []
  ;(window as any).AMap = {
    LngLat: class {
      constructor(public lng: number, public lat: number) {}
      getLng() { return this.lng }
      getLat() { return this.lat }
    },
    Pixel: class {
      constructor(public x: number, public y: number) {}
      getX() { return this.x }
      getY() { return this.y }
    },
    Size: class {
      constructor(public width: number, public height: number) {}
    },
    Icon: class {
      constructor(public opts: any) {}
    },
    Bounds: class {
      constructor(public sw: any, public ne: any) {}
      getSouthWest() { return this.sw }
      getNorthEast() { return this.ne }
    },
    Map: class {
      center = new (window as any).AMap.LngLat(116.4, 39.9)
      zoom = 15
      resize = vi.fn()
      setZoomAndCenter = vi.fn((z: number, c: any) => { this.zoom = z; this.center = c })
      setCenter = vi.fn((c: any) => { this.center = c })
      setZoom = vi.fn((z: number) => { this.zoom = z })
      getCenter() { return this.center }
      getZoom() { return this.zoom }
      getBounds() { return new (window as any).AMap.Bounds(this.center, this.center) }
      setBounds = vi.fn()
      on = vi.fn()
      off = vi.fn()
      destroy = vi.fn()
      lngLatToContainer() { return { x: 100, y: 200 } }
      containerToLngLat() { return this.center }
    },
    Marker: class {
      constructor(public opts: any) { createdMarkers.push(opts) }
      on = vi.fn()
      off = vi.fn()
      setMap = vi.fn()
      setPosition = vi.fn()
      setContent = vi.fn()
      setIcon = vi.fn()
      setOffset = vi.fn()
      setAnchor = vi.fn()
      show = vi.fn()
      hide = vi.fn()
      getPosition() { return this.opts.position }
    },
    Polyline: class { setMap = vi.fn(); on = vi.fn(); off = vi.fn(); setPath = vi.fn(); setOptions = vi.fn() },
    Polygon: class { setMap = vi.fn(); on = vi.fn(); off = vi.fn(); setPath = vi.fn(); setOptions = vi.fn() },
    Circle: class { setMap = vi.fn(); setCenter = vi.fn(); setRadius = vi.fn(); setOptions = vi.fn() },
    InfoWindow: class { open = vi.fn(); close = vi.fn(); setMap = vi.fn(); setPosition = vi.fn(); setContent = vi.fn() },
    AutoComplete: class {
      setPageCapacity = vi.fn()
      setPageIndex = vi.fn()
      search(_kw: string, cb: any) {
        cb('complete', {
          tips: [{ id: 'a1', name: '人民广场', address: '黄浦区', adcode: '310101', location: { lng: 121.47, lat: 31.23 } }],
        })
      }
    },
    PlaceSearch: class {},
    Geocoder: class {
      getAddress(_pt: any, cb: any) {
        cb('complete', {
          info: 'OK',
          regeocode: {
            formattedAddress: '上海市黄浦区人民大道',
            addressComponent: { province: '上海市', city: '上海市', district: '黄浦区', adcode: '310101' },
          },
        })
      }
    },
  }
  return { createdMarkers }
}

function installGoogleModernMock() {
  const mapOptions: any[] = []
  const markerInstances: any[] = []
  const fetchFields = vi.fn(async function (this: any) {
    this.displayName = 'Tokyo Tower'
    this.formattedAddress = '4 Chome-2-8 Shibakoen, Minato City, Tokyo'
    this.location = { lat: () => 35.658581, lng: () => 139.745433 }
    this.addressComponents = [
      { longText: 'Japan', shortText: 'JP', types: ['country'] },
      { longText: 'Tokyo', shortText: 'Tokyo', types: ['administrative_area_level_1'] },
      { longText: 'Minato City', shortText: 'Minato', types: ['locality'] },
    ]
  })
  const prediction = {
    placeId: 'g-place-1',
    mainText: { text: 'Tokyo Tower' },
    text: { text: 'Tokyo Tower, Minato City, Tokyo' },
    toPlace: () => ({ fetchFields }),
  }
  ;(window as any).google = {
    maps: {
      Map: class {
        constructor(_el: HTMLElement, opts: any) { mapOptions.push(opts) }
        addListener = () => ({ remove: vi.fn() })
        getCenter() { return { lat: () => 35.65, lng: () => 139.74 } }
        getZoom() { return 14 }
        setCenter = vi.fn()
        setZoom = vi.fn()
        fitBounds = vi.fn()
        getBounds() {
          return {
            getSouthWest: () => ({ lat: () => 35.6, lng: () => 139.7 }),
            getNorthEast: () => ({ lat: () => 35.7, lng: () => 139.8 }),
          }
        }
      },
      marker: {
        AdvancedMarkerElement: class {
          constructor(public opts: any) { markerInstances.push(this) }
          addEventListener = vi.fn()
          removeEventListener = vi.fn()
          map: any = null
        },
      },
      places: {
        AutocompleteSessionToken: class {},
        AutocompleteSuggestion: {
          fetchAutocompleteSuggestions: vi.fn(async () => ({
            suggestions: [{ placePrediction: prediction }],
          })),
        },
        Place: class {
          fetchFields = fetchFields
        },
      },
      Polyline: class { setMap = vi.fn(); addListener = () => ({ remove: vi.fn() }) },
      Polygon: class { setMap = vi.fn(); addListener = () => ({ remove: vi.fn() }) },
      Circle: class { setMap = vi.fn() },
      InfoWindow: class { open = vi.fn(); close = vi.fn() },
      Geocoder: class {
        async geocode() {
          return {
            results: [
              {
                formatted_address: 'Tokyo Tower, Tokyo, Japan',
                address_components: [
                  { long_name: 'Japan', short_name: 'JP', types: ['country'] },
                  { long_name: 'Tokyo', short_name: 'Tokyo', types: ['administrative_area_level_1'] },
                ],
              },
            ],
          }
        }
      },
      event: { trigger: vi.fn() },
    },
  }
  return { mapOptions, markerInstances, fetchFields }
}

function installQqmapMock() {
  ;(window as any).qq = {
    maps: {
      LatLng: class { constructor(public lat: number, public lng: number) {} getLat() { return this.lat } getLng() { return this.lng } },
      Overlay: class {},
      Map: class {
        center = { getLat: () => 39.9, getLng: () => 116.4 }
        getCenter() { return this.center }
        getZoom() { return 15 }
        setCenter = vi.fn()
        setZoom = vi.fn()
        getBounds() { return { getSouthWest: () => this.center, getNorthEast: () => this.center } }
      },
      Marker: class { setMap = vi.fn() },
      Polyline: class { setMap = vi.fn() },
      Polygon: class { setMap = vi.fn() },
      Circle: class { setMap = vi.fn() },
      SearchService: class {
        constructor(public opts: any) {}
        search() {
          this.opts.complete({
            type: 'POI_LIST',
            detail: { pois: [{ id: 'q1', name: '故宫', address: '东城区', latLng: { getLat: () => 39.91, getLng: () => 116.39 } }] },
          })
        }
      },
      Geocoder: class {
        constructor(public opts: any) {}
        getAddress() {
          this.opts.complete({
            detail: {
              address: '北京市东城区景山前街',
              addressComponents: { province: '北京市', city: '北京市', district: '东城区' },
            },
          })
        }
      },
      event: { addListener: () => ({}), removeListener: vi.fn(), trigger: vi.fn() },
    },
  }
}

function installQqmapglMock() {
  const layerMock = {
    on: vi.fn(),
    off: vi.fn(),
    setStyles: vi.fn(),
    setGeometries: vi.fn(),
    updateGeometries: vi.fn(),
    remove: vi.fn(),
    setMap: vi.fn(),
    destroy: vi.fn(),
  }
  ;(window as any).TMap = {
    LatLng: class { constructor(public lat: number, public lng: number) {} getLat() { return this.lat } getLng() { return this.lng } },
    Map: class {
      getCenter() { return { getLat: () => 39.9, getLng: () => 116.4 } }
      getZoom() { return 15 }
      setCenter = vi.fn()
      setZoom = vi.fn()
      on = vi.fn()
      off = vi.fn()
      destroy = vi.fn()
      getBounds() { return { getSouthWest: () => ({ getLat: () => 39.8, getLng: () => 116.3 }), getNorthEast: () => ({ getLat: () => 40, getLng: () => 116.5 }) } }
    },
    MultiMarker: class { constructor() { return layerMock } },
    MultiPolyline: class { setMap = vi.fn(); on = vi.fn(); off = vi.fn(); destroy = vi.fn() },
    MultiPolygon: class { setMap = vi.fn(); on = vi.fn(); off = vi.fn(); destroy = vi.fn() },
    MultiCircle: class { setMap = vi.fn(); destroy = vi.fn() },
    InfoWindow: class { open = vi.fn(); close = vi.fn(); destroy = vi.fn() },
    service: {
      Suggestion: class {
        async getSuggestions() {
          return { status: 0, data: [{ id: 't1', title: '腾讯滨海', address: '南山区', adcode: '440305', location: { lat: 22.52, lng: 113.93 } }] }
        }
      },
      Geocoder: class {
        async getAddress() {
          return { status: 0, result: { address: '深圳市南山区', ad_info: { province: '广东省', city: '深圳市', district: '南山区', adcode: '440305' } } }
        }
      },
    },
  }
  return { layerMock }
}

function installBmapglMock() {
  ;(window as any).BMapGL = {
    Point: class { constructor(public lng: number, public lat: number) {} },
    Size: class { constructor(public width: number, public height: number) {} },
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
      addEventListener = vi.fn()
      removeEventListener = vi.fn()
      addOverlay = vi.fn()
      removeOverlay = vi.fn()
      openInfoWindow = vi.fn()
      closeInfoWindow = vi.fn()
      checkResize = vi.fn()
      getCenter() { return { lng: 116.404, lat: 39.915 } }
      getZoom() { return 15 }
      getBounds() { return { getSouthWest: () => ({ lng: 116.3, lat: 39.8 }), getNorthEast: () => ({ lng: 116.5, lat: 40 }) } }
      destroy = vi.fn()
    },
    Marker: class { setZIndex = vi.fn(); addEventListener = vi.fn(); removeEventListener = vi.fn() },
    Polyline: class { addEventListener = vi.fn(); removeEventListener = vi.fn() },
    Polygon: class { addEventListener = vi.fn(); removeEventListener = vi.fn() },
    Circle: class {},
    InfoWindow: class {},
    LocalSearch: class {
      constructor(_t: any, public opts: any) {}
      setPageCapacity = vi.fn()
      setPageIndex = vi.fn()
      search() {
        this.opts.onSearchComplete({
          getCurrentNumPois: () => 1,
          getPoi: () => ({ uid: 'b1', title: '天安门', address: '东城区', point: { lng: 116.403963, lat: 39.915119 } }),
        })
      }
    },
    Geocoder: class {
      getLocation(_pt: any, cb: any) {
        cb({
          address: '北京市东城区东长安街',
          addressComponents: { province: '北京市', city: '北京市', district: '东城区' },
        })
      }
    },
  }
}

afterEach(() => {
  delete (window as any).AMap
  delete (window as any).google
  delete (window as any).qq
  delete (window as any).TMap
  delete (window as any).BMapGL
  vi.restoreAllMocks()
})

describe('5-vendor driver contract suite', () => {
  it('amap: fixes icon.anchor (both x and y), overlays, search & reverseGeocode', async () => {
    const { createdMarkers } = installAmapMock()
    const map = await createMap({
      container: document.createElement('div'),
      provider: amap({ apiKey: 'k' }),
      center: [121.47, 31.23],
    })
    map.addMarker({
      position: [121.47, 31.23],
      icon: { url: 'https://example.com/pin.png', size: [32, 40], anchor: [16, 40] },
    })
    expect(createdMarkers[0].offset.getX()).toBe(-16)
    expect(createdMarkers[0].offset.getY()).toBe(-40)
    expect(createdMarkers[0].anchor).toBe('top-left')

    map.addCircle({ center: [121.47, 31.23], radius: 300 })
    const s = await map.search('人民广场')
    expect(s.items[0].name).toBe('人民广场')
    const g = await map.reverseGeocode([121.47, 31.23])
    expect(g.adcode).toBe('310101')
    expect(g.district).toBe('黄浦区')
    map.destroy()
  })

  it('google: uses DEMO_MAP_ID, AdvancedMarkerElement, Places API (New) & immutable resolvePoiDetail', async () => {
    const { mapOptions, markerInstances, fetchFields } = installGoogleModernMock()
    const map = await createMap({
      container: document.createElement('div'),
      provider: google({ apiKey: 'g-key' }),
      center: [139.74, 35.65],
    })
    expect(mapOptions[0].mapId).toBe('DEMO_MAP_ID')

    const el = document.createElement('div')
    el.textContent = 'Custom'
    map.addMarker({ position: [139.74, 35.65], element: el })
    expect(markerInstances[0].opts.content).toBe(el)

    const res = await map.search('Tokyo Tower')
    expect(res.items[0].needsDetail).toBe(true)
    const detailed = await map.resolvePoiDetail(res.items[0])
    expect(fetchFields).toHaveBeenCalledTimes(1)
    expect(res.items[0].location).toBeUndefined() // 原对象严格不可变
    expect(detailed.needsDetail).toBe(false)
    expect(detailed.location?.lat).toBeCloseTo(35.658581, 5)
    expect(detailed.countryCode).toBe('JP')
    map.destroy()
  })

  it('qqmap / qqmapgl / bmapgl: unified search, reverseGeocode, clearInfoWindows & batch layer', async () => {
    installQqmapMock()
    const mQq = await createMap({ container: document.createElement('div'), provider: qqmap({ apiKey: 'q' }) })
    const iw = mQq.addInfoWindow({ position: [116.4, 39.9], content: 'hi' })
    expect(iw.isOpen()).toBe(true)
    mQq.clearInfoWindows()
    expect(iw.isOpen()).toBe(false)
    expect((await mQq.search('故宫')).items[0].name).toBe('故宫')
    expect((await mQq.reverseGeocode([116.4, 39.9])).district).toBe('东城区')
    mQq.destroy()

    const { layerMock } = installQqmapglMock()
    const mGl = await createMap({ container: document.createElement('div'), provider: qqmapgl({ apiKey: 'g' }) })
    expect(mGl.capabilities.batchMarkerLayer).toBe(true)
    mGl.addMarkerLayer({ items: [{ id: 'p1', position: [113.93, 22.52] }] })
    expect(layerMock.setGeometries).not.toHaveBeenCalled() // created via MultiMarker constructor
    expect((await mGl.search('腾讯')).items[0].adcode).toBe('440305')
    expect((await mGl.reverseGeocode([113.93, 22.52])).adcode).toBe('440305')
    mGl.destroy()

    installBmapglMock()
    const mBd = await createMap({ container: document.createElement('div'), provider: bmapgl({ apiKey: 'b' }) })
    expect(mBd.coordinateType).toBe('gcj02')
    const bdSearch = await mBd.search('天安门')
    expect(bdSearch.items[0].location?.lng).not.toBeCloseTo(116.403963, 3) // 自动从 BD-09 转为 GCJ-02
    expect((await mBd.reverseGeocode([116.397, 39.909])).province).toBe('北京市')
    mBd.destroy()
  })
})
