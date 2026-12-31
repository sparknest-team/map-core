// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { loadVendorSdk } from '../src/loader/load-vendor-sdk'
import { clearVendorNamespaces, hasVendorNamespace } from '../src/map/vendor-ns'
import { MapConfigError, MapLoadError, MapLoadTimeoutError } from '../src/errors'

const g = () => globalThis as unknown as Record<string, any>

describe('loadVendorSdk', () => {
  beforeEach(() => {
    clearVendorNamespaces()
    document.querySelectorAll('script').forEach((s) => s.remove())
  })
  afterEach(() => {
    delete g().qq
    delete g().TMap
    delete g().AMap
    vi.useRealTimers()
  })

  it('rejects without a key', async () => {
    await expect(loadVendorSdk('qqmap', '')).rejects.toBeInstanceOf(MapConfigError)
  })

  it('injects exactly one script tag for concurrent loads of the same vendor', async () => {
    // SDK 加载失败会移除标签（保证可重试），因此用 createElement spy 统计注入次数
    const created: Element[] = []
    const origCreate = document.createElement.bind(document)
    const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = origCreate(tag)
      created.push(el)
      return el
    }) as typeof document.createElement)
    try {
      const never = loadVendorSdk('qqmap', 'K1', { timeoutMs: 50, retries: 0 })
      const never2 = loadVendorSdk('qqmap', 'K1', { timeoutMs: 50, retries: 0 })
      await Promise.allSettled([never, never2])
      const scripts = created.filter((el) => el.id === 'sparknest-map-sdk-qqmap')
      expect(scripts).toHaveLength(1)
    } finally {
      spy.mockRestore()
    }
  })

  it('builds the public qqmap SDK url with the provided key', async () => {
    const created: Element[] = []
    const origCreate = document.createElement.bind(document)
    const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = origCreate(tag)
      created.push(el)
      return el
    }) as typeof document.createElement)
    try {
      const never = loadVendorSdk("qqmap", "MY-KEY", { timeoutMs: 30, retries: 0 })
      await expect(never).rejects.toBeInstanceOf(MapLoadError)
      const script = created.find((el) => el.id === 'sparknest-map-sdk-qqmap') as HTMLScriptElement
      expect(script?.src).toContain('https://map.qq.com/api/js?v=2.exp')
      expect(script?.src).toContain('key=MY-KEY')
      expect(typeof (globalThis as any).__sparknest_map_cb_qqmap).toBe('function')
      // 失败后标签应已移除，重试可重新注入
      expect(document.getElementById('sparknest-map-sdk-qqmap')).toBeNull()
    } finally {
      spy.mockRestore()
    }
  })

  it('resolves once the vendor global is ready and registers the namespace', async () => {
    g().qq = { maps: { Map: class {} } }
    const ns = await loadVendorSdk('qqmap', 'MY-KEY', { timeoutMs: 1000 })
    expect(ns).toBe(g().qq.maps)
    expect(hasVendorNamespace('qqmap')).toBe(true)
    // 已注册后再次调用直接复用，不再注入 script
    const again = await loadVendorSdk('qqmap', 'MY-KEY')
    expect(again).toBe(ns)
    expect(document.querySelectorAll('script#sparknest-map-sdk-qqmap')).toHaveLength(0)
  })

  it('rejects with MapLoadTimeoutError when the SDK never becomes ready', async () => {
    // 用 stub document 隔离 happy-dom 的同步 script error，验证纯超时路径
    const fakeScript = {
      type: '',
      src: '',
      id: '',
      addEventListener: () => {},
    }
    const fakeDocument = {
      getElementById: () => null,
      createElement: () => fakeScript,
      body: { appendChild: () => {} },
      querySelector: () => null,
    }
    vi.stubGlobal('document', fakeDocument)
    try {
      const promise = loadVendorSdk('qqmap', 'MY-KEY', { timeoutMs: 60, pollIntervalMs: 20, retries: 0 })
      await expect(promise).rejects.toBeInstanceOf(MapLoadTimeoutError)
      expect(hasVendorNamespace('qqmap')).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('amap: writes _AMapSecurityConfig before injecting the script', async () => {
    const created: Element[] = []
    const origCreate = document.createElement.bind(document)
    const spy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const el = origCreate(tag)
      created.push(el)
      return el
    }) as typeof document.createElement)
    try {
      const never = loadVendorSdk('amap', 'MY-KEY', {
        securityJsCode: 'SEC',
        timeoutMs: 30,
      retries: 0,
      })
      await expect(never).rejects.toBeInstanceOf(MapLoadError)
      expect((window as any)._AMapSecurityConfig?.securityJsCode).toBe('SEC')
      const script = created.find((el) => el.id === 'sparknest-map-sdk-amap') as HTMLScriptElement
      expect(script?.src).toContain('https://webapi.amap.com/maps?v=2.0')
      expect(script?.src).toContain('key=MY-KEY')
      expect(script?.src).toContain('plugin=AMap.Geocoder')
    } finally {
      spy.mockRestore()
    }
  })

  it('allows multi-vendor coexistence without false drift warning, but warns on same-vendor option drift', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      g().qq = { maps: { Map: class {} } }
      g().AMap = {
        Map: class {},
        Geocoder: class {},
        AutoComplete: class {},
        PlaceSearch: class {},
        ToolBar: class {},
      }
      await loadVendorSdk('qqmap', 'QQ-KEY')
      await loadVendorSdk('amap', 'AMAP-KEY')
      expect(warnSpy).not.toHaveBeenCalled()

      await loadVendorSdk('qqmap', 'QQ-DIFFERENT-KEY')
      expect(warnSpy).toHaveBeenCalledTimes(1)
    } finally {
      warnSpy.mockRestore()
    }
  })

  it('merges custom plugins additively across amap, qqmap, qqmapgl, and google without dropping built-in defaults, and incrementally loads extra amap plugins', async () => {
    const { VENDOR_META } = await import('../src/loader/vendors')

    const amapUrl = VENDOR_META.amap.buildSdkUrl('K', { plugins: ['MarkerCluster', 'AMap.Geocoder'] })
    expect(amapUrl).toContain(
      'plugin=AMap.Geocoder,AMap.AutoComplete,AMap.PlaceSearch,AMap.ToolBar,AMap.MarkerCluster',
    )

    const qqUrl = VENDOR_META.qqmap.buildSdkUrl('K', { plugins: ['visualization', 'place'] })
    expect(qqUrl).toContain('libraries=place,geometry,visualization')

    const qqglUrl = VENDOR_META.qqmapgl.buildSdkUrl('K', { plugins: ['visualization'] })
    expect(qqglUrl).toContain('https://map.qq.com/api/gljs?v=1.exp')
    expect(qqglUrl).toContain('libraries=service,geometry,visualization')

    const googleUrl = VENDOR_META.google.buildSdkUrl('K', { plugins: ['drawing', 'marker'] })
    expect(decodeURIComponent(googleUrl)).toContain('libraries=places,geometry,drawing,marker')

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const pluginCalls: any[] = []
    g().AMap = {
      Map: class {},
      Geocoder: class {},
      AutoComplete: class {},
      PlaceSearch: class {},
      ToolBar: class {},
      plugin: (names: string[] | string, cb?: () => void) => {
        pluginCalls.push(names)
        g().AMap.MarkerCluster = class {}
        cb?.()
      },
    }
    try {
      await loadVendorSdk('amap', 'AMAP-K')
      expect(pluginCalls).toHaveLength(0)

      await loadVendorSdk('amap', 'AMAP-K', { plugins: ['MarkerCluster'] })
      expect(warnSpy).not.toHaveBeenCalled()
      expect(pluginCalls).toEqual([['AMap.MarkerCluster']])
    } finally {
      warnSpy.mockRestore()
    }
  })
})

describe('sdk state machine', () => {
  it('broadcasts loading and failed status on script failure', async () => {
    const { onSdkStatusChange, resetSdkState } = await import('../src/loader/sdk-state')
    resetSdkState()
    const states: string[] = []
    const off = onSdkStatusChange((s) => states.push(s.status))
    try {
      const never = loadVendorSdk('qqmap', 'K1', { timeoutMs: 30, retries: 0 })
      await expect(never).rejects.toBeInstanceOf(MapLoadError)
      expect(states).toEqual(['loading', 'failed'])
    } finally {
      off()
      resetSdkState()
    }
  })
})
