/**
 * v1.3 顶层工厂入口：
 * - `createMap(options)`：创建完全实例隔离、纯值对象、原生事件与插件化的地图实例；
 * - `createMapServices(options)`：无底图纯服务入口（仅需搜索 / 逆地理 / POI 详情的表单页面）。
 */
import type { AdcodeResolver } from './adcode-resolver'
import { CoordCodec } from './coord-codec'
import { MapError } from './errors'
import type { CoordinateSystem } from './geo'
import { createMapInstance, resolveContainer, type CreateMapOptions } from './map-instance'
import { buildMapServices, createGeocoderConfigForInstance } from './services'
import type {
  GeocoderConfig,
  MapInstance,
  MapPlugin,
  MapServices,
  SearchHandler,
} from './types'
import type { MapProvider } from '../driver/types'

export type { CreateMapOptions }

export interface CreateMapServicesOptions {
  /** 厂商驱动实例 */
  provider: MapProvider
  /** 对外交互坐标系（严格实例级隔离） */
  coordinateType?: CoordinateSystem
  /** 逆地理解析配置 */
  geocoder?: GeocoderConfig
  /** 自定义关键词搜索函数 */
  search?: SearchHandler
  /** 实例级 6 位 adcode 解析补齐器 */
  adcodeResolver?: AdcodeResolver
  /** 取消 SDK 加载的 AbortSignal */
  signal?: AbortSignal
}

const DEFAULT_CHINA_CENTER = { lng: 116.397428, lat: 39.90923 }
const DEFAULT_GLOBAL_CENTER = { lng: 151.2093, lat: -33.8688 }

export async function createMap(options: CreateMapOptions): Promise<MapInstance> {
  if (!options?.provider || typeof options.provider.load !== 'function') {
    throw new MapError('CONFIG_INVALID', 'createMap() requires a valid provider')
  }
  const containerEl = resolveContainer(options.container)
  const provider = options.provider
  const externalCrs = options.coordinateType ?? provider.defaultCrs
  const codec = new CoordCodec(externalCrs, provider.nativeCrs, provider.vendor)

  await provider.load(options.signal)

  const initialExternalCenter =
    options.center !== undefined
      ? options.center
      : provider.vendor === 'google'
        ? DEFAULT_GLOBAL_CENTER
        : DEFAULT_CHINA_CENTER
  const zoomEnable = options.zoomEnable ?? true

  const driver = provider.createMapDriver(containerEl, {
    center: codec.toNative(initialExternalCenter),
    zoom: options.zoom ?? 15,
    pitch: options.pitch,
    rotation: options.rotation,
    mapStyle: options.mapStyle,
    dragEnable: options.dragEnable ?? true,
    zoomEnable,
    scrollWheelZoom: options.scrollWheelZoom ?? zoomEnable,
    doubleClickZoom: options.doubleClickZoom ?? zoomEnable,
    keyboardEnable: options.keyboardEnable ?? false,
  })

  const serviceDriver = provider.createServiceDriver?.(driver)
  return createMapInstance(containerEl, provider, driver, serviceDriver, codec, options)
}

export async function createMapServices(options: CreateMapServicesOptions): Promise<MapServices> {
  if (!options?.provider || typeof options.provider.load !== 'function') {
    throw new MapError('CONFIG_INVALID', 'createMapServices() requires a valid provider')
  }
  const provider = options.provider
  const externalCrs = options.coordinateType ?? provider.defaultCrs
  const codec = new CoordCodec(externalCrs, provider.nativeCrs, provider.vendor)

  await provider.load(options.signal)

  const serviceDriver = provider.createServiceDriver?.()
  let destroyed = false

  const services = buildMapServices({
    vendor: provider.vendor,
    codec,
    capabilities: provider.capabilities,
    serviceDriver,
    geocoderConfig: createGeocoderConfigForInstance(options.geocoder, options.adcodeResolver),
    searchHandler: options.search,
    isDestroyed: () => destroyed,
  })

  return {
    ...services,
    destroy() {
      if (destroyed) return
      destroyed = true
      serviceDriver?.destroy?.()
    },
  }
}

export type { MapPlugin }
