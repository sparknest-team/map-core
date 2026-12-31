import type { AdcodeResolver } from '../map/base/adcode-resolver'
import type { CoordinateSystem } from '../map/base/location'
import type { GeocoderHandler, GeocoderOptions } from '../map/base/SearchServiceBasic'
import type { MapControlsConfig } from '../map/interface'
import type { VendorId } from '../types'

/** SDK 加载策略。 */
export interface MapLoaderOptions {
  /** 就绪探测超时（ms），默认 10000 */
  timeoutMs?: number
  /** 就绪探测间隔（ms），默认 200 */
  pollIntervalMs?: number
  /** script 加载失败最大重试次数（指数退避），默认 3 */
  retries?: number
  /** CSP nonce；缺省回退页面已有 script[nonce] */
  nonce?: string
}

/**
 * 创建 MapContext 的全部配置。
 * 密钥与自定义服务一律由使用方注入，包内不携带任何默认密钥或私有网关端点。
 */
export interface MapCoreConfig<V extends VendorId = VendorId> {
  /** 地图厂商 */
  vendor: V
  /** 厂商 JSAPI 访问密钥（必填）。注意：浏览器端 apiKey 天然可见，务必在厂商后台配置域名白名单 */
  apiKey: string
  /** 完整覆盖 SDK 地址（默认按厂商公开模板拼接） */
  sdkUrl?: string
  /** 高德安全密钥（2021-12 之后申请的高德 apiKey 必须配置） */
  securityJsCode?: string
  /**
   * 附加扩展插件 / `libraries` 列表（与各厂商默认内置基础能力自动并集去重，不会覆盖内置逆地理与搜索）：
   * - `amap`：默认内置 `['Geocoder', 'AutoComplete', 'PlaceSearch']`，额外传入项追加至 `&plugin=`（已加载后支持运行时 `AMap.plugin` 增量补载）；
   * - `qqmap`：默认内置 `['place', 'geometry']`，额外传入项追加至 `&libraries=`；
   * - `qqmapgl`：默认内置 `['service', 'geometry']`，额外传入项追加至 `&libraries=`（注意：使用 `qqmapgl` 内置客户端检索/逆地理 `TMap.service` 时，需在腾讯位置服务控制台为该 Key 勾选开启「WebServiceAPI（域名白名单）」，或通过外部 `search` / `geocoder` 函数接管；2D `qqmap` 无此限制）；
   * - `google`：默认内置 `['places', 'geometry']`，额外传入项追加至 `libraries=`；
   * - `bmapgl`：主包已全内置，忽略此项。
   */
  plugins?: string[]
  /** Google Maps SDK 语言（如 'zh-CN' / 'en-US'；不传则跟随浏览器语言） */
  language?: string
  /** Google Maps SDK 区域偏置（如 'CN' / 'US'） */
  region?: string
  /**
   * 对外交互使用的坐标系（四端通用）：
   * - 默认值：`google` 默认为 `'wgs84'`（国外原始坐标不转换）；`amap` / `qqmap` / `bmapgl` 默认为 `'gcj02'`；
   * - 任意厂商均可显式指定 `'wgs84' | 'gcj02' | 'bd09'`（例如在 `amap` / `qqmap` 上使用 `'bd09'`，或在 `bmapgl` 上直出原始 `'bd09'`），
   *   适配层会在边界自动完成与厂商底层原生坐标系的双向转换。
   */
  coordinateType?: CoordinateSystem
  /**
   * Context 级默认逆地理配置（`handler` 自定义接管函数，或 `{ handler, sdk, adcodeResolver }`）。
   * 生产环境对字段精度与实时 `adcode` 有强要求时，优先推荐通过 `geocoder.handler` 接入企业服务端 GIS 接口。
   */
  geocoder?: GeocoderOptions | GeocoderHandler
  /**
   * 可选：外部注入的 6 位 `adcode` 补齐函数（供腾讯 V2 / 百度 WebGL 等客户端 JSAPI 原生不返回 `adcode` 的场景使用）。
   * 可配合 `createAdcodeResolver(regionOptions)` 注入业务省市区级联树或 `@sparknest/area-data` 静态兜底快照。
   */
  adcodeResolver?: AdcodeResolver
  /** Context 级默认地图自绘控制器配置（默认开启定位与缩放，可在单实例 `new Map({ controls })` 中覆盖） */
  controls?: boolean | MapControlsConfig
  loader?: MapLoaderOptions
}
