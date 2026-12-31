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
  getVendorBaseSignature,
  getVendorNamespace,
  getVendorSignature,
  hasVendorNamespace,
  setVendorNamespace,
  type VendorNamespace,
} from '../map/vendor-ns'
import { OverlayInfoWindow } from '../map/qqmap/custom/OverlayInfoWindow'
import type { VendorId } from '../types'
import { getVendorSdkCallbackName, resolveVendorPlugins, VENDOR_META } from './vendors'
import { setSdkStatus } from './sdk-state'

export interface LoadVendorSdkOptions {
  /** 完整覆盖 SDK 地址（默认按厂商模板拼接） */
  url?: string
  /** 单次尝试的就绪探测超时（ms），默认 15000（适配 WebGL 2.5MB+ 大包冷启动） */
  timeoutMs?: number
  /** 就绪探测间隔（ms），默认 200 */
  pollIntervalMs?: number
  /** script 失败后的最大重试次数（指数退避 500ms×2^n），默认 3 */
  retries?: number
  /** CSP nonce；缺省回退页面已有 script[nonce] */
  nonce?: string
  /** 高德安全密钥（2021-12 之后申请的 key 必须配置） */
  securityJsCode?: string
  /**
   * 附加扩展插件 / `libraries` 列表（与各厂商默认内置基础插件自动去重并集合并，不会覆盖内置逆地理/搜索）：
   * - `amap`：映射为 `&plugin=AMap.Xxx`（且已加载后支持运行时 `AMap.plugin` 增量补载）；
   * - `qqmap` / `qqmapgl` / `google`：映射为 `&libraries=...`（如 `'visualization'`、`'drawing'`、`'marker'`）；
   * - `bmapgl`：主包已全内置，忽略此项。
   */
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

function buildBaseSignature(vendor: VendorId, key: string, options: LoadVendorSdkOptions): string {
  return JSON.stringify([
    vendor,
    key,
    options.url ?? '',
    options.securityJsCode ?? '',
    options.language ?? '',
    options.region ?? '',
  ])
}

function buildSignature(vendor: VendorId, key: string, options: LoadVendorSdkOptions): string {
  return JSON.stringify([
    buildBaseSignature(vendor, key, options),
    resolveVendorPlugins(vendor, options.plugins),
  ])
}

const DEFAULT_LOAD_TIMEOUT_MS = 15_000

export function loadVendorSdk(
  vendor: VendorId,
  apiKey: string,
  options: LoadVendorSdkOptions = {},
): Promise<VendorNamespace> {
  const signature = buildSignature(vendor, apiKey, options)
  const baseSig = buildBaseSignature(vendor, apiKey, options)
  if (hasVendorNamespace(vendor)) {
    const prevSig = getVendorSignature(vendor)
    if (prevSig && prevSig !== signature) {
      // 高德原生支持 AMap.plugin 运行时增量补载：同 key / 安全配置下仅新增 plugins 时自动补载且不报漂移告警
      if (vendor === 'amap' && getVendorBaseSignature('amap') === baseSig && options.plugins?.length) {
        const ns = getVendorNamespaceSafe('amap')
        return waitForAmapPlugins(
          resolveVendorPlugins('amap', options.plugins),
          options.timeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS,
        ).then(() => {
          setVendorNamespace('amap', ns, signature, baseSig)
          return ns
        })
      }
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
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOAD_TIMEOUT_MS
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

  const meta = VENDOR_META[vendor]
  const url =
    options.url ??
    meta.buildSdkUrl(key, {
      plugins: options.plugins,
      language: options.language,
      region: options.region,
    })

  // 预注册异步加载全局回调：既避免动态注入时报未定义，又精确感知子库（places/service/geometry）全部就绪时机。
  // 仅保留宿主外部注册的原始回调，避免多次重试时内部 wrapper 递归嵌套。
  const cbName = getVendorSdkCallbackName(vendor)
  let callbackFired = false
  let notifyReadySignal: (() => void) | undefined
  if (cbName) {
    const existing = g()[cbName]
    const hostCb =
      typeof existing === 'function' && !(existing as any).__sparknestOwned
        ? existing
        : (existing as any)?.__sparknestHostCb
    const wrapper = (...args: unknown[]) => {
      callbackFired = true
      try {
        hostCb?.(...args)
      } finally {
        notifyReadySignal?.()
      }
    }
    ;(wrapper as any).__sparknestOwned = true
    ;(wrapper as any).__sparknestHostCb = hostCb
    g()[cbName] = wrapper
  }

  const scriptId = `sparknest-map-sdk-${vendor}`
  let scriptError = false
  let scriptLoaded = false
  let injectedScript: HTMLScriptElement | undefined

  // 厂商全局尚未就绪时注入 SDK script；若前次遗留了孤儿标签但全局仍未就绪，先清理再重新注入以防重试死锁
  if (!meta.isReady()) {
    const stale = document.getElementById(scriptId)
    stale?.remove?.()

    const script = document.createElement('script')
    script.type = 'text/javascript'
    if ('async' in script) {
      script.async = true
    }
    try {
      script.src = getTrustedTypesPolicy().createScriptURL(url) as string
    } catch {
      script.src = url
    }
    script.id = scriptId
    const nonce = resolveNonce(options.nonce)
    if (nonce) script.nonce = nonce
    script.addEventListener('load', () => {
      scriptLoaded = true
      notifyReadySignal?.()
    })
    script.addEventListener('error', () => {
      scriptError = true
      script.remove?.()
      notifyReadySignal?.()
    })
    injectedScript = script
    document.body.appendChild(script)
  }

  const expectsCallback = Boolean(injectedScript && cbName && url.includes(cbName))
  const isAttemptComplete = () => {
    if (!meta.isReady()) return false
    if (!injectedScript) return true
    if (expectsCallback) return callbackFired
    // 无 callback 参数的厂商（如高德 amap）等待 <script> load 事件完成后再进入插件校验；若宿主已并发预加载完成且自身标签报错也允许复用
    return scriptLoaded || scriptError
  }

  const pollIntervalMs = options.pollIntervalMs ?? 200
  const deadline = Date.now() + timeoutMs
  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const finish = (fn: () => void) => {
        if (settled) return
        settled = true
        notifyReadySignal = undefined
        if (timer !== undefined) clearTimeout(timer)
        fn()
      }
      const check = () => {
        if (settled) return
        // 就绪判断优先：宿主可能自行预加载过 SDK，此时自身 script 失败不应视为致命
        if (isAttemptComplete()) {
          finish(resolve)
          return
        }
        if (scriptError) {
          finish(() => reject(new MapLoadError(vendor, url, 'script failed to load')))
          return
        }
        if (Date.now() > deadline) {
          finish(() => reject(new MapLoadTimeoutError(vendor, url, timeoutMs)))
          return
        }
        timer = setTimeout(check, pollIntervalMs)
      }
      notifyReadySignal = check
      check()
    })
  } catch (err) {
    // 超时或失败一律移除当前注入标签：既终止浏览器标签页残留转圈，又确保后续重试能真正重新发起请求
    injectedScript?.remove?.()
    throw err
  }

  if (vendor === 'amap') {
    await waitForAmapPlugins(resolveVendorPlugins('amap', options.plugins), timeoutMs)
  }
  if (vendor === 'qqmap') {
    registerOverlayInfoWindow()
  }

  const ns = meta.getNamespace()
  setVendorNamespace(vendor, ns, signature, buildBaseSignature(vendor, key, options))
  return ns
}

async function waitForAmapPlugins(plugins: string[], timeoutMs: number): Promise<void> {
  const amap = () => g().AMap
  const requested = plugins.map((name) => (name.startsWith('AMap.') ? name : `AMap.${name}`))
  const getMissing = () => requested.filter((name) => !amap()?.[name.slice('AMap.'.length)])
  const initialMissing = getMissing()
  if (!initialMissing.length) return

  let callbackDone = false
  try {
    amap()?.plugin?.(initialMissing, () => {
      callbackDone = true
    })
  } catch {
    // 兼容单参签名或测试替身
    for (const name of initialMissing) {
      amap()?.plugin?.(name)
    }
  }

  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (callbackDone || !getMissing().length) return
    await sleep(50)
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
