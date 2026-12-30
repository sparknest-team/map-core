/**
 * 厂商 SDK 加载器（P1 状态机版）：
 * - 状态机单飞：并发调用共享同一加载；loaded 后零开销返回；订阅广播（onSdkStatusChange）
 * - 指数退避重试：script 失败按 500ms × 2^n 退避，默认最多重试 3 次；
 *   失败后的下一次调用自动重置自愈（js-api-loader v1 模式）
 * - 按厂商独立的参数漂移守卫：同一厂商二次以不同配置加载时 warn 并以首次为准，多厂商并存互不干扰
 * - Trusted Types：策略名 @sparknest/map-core，不支持/CSP 拦截时降级直赋
 * - nonce 三级回退：显式传入 → 页面已有 script[nonce] → 空串
 * - 失败即移除 script 标签，保证重试可重新注入
 * - 宿主预加载兼容：厂商全局已就绪时复用，自身 script 失败不视为致命
 */
import { MapConfigError, MapLoadError, MapLoadTimeoutError } from '../errors'
import {
  getVendorNamespace,
  getVendorSignature,
  hasVendorNamespace,
  setVendorNamespace,
  type VendorNamespace,
} from '../map/vendor-ns'
import { OverlayInfoWindow } from '../map/qqmap/custom/OverlayInfoWindow'
import type { VendorId } from '../types'
import { DEFAULT_AMAP_PLUGINS, getVendorSdkCallbackName, VENDOR_META } from './vendors'
import { setSdkStatus } from './sdk-state'

export interface LoadVendorSdkOptions {
  /** 完整覆盖 SDK 地址（默认按厂商模板拼接） */
  url?: string
  /** 单次尝试的就绪探测超时（ms），默认 10000 */
  timeoutMs?: number
  /** 就绪探测间隔（ms），默认 200 */
  pollIntervalMs?: number
  /** script 失败后的最大重试次数（指数退避 500ms×2^n），默认 3 */
  retries?: number
  /** CSP nonce；缺省回退页面已有 script[nonce] */
  nonce?: string
  /** 高德安全密钥（2021-12 之后申请的 key 必须配置） */
  securityJsCode?: string
  /** 高德插件列表（如 ['Geocoder', 'PlaceSearch']） */
  plugins?: string[]
  /** Google Maps SDK 语言（如 'zh-CN' / 'en-US'；不传则跟随浏览器语言） */
  language?: string
  /** Google Maps SDK 区域偏置（如 'CN' / 'US'） */
  region?: string
}

interface LoadRequest {
  vendor: VendorId
  key: string
  /** 参与漂移检测的参数签名 */
  signature: string
  options: LoadVendorSdkOptions
}

const inflight = new Map<VendorId, Promise<VendorNamespace>>()

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const g = () => globalThis as unknown as Record<string, any>

// ---- Trusted Types：带包名前缀的策略，三段降级 ----
const TT_POLICY_NAME = '@sparknest/map-core'
let ttPolicy: { createScriptURL: (url: string) => string } | undefined
function getTrustedTypesPolicy(): { createScriptURL: (url: string) => string } {
  if (ttPolicy) return ttPolicy
  const tt = g().trustedTypes
  if (!tt?.createPolicy) {
    ttPolicy = { createScriptURL: (url: string) => url }
    return ttPolicy
  }
  try {
    return (ttPolicy = tt.createPolicy(TT_POLICY_NAME, {
      createScriptURL: (url: string) => url,
    }))
  } catch {
    // 已注册同名策略或被 CSP 拦截：降级直赋
    return (ttPolicy = { createScriptURL: (url: string) => url })
  }
}

function resolveNonce(explicit?: string): string {
  if (explicit) return explicit
  if (typeof document === 'undefined') return ''
  return (document.querySelector('script[nonce]') as HTMLScriptElement | null)?.nonce ?? ''
}

function buildSignature(vendor: VendorId, key: string, options: LoadVendorSdkOptions): string {
  return JSON.stringify([
    vendor,
    key,
    options.url ?? '',
    options.securityJsCode ?? '',
    options.plugins ?? [],
    options.language ?? '',
    options.region ?? '',
  ])
}

