/**
 * 厂商元数据：SDK 地址模板（仅公网公开地址）、就绪探测、命名空间提取。
 * 地址模板中只有使用方传入的 key，包内不内置任何密钥。
 */
import type { VendorId } from '../types'
import type { VendorNamespace } from '../map/vendor-ns'

/** 高德默认随 SDK 加载的插件（可用 config.plugins 覆盖） */
export const DEFAULT_AMAP_PLUGINS = ['Geocoder', 'AutoComplete', 'PlaceSearch', 'ToolBar']

const g = () => globalThis as unknown as Record<string, any>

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
      const plugins = (options?.plugins ?? DEFAULT_AMAP_PLUGINS)
        .map((name) => (name.startsWith('AMap.') ? name : `AMap.${name}`))
        .join(',')
      return `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}&plugin=${plugins}`
    },
    isReady: () => Boolean(g().AMap?.Map),
    getNamespace: () => g().AMap,
  },
  qqmap: {
    buildSdkUrl: (key) =>
      `https://map.qq.com/api/js?v=2.exp&callback=${getVendorSdkCallbackName('qqmap')}&libraries=place,geometry&key=${encodeURIComponent(key)}`,
    isReady: () => Boolean(g().qq?.maps?.Map),
    getNamespace: () => g().qq.maps,
  },
  google: {
    buildSdkUrl: (key, options) => {
      const params = new URLSearchParams()
      if (options?.language) params.set('language', options.language)
      if (options?.region) params.set('region', options.region)
      params.set('key', key)
      params.set('callback', getVendorSdkCallbackName('google')!)
      params.set('libraries', 'places,geometry')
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
