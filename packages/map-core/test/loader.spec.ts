// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSdkState, isMapError, loadVendorScript, resetSdkState } from '../src/index'
import { amap } from '../src/entries/amap'
import { google } from '../src/entries/google'
import { resetLoaderInflight } from '../src/loader/script-loader'

function stubScriptAppend() {
  const appended: HTMLScriptElement[] = []
  const orig = document.body.appendChild.bind(document.body)
  vi.spyOn(document.body, 'appendChild').mockImplementation((node: Node) => {
    if ((node as HTMLElement).tagName === 'SCRIPT') {
      const script = node as HTMLScriptElement
      appended.push(script)
      // 避免 happy-dom 在 disableJavaScriptFileLoading 下自动同步触发 error
      const clone = document.createComment(`script:${script.id}`)
      return orig(clone) as any
    }
    return orig(node)
  })
  return appended
}

afterEach(() => {
  vi.restoreAllMocks()
  resetSdkState()
  resetLoaderInflight()
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  delete (window as any)._AMapSecurityConfig
  delete (window as any).AMap
  delete (window as any).google
})

describe('script loader & modern provider boot config', () => {
  it('validates empty apiKey with CONFIG_INVALID', async () => {
    await expect(
      loadVendorScript({
        vendor: 'amap',
        apiKey: '',
        url: 'https://example.com/sdk.js',
        signature: 's',
        baseSignature: 'b',
        isReady: () => false,
      }),
    ).rejects.toSatisfy((err) => isMapError(err, 'CONFIG_INVALID'))
  })

  it('configures AMap serviceHost Nginx proxy mode ahead of securityJsCode', async () => {
    const scripts = stubScriptAppend()
    const p = amap({
      apiKey: 'AMAP_KEY',
      serviceHost: 'https://proxy.example.com/_AMapService',
      securityJsCode: 'IGNORED_DEV_SECRET',
      loader: { retries: 0, pollIntervalMs: 10 },
    })

    const loadPromise = p.load()
    const script = scripts[0]
    expect(script).toBeTruthy()
    expect(window._AMapSecurityConfig?.serviceHost).toBe('https://proxy.example.com/_AMapService')
    expect(window._AMapSecurityConfig?.securityJsCode).toBeUndefined()

    ;(window as any).AMap = {
      Map: class {},
      Geocoder: class {},
      AutoComplete: class {},
      PlaceSearch: class {},
    }
    script.dispatchEvent(new Event('load'))
    await loadPromise
    expect(getSdkState('amap').status).toBe('loaded')
  })

  it('uses loading=async and importLibrary for modern Google Maps provider', async () => {
    const scripts = stubScriptAppend()
    const importLibrary = vi.fn(async (name: string) => {
      if (name === 'maps') return { Map: class {} }
      if (name === 'marker') return { AdvancedMarkerElement: class {} }
      if (name === 'places') return { AutocompleteSuggestion: {}, Place: class {} }
      if (name === 'geocoding') return { Geocoder: class {} }
      return {}
    })

    const p = google({
      apiKey: 'GOOGLE_KEY',
      language: 'en-US',
      region: 'US',
      loader: { retries: 0, pollIntervalMs: 10 },
    })
    const loadPromise = p.load()
    const script = scripts[0]
    expect(script.src).toContain('loading=async')
    expect(script.src).toContain('language=en-US')
    expect(script.src).toContain('region=US')

    ;(window as any).google = { maps: { importLibrary } }
    ;(window as any).__sparknest_map_cb_google?.()
    await loadPromise

    expect(importLibrary).toHaveBeenCalledWith('maps')
    expect(importLibrary).toHaveBeenCalledWith('marker')
    expect(importLibrary).toHaveBeenCalledWith('places')
    expect(importLibrary).toHaveBeenCalledWith('geocoding')
  })

  it('supports timeout error and removes injected script tag', async () => {
    const scripts = stubScriptAppend()
    const p = loadVendorScript({
      vendor: 'custom-timeout',
      apiKey: 'KEY',
      url: 'https://example.com/slow.js',
      signature: 's',
      baseSignature: 'b',
      loader: { retries: 0, timeoutMs: 30, pollIntervalMs: 10 },
      isReady: () => false,
    })
    const removeSpy = vi.spyOn(scripts[0], 'remove')
    await expect(p).rejects.toSatisfy((err) => isMapError(err, 'SDK_LOAD_TIMEOUT'))
    expect(removeSpy).toHaveBeenCalled()
  })
})
