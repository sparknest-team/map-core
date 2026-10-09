/**
 * 厂商 SDK 加载器：
 * - 同厂商并发加载去重（inflight 共享同一 Promise，script 标签只注入一次）；
 * - 有界就绪探测（默认 200ms 轮询、10s 超时，超时抛 MapLoadTimeoutError，不弹 alert）；
 * - amap：按需触发 plugin 加载并等待就绪；securityJsCode 在注入 script 前写入 window._AMapSecurityConfig；
 * - qqmap：就绪后在命名空间上注册自定义 OverlayInfoWindow 覆盖物。
 */
import { MapConfigError, MapLoadError, MapLoadTimeoutError } from '../errors'
import {
  hasVendorNamespace,
  getVendorNamespace,
  setVendorNamespace,
  type VendorNamespace,
} from '../map/vendor-ns'
import { OverlayInfoWindow } from '../map/qqmap/custom/OverlayInfoWindow'
import type { VendorId } from '../types'
import { DEFAULT_AMAP_PLUGINS, VENDOR_META } from './vendors'

export interface LoadVendorSdkOptions {
  /** 完整覆盖 SDK 地址（默认按厂商模板拼接） */
  url?: string
  /** 就绪探测超时（ms），默认 10000 */
  timeoutMs?: number
  /** 就绪探测间隔（ms），默认 200 */
  pollIntervalMs?: number
  /** 高德安全密钥（2021-12 之后申请的 key 必须配置） */
  securityJsCode?: string
  /** 高德插件列表（如 ['Geocoder', 'PlaceSearch']） */
  plugins?: string[]
}

const inflight = new Map<VendorId, Promise<VendorNamespace>>()

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function loadVendorSdk(
  vendor: VendorId,
  key: string,
  options: LoadVendorSdkOptions = {},
): Promise<VendorNamespace> {
  if (hasVendorNamespace(vendor)) {
    return Promise.resolve(getVendorNamespace(vendor))
  }
  const pending = inflight.get(vendor)
  if (pending) return pending

  const task = doLoadVendorSdk(vendor, key, options)
  inflight.set(vendor, task)
  // 失败后允许重试：无论成败都清理 inflight（成功路径命名空间已入注册表）
  task
    .catch(() => {})
    .then(() => {
      inflight.delete(vendor)
    })
  return task
}

async function doLoadVendorSdk(
  vendor: VendorId,
  key: string,
  options: LoadVendorSdkOptions,
): Promise<VendorNamespace> {
  if (!key || typeof key !== 'string') {
    throw new MapConfigError(`vendor "${vendor}" requires a non-empty access key`)
  }
  if (typeof document === 'undefined') {
    throw new MapLoadError(vendor, '', 'SDK loading requires a browser environment (document is unavailable)')
  }

  if (vendor === 'amap' && options.securityJsCode) {
    const w = window as unknown as Record<string, any>
    w._AMapSecurityConfig = { ...w._AMapSecurityConfig, securityJsCode: options.securityJsCode }
  }

  const meta = VENDOR_META[vendor]
  const url = options.url ?? meta.buildSdkUrl(key, { plugins: options.plugins })
  const scriptId = `nexivo-map-sdk-${vendor}`
  let scriptError = false

  // 厂商全局已就绪（宿主自行预加载）或 script 已存在时，不再重复注入
  if (!meta.isReady() && !document.getElementById(scriptId)) {
    const script = document.createElement('script')
    script.type = 'text/javascript'
    script.src = url
    script.id = scriptId
    script.addEventListener('error', () => {
      scriptError = true
      // 移除失败标签，保证下次重试能重新注入（否则残留标签会让重试死等超时）
      script.remove()
    })
    document.body.appendChild(script)
  }

  const timeoutMs = options.timeoutMs ?? 10_000
  const pollIntervalMs = options.pollIntervalMs ?? 200
  const deadline = Date.now() + timeoutMs
  await new Promise<void>((resolve, reject) => {
    const poll = () => {
      // 就绪判断优先：宿主可能自行预加载过 SDK，此时自身 script 失败不应视为致命
      if (meta.isReady()) {
        resolve()
        return
      }
      if (scriptError) {
        reject(new MapLoadError(vendor, url, 'script failed to load'))
        return
      }
      if (Date.now() > deadline) {
        reject(new MapLoadTimeoutError(vendor, url, timeoutMs))
        return
      }
      setTimeout(poll, pollIntervalMs)
    }
    poll()
  })

  if (vendor === 'amap') {
    await waitForAmapPlugins(options.plugins ?? DEFAULT_AMAP_PLUGINS, timeoutMs)
  }
  if (vendor === 'qqmap') {
    registerOverlayInfoWindow()
  }

  const ns = meta.getNamespace()
  setVendorNamespace(vendor, ns)
  return ns
}

async function waitForAmapPlugins(plugins: string[], timeoutMs: number): Promise<void> {
  const amap = () => (globalThis as unknown as Record<string, any>).AMap
  const requested = plugins.map((name) => (name.startsWith('AMap.') ? name : `AMap.${name}`))
  const triggered = new Set<string>()
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const missing = requested.filter((name) => !amap()?.[name.slice('AMap.'.length)])
    if (!missing.length) return
    for (const name of missing) {
      if (!triggered.has(name)) {
        triggered.add(name)
        amap()?.plugin?.(name)
      }
    }
    await sleep(200)
  }
  // 插件未就绪不阻塞 SDK 返回：对应能力被调用时由厂商 SDK 自身报错
}

/** 在 qq.maps 上注册自定义浮层（原内部实现的自定义 InfoWindow 覆盖物）。 */
function registerOverlayInfoWindow(): void {
  const qqMaps = (globalThis as unknown as Record<string, any>).qq?.maps
  if (!qqMaps || qqMaps.OverlayInfoWindow) return
  const Overlay = qqMaps.Overlay
  if (!Overlay) return
  const ctor = function (this: any, adapter: any) {
    this.adapter = adapter
  } as any
  ctor.prototype = new Overlay()
  ctor.constructor = ctor
  Object.assign(ctor.prototype, OverlayInfoWindow)
  qqMaps.OverlayInfoWindow = ctor
}
