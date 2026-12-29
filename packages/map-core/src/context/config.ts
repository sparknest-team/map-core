import type { RequestAdapter } from '../request/adapter'
import type { VendorId } from '../types'

/** SDK 加载策略。 */
export interface MapLoaderOptions {
  /** 就绪探测超时（ms），默认 10000 */
  timeoutMs?: number
  /** 就绪探测间隔（ms），默认 200 */
  pollIntervalMs?: number
}

/**
 * 创建 MapContext 的全部配置。
 * 密钥与内部端点一律由使用方注入，包内不携带任何默认值。
 */
export interface MapCoreConfig<V extends VendorId = VendorId> {
  /** 地图厂商 */
  vendor: V
  /** 厂商 JSAPI key（必填）。注意：浏览器端 key 天然可见，务必在厂商后台配置域名白名单 */
  key: string
  /** 完整覆盖 SDK 地址（默认按厂商公开模板拼接） */
  sdkUrl?: string
  /** 高德安全密钥（2021-12 之后申请的 key 必须配置） */
  securityJsCode?: string
  /** 高德插件列表，默认 ['Geocoder', 'AutoComplete', 'PlaceSearch', 'ToolBar'] */
  plugins?: string[]
  /**
   * 请求适配器：geocoder.endpoint / 厂商直连必需。
   * 在 context 级注入后，createSearchService 未显式传入时自动复用。
   */
  request?: RequestAdapter
  loader?: MapLoaderOptions
}
