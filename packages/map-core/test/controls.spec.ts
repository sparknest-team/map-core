// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearVendorNamespaces, setVendorNamespace } from '../src/map/vendor-ns'
import { resetVendorCoordinateTypes, setVendorCoordinateType } from '../src/map/base/vendor-coord'
import { wgs84ToGcj02 } from '../src/map/base/location'
import AmapMap from '../src/map/amap/Map'
import AmapLngLat from '../src/map/amap/LngLat'
import QqmapMap from '../src/map/qqmap/Map'
import QqmapglMap from '../src/map/qqmapgl/Map'
import QqmapglLngLat from '../src/map/qqmapgl/LngLat'
import GoogleMap from '../src/map/google/Map'
import GoogleLngLat from '../src/map/google/LngLat'
import BmapMap from '../src/map/bmapgl/Map'
import BmapLngLat from '../src/map/bmapgl/LngLat'
import { MapLocateError } from '../src/errors'

describe('Unified MapControlsManager & Native Vendor Control Suppression', () => {
  afterEach(() => {
    clearVendorNamespaces()
    resetVendorCoordinateTypes()
    document.getElementById('sparknest-map-core-style')?.remove()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('disables native controls unconditionally across all 5 vendors (google, qqmap, qqmapgl, amap, bmapgl)', () => {
    let googleInitOpts: any
    let qqInitOpts: any
    let qqglInitOpts: any
    const amapAddedControls: any[] = []
    const bmapAddedControls: any[] = []

    setVendorNamespace('google', {
      LatLng: class {
        constructor(private _lat: number, private _lng: number) {}
        lat() { return this._lat }
        lng() { return this._lng }
      },
      Map: class {
        constructor(_el: any, opts: any) { googleInitOpts = opts }
        addListener() { return { remove() {} } }
        getZoom() { return 14 }
        getCenter() { return undefined }
      },
    })
    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      Map: class {
        constructor(_el: any, opts: any) { qqInitOpts = opts }
        getZoom() { return 14 }
        getCenter() { return { getLat: () => 39.9, getLng: () => 116.4 } }
      },
      event: {
        addListener: () => ({}),
        removeListener: () => {},
      },
    })
    setVendorNamespace('qqmapgl', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      Map: class {
        constructor(_el: any, opts: any) { qqglInitOpts = opts }
        on() {}
        off() {}
        getZoom() { return 14 }
        getCenter() { return { getLat: () => 39.9, getLng: () => 116.4 } }
        destroy() {}
      },
    })
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {
        addControl(c: any) { amapAddedControls.push(c) }
        on() {}
        off() {}
        getZoom() { return 14 }
        getCenter() { return { getLng: () => 116.4, getLat: () => 39.9 } }
      },
    })
    setVendorNamespace('bmapgl', {
      Point: class {
        constructor(public lng: number, public lat: number) {}
      },
      Map: class {
        centerAndZoom() {}
        enableDragging() {}
        disableDragging() {}
        enableKeyboard() {}
        disableKeyboard() {}
        enableScrollWheelZoom() {}
        disableScrollWheelZoom() {}
        enableDoubleClickZoom() {}
        disableDoubleClickZoom() {}
        addControl(c: any) { bmapAddedControls.push(c) }
        addEventListener() {}
        removeEventListener() {}
        getZoom() { return 14 }
        getCenter() { return { lng: 116.4, lat: 39.9 } }
      },
    })

    new GoogleMap({ container: document.createElement('div'), center: new GoogleLngLat(139.7, 35.6), zoomEnable: true })
    expect(googleInitOpts.disableDefaultUI).toBe(true)
    expect(googleInitOpts.zoomControl).toBe(false)
    expect(googleInitOpts.scaleControl).toBe(false)
    expect(googleInitOpts.fullscreenControl).toBe(false)

    new QqmapMap({ container: document.createElement('div') })
    expect(qqInitOpts.zoomControl).toBe(false)
    expect(qqInitOpts.panControl).toBe(false)
    expect(qqInitOpts.scaleControl).toBe(false)
    expect(qqInitOpts.mapTypeControl).toBe(false)

    new QqmapglMap({ container: document.createElement('div'), center: new QqmapglLngLat(116.4, 39.9) })
    expect(qqglInitOpts.showControl).toBe(false)

    new AmapMap({ container: document.createElement('div'), center: new AmapLngLat(116.4, 39.9) })
    expect(amapAddedControls).toHaveLength(0)

    new BmapMap({ container: document.createElement('div'), center: new BmapLngLat(116.4, 39.9) })
    expect(bmapAddedControls).toHaveLength(0)
  })

  it('renders locate + zoom in bottom-right by default, injects --sparknest-map-control-* styles, and supports dynamic setControls / zoom / scale / fullscreen', async () => {
    let currentZoom = 14
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {
        on() {}
        off() {}
        getZoom() { return currentZoom }
        setZoom(z: number) { currentZoom = z }
        getCenter() { return { getLng: () => 116.397, getLat: () => 39.909 } }
        setCenter() {}
      },
    })

    const container = document.createElement('div')
    document.body.appendChild(container)

    const map = new AmapMap({ container, zoom: 14 })

    const styleEl = document.getElementById('sparknest-map-core-style')
    expect(styleEl).not.toBeNull()
    expect(styleEl?.textContent).toContain('--sparknest-map-control-bg')
    expect(styleEl?.textContent).toContain('--c-sys-color-surface-overlay')
    expect(styleEl?.textContent).toContain('--mp-sys-color-surface-overlay')
    expect(styleEl?.textContent).toContain('--c-sys-color-content-accent')
    expect(styleEl?.textContent).toContain('--mp-sys-color-content-accent')
    expect(styleEl?.textContent).toContain('--c-sys-color-state-hover')
    expect(styleEl?.textContent).toContain('--mp-sys-color-state-hover')

    const controlsRoot = container.querySelector('.sparknest-map-controls')
    expect(controlsRoot?.getAttribute('data-theme')).toBe('auto')
    expect(container.querySelector('.sparknest-map-control-slot--bottom-right .sparknest-map-control-locate')).not.toBeNull()
    expect(container.querySelector('.sparknest-map-control-slot--bottom-right .sparknest-map-control-zoom')).not.toBeNull()
    expect(container.querySelector('.sparknest-map-control-scale')).toBeNull()
    expect(container.querySelector('.sparknest-map-control-fullscreen')).toBeNull()

    // Zoom + / - buttons clamp within [minZoom, maxZoom]
    const zoomInBtn = container.querySelector('.sparknest-map-control-zoom-in') as HTMLButtonElement
    const zoomOutBtn = container.querySelector('.sparknest-map-control-zoom-out') as HTMLButtonElement
    zoomInBtn.click()
    expect(currentZoom).toBe(15)
    zoomOutBtn.click()
    expect(currentZoom).toBe(14)

    // Dynamic setControls: enable scale + fullscreen and switch to dark theme
    map.setControls({
      theme: 'dark',
      locate: { position: 'bottom-right' },
      zoom: { minZoom: 14, maxZoom: 15 },
      scale: true,
      fullscreen: true,
    })
    expect(container.querySelector('.sparknest-map-controls')?.getAttribute('data-theme')).toBe('dark')
    expect(container.querySelector('.sparknest-map-control-scale-label')?.textContent).toMatch(/m|km/)
    expect((container.querySelector('.sparknest-map-control-zoom-out') as HTMLButtonElement).disabled).toBe(true)

    // Fullscreen fallback & fullscreenChange event
    const onFs = vi.fn()
    map.on('fullscreenChange', onFs)
    ;(container as any).requestFullscreen = undefined
    await map.setFullscreen(true)
    expect(map.isFullscreen()).toBe(true)
    expect(container.classList.contains('sparknest-map-wrapper--fullscreen')).toBe(true)
    expect(onFs).toHaveBeenCalledWith({ fullscreen: true })

    await map.setFullscreen(false)
    expect(map.isFullscreen()).toBe(false)
    expect(onFs).toHaveBeenLastCalledWith({ fullscreen: false })

    // controls: false unmounts everything
    map.setControls(false)
    expect(container.querySelector('.sparknest-map-controls')).toBeNull()

    map.destroy()
    container.remove()
  })

  it('locate converts browser WGS-84 coordinates to vendor coordinateType, pans map center, and reports MapLocateError on failure', async () => {
    let centeredTo: any
    setVendorNamespace('amap', {
      LngLat: class {
        constructor(public lng: number, public lat: number) {}
        getLng() { return this.lng }
        getLat() { return this.lat }
      },
      Map: class {
        on() {}
        off() {}
        getZoom() { return 15 }
        getCenter() { return { getLng: () => 116.397, getLat: () => 39.909 } }
        setCenter(c: any) { centeredTo = c }
      },
    })
    setVendorCoordinateType('amap', 'gcj02')

    const wgsLng = 116.3912757
    const wgsLat = 39.9073385
    const [expectedGcjLng, expectedGcjLat] = wgs84ToGcj02([wgsLng, wgsLat])

    const onSuccess = vi.fn()
    const onError = vi.fn()
    const onLocateEvent = vi.fn()
    const onLocateErrorEvent = vi.fn()

    let shouldFail = false
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: any, error: any) => {
          if (shouldFail) {
            error({ code: 1, message: 'User denied Geolocation' })
          } else {
            success({ coords: { longitude: wgsLng, latitude: wgsLat, accuracy: 18 } })
          }
        },
      },
    })

    const container = document.createElement('div')
    const map = new AmapMap({
      container,
      controls: {
        locate: { onSuccess, onError },
      },
    })
    map.on('locate', onLocateEvent)
    map.on('locateError', onLocateErrorEvent)

    const result = await map.locate()
    expect(result.coordinateType).toBe('gcj02')
    expect(result.lng).toBeCloseTo(expectedGcjLng, 5)
    expect(result.lat).toBeCloseTo(expectedGcjLat, 5)
    expect(result.accuracy).toBe(18)
    expect(centeredTo.lng).toBeCloseTo(expectedGcjLng, 5)
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(onLocateEvent).toHaveBeenCalledTimes(1)

    // Failure path: permission denied
    shouldFail = true
    await expect(map.locate()).rejects.toBeInstanceOf(MapLocateError)
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0][0].code).toBe('PERMISSION_DENIED')
    expect(onLocateErrorEvent).toHaveBeenCalledTimes(1)
    expect(
      container
        .querySelector('.sparknest-map-control-locate')
        ?.classList.contains('sparknest-map-control-locate--error'),
    ).toBe(true)

    map.destroy()
  })

  it('locks map center during zoom control clicks and blocks pointer/mouse/touch events from bubbling to map canvas', () => {
    let currentZoom = 15
    let currentCenter = { lat: 39.90923, lng: 116.397428, getLat() { return this.lat }, getLng() { return this.lng } }

    setVendorNamespace('qqmapgl', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      Map: class {
        on() {}
        off() {}
        getZoom() { return currentZoom }
        setZoom(z: number) {
          currentZoom = z
          // Simulate vendor drift around cursor focal point when setZoom runs
          currentCenter = {
            lat: 39.905,
            lng: 116.402,
            getLat() { return this.lat },
            getLng() { return this.lng },
          }
        }
        getCenter() { return currentCenter }
        setCenter(c: any) {
          currentCenter = {
            lat: c.getLat(),
            lng: c.getLng(),
            getLat() { return this.lat },
            getLng() { return this.lng },
          }
        }
        destroy() {}
      },
    })

    const container = document.createElement('div')
    const leakedEvents: string[] = []
    for (const evName of [
      'click',
      'dblclick',
      'mousedown',
      'mouseup',
      'mousemove',
      'pointerdown',
      'pointerup',
      'pointermove',
      'touchstart',
      'touchend',
      'touchmove',
      'wheel',
      'contextmenu',
    ]) {
      container.addEventListener(evName, () => leakedEvents.push(evName))
    }

    const map = new QqmapglMap({
      container,
      zoom: 15,
      center: new QqmapglLngLat(116.397428, 39.90923),
    })

    const zoomInBtn = container.querySelector('.sparknest-map-control-zoom-in') as HTMLButtonElement
    for (const evName of ['pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'contextmenu']) {
      zoomInBtn.dispatchEvent(new Event(evName, { bubbles: true }))
    }
    expect(leakedEvents).toHaveLength(0)

    zoomInBtn.click()
    expect(currentZoom).toBe(16)
    expect(map.getCenter().getLng()).toBeCloseTo(116.397428, 6)
    expect(map.getCenter().getLat()).toBeCloseTo(39.90923, 6)

    map.destroy()
  })

  it('re-locks center on async zoomEnd when a vendor zoom animation drifts after setZoom returns', () => {
    vi.useFakeTimers()
    let currentZoom = 15
    let currentCenter = { lat: 39.90923, lng: 116.397428, getLat() { return this.lat }, getLng() { return this.lng } }
    const bus = new Map<string, Set<(...args: any[]) => void>>()

    setVendorNamespace('qqmap', {
      LatLng: class {
        constructor(public lat: number, public lng: number) {}
        getLat() { return this.lat }
        getLng() { return this.lng }
      },
      Map: class {
        getZoom() { return currentZoom }
        setZoom(z: number) { currentZoom = z }
        getCenter() { return currentCenter }
        setCenter(c: any) {
          currentCenter = {
            lat: c.getLat(),
            lng: c.getLng(),
            getLat() { return this.lat },
            getLng() { return this.lng },
          }
        }
      },
      event: {
        addListener: (_t: any, ev: string, fn: (...args: any[]) => void) => {
          if (!bus.has(ev)) bus.set(ev, new Set())
          bus.get(ev)!.add(fn)
          return { ev, fn }
        },
        removeListener: (h: any) => bus.get(h.ev)?.delete(h.fn),
      },
    })

    const container = document.createElement('div')
    const map = new QqmapMap({ container, zoom: 15 })
    const zoomInBtn = container.querySelector('.sparknest-map-control-zoom-in') as HTMLButtonElement
    zoomInBtn.click()
    expect(currentZoom).toBe(16)

    // Simulate async zoom animation drifting center right before zoom_changed fires
    currentCenter = {
      lat: 39.88,
      lng: 116.45,
      getLat() { return this.lat },
      getLng() { return this.lng },
    }
    bus.get('zoom_changed')?.forEach((fn) => fn())
    expect(map.getCenter().getLng()).toBeCloseTo(116.397428, 6)
    expect(map.getCenter().getLat()).toBeCloseTo(39.90923, 6)

    map.destroy()
  })
})
