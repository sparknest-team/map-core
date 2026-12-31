// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { createMap, type MapProvider } from '../src/index'
import { controls } from '../src/entries/controls'

function createSimpleProvider(): { provider: MapProvider; setCamera: ReturnType<typeof vi.fn> } {
  let zoom = 15
  let center = { lng: 116.4, lat: 39.9 }
  const setCamera = vi.fn((opts: any) => {
    if (opts.center) center = opts.center
    if (typeof opts.zoom === 'number') zoom = opts.zoom
  })
  return {
    setCamera,
    provider: {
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
      createMapDriver: () => ({
        bindEvents: () => () => {},
        getCamera: () => ({ center, zoom, pitch: 0, rotation: 0 }),
        setCamera,
        getBounds: () => ({ southWest: center, northEast: center }),
        fitBounds: () => {},
        resize: () => {},
        project: () => ({ x: 0, y: 0 }),
        unproject: () => center,
        setInteraction: () => {},
        createMarker: () => ({ update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createPolyline: () => ({ update: () => {}, onClick: () => () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createPolygon: () => ({ update: () => {}, onClick: () => () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createCircle: () => ({ update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        createInfoWindow: () => ({ open: () => {}, close: () => {}, update: () => {}, remove: () => {}, getNativeInstance: () => ({}) }),
        destroy: () => {},
        getNativeInstance: () => ({}),
      }),
    },
  }
}

describe('controls plugin (@sparknest/map-core/controls)', () => {
  it('injects neutral CSS variables, zooms atomically, updates dynamically, and cleans up on destroy', async () => {
    const { provider, setCamera } = createSimpleProvider()
    const container = document.createElement('div')
    const plugin = controls({ scale: true, fullscreen: true })

    const map = await createMap({
      container,
      provider,
      plugins: [plugin],
    })

    const styleEl = document.getElementById('sparknest-map-controls-style')
    expect(styleEl).toBeTruthy()
    expect(styleEl?.textContent).toContain('--sparknest-map-control-bg')
    expect(styleEl?.textContent).not.toContain('--c-sys-')
    expect(styleEl?.textContent).not.toContain('--mp-sys-')

    const zoomIn = container.querySelector('.sparknest-map-control-zoom-in') as HTMLButtonElement
    expect(zoomIn).toBeTruthy()
    zoomIn.click()
    expect(setCamera).toHaveBeenCalledWith({
      center: { lng: 116.4, lat: 39.9 },
      zoom: 16,
      animate: false,
    })

    // 动态更新为全关
    plugin.update(false)
    expect(container.querySelector('.sparknest-map-controls')).toBeNull()

    // 重新打开
    plugin.update({ locate: true, zoom: false })
    expect(container.querySelector('.sparknest-map-control-locate')).toBeTruthy()
    expect(container.querySelector('.sparknest-map-control-zoom')).toBeNull()

    map.destroy()
    expect(container.querySelector('.sparknest-map-controls')).toBeNull()
  })
})
