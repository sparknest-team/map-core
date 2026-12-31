/**
 * 厂商元数据：SDK 地址模板（仅公网公开地址）、就绪探测、命名空间提取。
 * 地址模板中只有使用方传入的 key，包内不内置任何密钥。
 */
import type { VendorId } from '../types'
import type { VendorNamespace } from '../map/vendor-ns'

/** 高德默认随 SDK 内置加载的基础插件（传入 config.plugins 时自动去重合并，不会冲掉内置基础能力） */
export const DEFAULT_AMAP_PLUGINS = ['Geocoder', 'AutoComplete', 'PlaceSearch', 'ToolBar']

/** 腾讯地图 2D V2 默认加载的附加库（传入 config.plugins 时自动去重追加） */
export const DEFAULT_QQMAP_LIBRARIES = ['place', 'geometry']

/** 腾讯地图 WebGL (`TMap`) 默认加载的附加库（传入 config.plugins 时自动去重追加） */
export const DEFAULT_QQMAPGL_LIBRARIES = ['service', 'geometry']

/** Google Maps 默认加载的附加库（传入 config.plugins 时自动去重追加） */
export const DEFAULT_GOOGLE_LIBRARIES = ['places', 'geometry']

const g = () => globalThis as unknown as Record<string, any>

function mergeUniqueStrings(defaults: readonly string[], extras?: readonly string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of [...defaults, ...(extras ?? [])]) {
    if (typeof raw !== 'string') continue
    const item = raw.trim()
    if (!item || seen.has(item)) continue
    seen.add(item)
    out.push(item)
  }
  return out
}

/**
 * 计算指定厂商合并默认内置能力与用户扩展 `plugins` 后的最终插件/子库列表。
 * - `amap`：统一规范化为 `AMap.Xxx` 并与 `DEFAULT_AMAP_PLUGINS` 并集去重；
 * - `qqmap` / `qqmapgl` / `google`：与各自默认 `libraries` 并集去重；
 * - `bmapgl`：主包已全量内置基础检索与逆地理，无 URL 子库参数，返回空数组。
 */
export function resolveVendorPlugins(vendor: VendorId, plugins?: readonly string[]): string[] {
  if (vendor === 'amap') {
    const normalizedDefaults = DEFAULT_AMAP_PLUGINS.map((n) =>
      n.startsWith('AMap.') ? n : `AMap.${n}`,
    )
    const normalizedExtras = (plugins ?? [])
      .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
      .map((n) => {
        const trimmed = n.trim()
        return trimmed.startsWith('AMap.') ? trimmed : `AMap.${trimmed}`
      })
    return mergeUniqueStrings(normalizedDefaults, normalizedExtras)
  }
  if (vendor === 'qqmap') {
    return mergeUniqueStrings(DEFAULT_QQMAP_LIBRARIES, plugins)
  }
  if (vendor === 'qqmapgl') {
    return mergeUniqueStrings(DEFAULT_QQMAPGL_LIBRARIES, plugins)
  }
  if (vendor === 'google') {
    return mergeUniqueStrings(DEFAULT_GOOGLE_LIBRARIES, plugins)
  }
  return []
}

export function getVendorSdkCallbackName(vendor: VendorId): string | undefined {
  if (vendor === 'amap') return undefined
  return `__sparknest_map_cb_${vendor}`
}

export interface VendorUrlOptions {
  plugins?: string[]
  language?: string
  region?: string
}

export interface VendorMeta {
  buildSdkUrl: (key: string, options?: VendorUrlOptions) => string
  isReady: () => boolean
  getNamespace: () => VendorNamespace
}

export const VENDOR_META: Record<VendorId, VendorMeta> = {
  amap: {
    buildSdkUrl: (key, options) => {
      const plugins = resolveVendorPlugins('amap', options?.plugins).join(',')
      return `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&plugin=${plugins}`
    },
    isReady: () => Boolean(g().AMap?.Map),
    getNamespace: () => g().AMap,
  },
  qqmap: {
    buildSdkUrl: (key, options) => {
      const libraries = resolveVendorPlugins('qqmap', options?.plugins).join(',')
      return `https://map.qq.com/api/js?v=2.exp&callback=${getVendorSdkCallbackName('qqmap')}&libraries=${libraries}&key=${encodeURIComponent(key)}`
    },
    isReady: () => Boolean(g().qq?.maps?.Map),
    getNamespace: () => g().qq.maps,
  },
  qqmapgl: {
    buildSdkUrl: (key, options) => {
      const libraries = resolveVendorPlugins('qqmapgl', options?.plugins).join(',')
      return `https://map.qq.com/api/gljs?v=1.exp&callback=${getVendorSdkCallbackName('qqmapgl')}&libraries=${libraries}&key=${encodeURIComponent(key)}`
    },
    isReady: () => Boolean(g().TMap?.Map),
    getNamespace: () => g().TMap,
  },
  google: {
    buildSdkUrl: (key, options) => {
      const params = new URLSearchParams()
      if (options?.language) params.set('language', options.language)
      if (options?.region) params.set('region', options.region)
      params.set('key', key)
      params.set('callback', getVendorSdkCallbackName('google')!)
      params.set('libraries', resolveVendorPlugins('google', options?.plugins).join(','))
      params.set('v', 'weekly')
      return `https://maps.googleapis.com/maps/api/js?${params.toString()}`
    },
    isReady: () => Boolean(g().google?.maps?.Map),
    getNamespace: () => g().google.maps,
  },
  bmapgl: {
    buildSdkUrl: (key) =>
      `https://api.map.baidu.com/api?v=1.0&type=webgl&ak=${encodeURIComponent(key)}&callback=${getVendorSdkCallbackName('bmapgl')}`,
    isReady: () => Boolean(g().BMapGL?.Map),
    getNamespace: () => g().BMapGL,
  },
}