export function loadVendorSdk(
  vendor: VendorId,
  apiKey: string,
  options: LoadVendorSdkOptions = {},
): Promise<VendorNamespace> {
  const signature = buildSignature(vendor, apiKey, options)
  if (hasVendorNamespace(vendor)) {
    const prevSig = getVendorSignature(vendor)
    if (prevSig && prevSig !== signature) {
      console.warn(
        `[map-core] "${vendor}" SDK was already loaded with different options; the new options are ignored. Reload the page to apply them.`,
      )
    }
    return Promise.resolve(getVendorNamespaceSafe(vendor))
  }
  const pending = inflight.get(vendor)
  if (pending) return pending

  const request: LoadRequest = {
    vendor,
    key: apiKey,
    signature,
    options,
  }
  const task = runLoad(request).finally(() => {
    inflight.delete(vendor)
  })
  inflight.set(vendor, task)
  return task
}

function getVendorNamespaceSafe(vendor: VendorId): VendorNamespace {
  return getVendorNamespace(vendor)
}

async function runLoad(request: LoadRequest): Promise<VendorNamespace> {
  const { vendor, key, signature, options } = request
  if (!key || typeof key !== 'string') {
    const err = new MapConfigError(`vendor "${vendor}" requires a non-empty access key`)
    setSdkStatus({ status: 'failed', vendor, error: err })
    throw err
  }
  const prevSig = getVendorSignature(vendor)
  if (prevSig && prevSig !== signature) {
    console.warn(
      `[map-core] "${vendor}" SDK was already loaded with different options; the new options are ignored. Reload the page to apply them.`,
    )
  }
  const retries = options.retries ?? 3
  const timeoutMs = options.timeoutMs ?? 10_000
  let lastError: Error | undefined
  setSdkStatus({ status: 'loading', vendor })
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const ns = await attemptLoad(vendor, key, options, timeoutMs, signature)
      setSdkStatus({ status: 'loaded', vendor })
      return ns
    } catch (error) {
      lastError = error as Error
      // 配置错误不可重试；网络/脚本类错误退避后重试
      if (error instanceof MapConfigError) {
        setSdkStatus({ status: 'failed', vendor, error })
        throw error
      }
      if (attempt < retries) {
        setSdkStatus({ status: 'loading', vendor })
        await sleep(Math.min(500 * 2 ** attempt, 4000))
        continue
      }
      setSdkStatus({ status: 'failed', vendor, error: lastError })
      throw lastError
    }
  }
  // 循环正常结束前必然 return 或 throw；此行仅为类型完备
  throw lastError ?? new MapLoadError(vendor, '', 'unknown load failure')
}

async function attemptLoad(
  vendor: VendorId,
  key: string,
  options: LoadVendorSdkOptions,
  timeoutMs: number,
  signature: string,
): Promise<VendorNamespace> {
  if (typeof document === 'undefined') {
    throw new MapLoadError(vendor, '', 'SDK loading requires a browser environment (document is unavailable)')
  }
  if (options.securityJsCode && vendor === 'amap') {
    const w = window as unknown as Record<string, any>
    w._AMapSecurityConfig = { ...w._AMapSecurityConfig, securityJsCode: options.securityJsCode }
  }

  // 预注册异步加载全局回调，避免 qqmap/google/bmapgl 动态注入时因全局回调未定义报错
  const cbName = getVendorSdkCallbackName(vendor)
  if (cbName && typeof g()[cbName] !== 'function') {
    g()[cbName] = () => {}
  }

  const meta = VENDOR_META[vendor]
  const url =
    options.url ??
    meta.buildSdkUrl(key, {
      plugins: options.plugins,
      language: options.language,
      region: options.region,
    })
  const scriptId = `sparknest-map-sdk-${vendor}`
  let scriptError = false

  // 厂商全局已就绪（宿主自行预加载）或 script 已存在时，不再重复注入
  if (!meta.isReady() && !document.getElementById(scriptId)) {
    const script = document.createElement('script')
    script.type = 'text/javascript'
    try {
      script.src = getTrustedTypesPolicy().createScriptURL(url) as string
    } catch {
      script.src = url
    }
    script.id = scriptId
    const nonce = resolveNonce(options.nonce)
    if (nonce) script.nonce = nonce
    script.addEventListener('error', () => {
      scriptError = true
      // 移除失败标签，保证重试能重新注入
      script.remove()
    })
    document.body.appendChild(script)
  }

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
  setVendorNamespace(vendor, ns, signature)
  return ns
}

async function waitForAmapPlugins(plugins: string[], timeoutMs: number): Promise<void> {
  const amap = () => g().AMap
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
  const qqMaps = g().qq?.maps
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
