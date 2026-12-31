// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createMap, isMapError, type DriverEventCallbacks, type MapProvider } from '../src/index'

function createInteractiveMockProvider() {
  let eventCb: DriverEventCallbacks | undefined
  const resizeSpy = vi.fn()
  const setCameraSpy = vi.fn()
  const driver: ReturnType<MapProvider['createMapDriver']> = {
    bindEvents(cb) {
      eventCb = cb
      return () => {
        eventCb = undefined
      }
    },
    getCamera: () => ({ center: { lng: 116.4, lat: 39.9 }, zoom: 14, pitch: 0, rotation: 0 }),
    setCamera: setCameraSpy,
    getBounds: () => ({
      southWest: { lng: 116.3, lat: 39.8 },
      northEast: { lng: 116.5, lat: 40.0 },
    }),
    fitBounds: () => {},
    resize: resizeSpy,
    project: (pt) => ({ x: pt.lng, y: pt.lat }),
    unproject: (px) => ({ lng: px.x, lat: px.y }),
    setInteraction: () => {},
    createMarker: () => ({ update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
    createPolyline: () => ({ update: () => {}, onClick: () => () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
    createPolygon: () => ({ update: () => {}, onClick: () => () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
    createCircle: () => ({ update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
    createInfoWindow: () => ({ open: () => {}, close: () => {}, update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
    destroy: () => {},
    getNativeInstance: () => ({ raw: true }),
  }
  const provider: MapProvider = {
    vendor: 'mock',
    nativeCrs: 'gcj02',
    defaultCrs: 'gcj02',
    capabilities: {
      pitch: false,
      rotation: false,
      nativeAdcode: false,
      domMarker: false,
      batchMarkerLayer: false,
      vectorCircle: true,
    },
    load: async () => {},
    createMapDriver: () => driver,
  }
  return {
    provider,
    resizeSpy,
    setCameraSpy,
    fireMoveEnd: (lng: number, lat: number, zoom = 14) => eventCb?.onMoveEnd({ lng, lat }, zoom),
    fireTilesLoaded: () => eventCb?.onTilesLoaded(),
  }
}

describe('events, camera source tracking, resize & custom locator', () => {
  it('distinguishes programmatic vs user moveEnd sources', async () => {
    const mock = createInteractiveMockProvider()
    const container = document.createElement('div')
    const map = await createMap({ container, provider: mock.provider })

    const sources: string[] = []
    const off = map.on('moveEnd', (e) => sources.push(e.source))

    map.setCamera({ center: [121.47, 31.23], zoom: 16 })
    mock.fireMoveEnd(121.47, 31.23, 16)

    // 模拟用户真实触摸/指针拖动
    container.dispatchEvent(new Event('pointerdown'))
    mock.fireMoveEnd(121.48, 31.24, 16)

    expect(sources).toEqual(['programmatic', 'user'])
    off()
    mock.fireMoveEnd(121.49, 31.25, 16)
    expect(sources.length).toBe(2)

    map.destroy()
  })

  it('supports once() with timeout/abort and AbortSignal-bound listeners', async () => {
    const mock = createInteractiveMockProvider()
    const map = await createMap({ container: document.createElement('div'), provider: mock.provider })

    const ac = new AbortController()
    const calls: number[] = []
    map.on('tilesLoaded', () => calls.push(1), { signal: ac.signal })
    ac.abort()
    mock.fireTilesLoaded()
    expect(calls).toHaveLength(0)

    const p = map.once('tilesLoaded', { timeoutMs: 200 })
    mock.fireTilesLoaded()
    await expect(p).resolves.toBeUndefined()

    await expect(map.once('tilesLoaded', { timeoutMs: 20 })).rejects.toSatisfy((err) =>
      isMapError(err, 'TIMEOUT'),
    )

    map.destroy()
  })

  it('supports custom locator (e.g. WeChat JS-SDK returning gcj02 directly)', async () => {
    const mock = createInteractiveMockProvider()
    const locator = vi.fn(async () => ({
      lng: 121.473701,
      lat: 31.230416,
      accuracy: 15,
      coordinateType: 'gcj02' as const,
    }))
    const map = await createMap({
      container: document.createElement('div'),
      provider: mock.provider,
      coordinateType: 'gcj02',
      locator,
    })

    const res = await map.locate()
    expect(locator).toHaveBeenCalledTimes(1)
    expect(res.lng).toBeCloseTo(121.473701, 6)
    expect(res.lat).toBeCloseTo(31.230416, 6)
    expect(res.accuracy).toBe(15)
    expect(mock.setCameraSpy).toHaveBeenCalledWith(
      expect.objectContaining({ center: { lng: 121.473701, lat: 31.230416 }, animate: false }),
    )

    map.destroy()
  })

  it('exposes resize() and emits resize events', async () => {
    const mock = createInteractiveMockProvider()
    const map = await createMap({
      container: document.createElement('div'),
      provider: mock.provider,
      autoResize: false,
    })
    const onResize = vi.fn()
    map.on('resize', onResize)
    map.resize()
    expect(mock.resizeSpy).toHaveBeenCalledTimes(1)
    expect(onResize).toHaveBeenCalledTimes(1)
    map.destroy()
  })
})
