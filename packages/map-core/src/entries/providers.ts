/**
 * 动态按需厂商加载路由（`@sparknest/map-core/providers`）。
 * 适用于 `<CMap vendor={vendor} />` 等需要在运行时动态切换厂商的场景，
 * 配合打包器 code-splitting 自动将 5 家驱动拆分为独立异步 chunk。
 */
import type { BuiltinVendorId } from '../core/coord-codec'
import { MapError } from '../core/errors'
import type { MapLoaderOptions } from '../core/types'
import type { MapProvider } from '../driver/types'

export interface BuiltinProviderOptions {
  apiKey: string
  /** 高德开发期安全密钥 */
  securityJsCode?: string
  /** 高德官方生产推荐 Nginx 代理地址 */
  serviceHost?: string
  /** 附加插件 / libraries */
  plugins?: string[]
  /** Google Maps Vector Map ID（默认 `'DEMO_MAP_ID'`） */
  mapId?: string
  /** Google Maps 语言偏好 */
  language?: string
  /** Google Maps 区域偏置 */
  region?: string
  /** 完整覆盖 SDK 地址 */
  sdkUrl?: string
  /** 脚本加载策略 */
  loader?: MapLoaderOptions
}

export async function loadBuiltinProvider(
  vendor: BuiltinVendorId,
  options: BuiltinProviderOptions,
): Promise<MapProvider> {
  switch (vendor) {
    case 'amap': {
      const { amap } = await import('../providers/amap/index')
      return amap({
        apiKey: options.apiKey,
        securityJsCode: options.securityJsCode,
        serviceHost: options.serviceHost,
        plugins: options.plugins,
        sdkUrl: options.sdkUrl,
        loader: options.loader,
      })
    }
    case 'qqmap': {
      const { qqmap } = await import('../providers/qqmap/index')
      return qqmap({
        apiKey: options.apiKey,
        libraries: options.plugins,
        sdkUrl: options.sdkUrl,
        loader: options.loader,
      })
    }
    case 'qqmapgl': {
      const { qqmapgl } = await import('../providers/qqmapgl/index')
      return qqmapgl({
        apiKey: options.apiKey,
        libraries: options.plugins,
        sdkUrl: options.sdkUrl,
        loader: options.loader,
      })
    }
    case 'google': {
      const { google } = await import('../providers/google/index')
      return google({
        apiKey: options.apiKey,
        mapId: options.mapId,
        language: options.language,
        region: options.region,
        libraries: options.plugins,
        sdkUrl: options.sdkUrl,
        loader: options.loader,
      })
    }
    case 'bmapgl': {
      const { bmapgl } = await import('../providers/bmapgl/index')
      return bmapgl({
        apiKey: options.apiKey,
        sdkUrl: options.sdkUrl,
        loader: options.loader,
      })
    }
    default:
      throw new MapError(
        'CONFIG_INVALID',
        `unknown vendor "${String(vendor)}"; expected one of: amap | qqmap | qqmapgl | google | bmapgl`,
      )
  }
}
