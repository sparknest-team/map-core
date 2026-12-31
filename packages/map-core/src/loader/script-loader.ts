/**
 * 厂商无关的通用 SDK 脚本加载器：
 * - 状态机单飞：并发调用共享同一 Promise
 * - 指数退避重试：500ms × 2^attempt（上限 4000ms），默认重试 3 次
 * - 失败/超时立即移除 <script> 标签以防止重试死锁
 * - Trusted Types 策略 `@sparknest/map-core`（被 CSP 拦截时自动降级）
 * - CSP nonce 三级回退：显式传入 → 页面已有 script[nonce] → ''
 * - 全局回调防递归包装
 * - 参数漂移检测 + `onAlreadyLoaded` 钩子（用于 AMap `AMap.plugin` 增量补载）
 * - AbortSignal 支持
 */
import { createAbortError, MapError } from '../core/errors'
import type { MapLoaderOptions, VendorId } from '../core/types'
import {
  getLoadedBaseSignature,
  getLoadedSignature,
  setLoadedSignature,
  setSdkStatus,
} from './sdk-state'

export interface VendorScriptDescriptor {
  readonly vendor: VendorId
  readonly apiKey: string
  readonly url: string
  readonly signature: string
  readonly baseSignature: string
  readonly callbackName?: string
  readonly loader?: MapLoaderOptions
  readonly signal?: AbortSignal
  readonly isReady: () => boolean
  readonly beforeInject?: () => void
  readonly afterReady?: () => Promise<void> | void
  readonly onAlreadyLoaded?: (prevBaseSig: string | undefined, prevSig: string | undefined) => Promise<boolean> | boolean
}

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_POLL_INTERVAL_MS = 200
const DEFAULT_RETRIES = 3

const inflight = new Map<VendorId, Promise<void>>()

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

const g = () => globalThis as unknown as Record<string, any>

// ---- Trusted Types ----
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
    const policy = tt.createPolicy(TT_POLICY_NAME, {
      createScriptURL: (url: string) => url,
    })
    ttPolicy = policy
    return policy
  } catch {
    const fallback = { createScriptURL: (url: string) => url }
    ttPolicy = fallback
    return fallback
  }
}

function resolveNonce(explicit?: string): string {
  if (explicit) return explicit
  if (typeof document === 'undefined') return ''
  return (document.querySelector('script[nonce]') as HTMLScriptElement | null)?.nonce ?? ''
}

function withCallerAbort<T>(promise: Promise<T>, vendor: VendorId, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise
  if (signal.aborted) {
    return Promise.reject(createAbortError(`SDK loading aborted for "${vendor}"`, vendor))
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(createAbortError(`SDK loading aborted for "${vendor}"`, vendor))
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort)
        resolve(val)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      },
    )
  })
}

export async function loadVendorScript(descriptor: VendorScriptDescriptor): Promise<void> {
  const { vendor, apiKey, signature, baseSignature, signal } = descriptor
  if (!apiKey || typeof apiKey !== 'string') {
    const err = new MapError('CONFIG_INVALID', `vendor "${vendor}" requires a non-empty apiKey`, {
      vendor,
      retriable: false,
    })
    setSdkStatus({ status: 'failed', vendor, error: err })
    throw err
  }
  if (signal?.aborted) {
    throw createAbortError(`SDK loading aborted for "${vendor}"`, vendor)
  }

  const prevSig = getLoadedSignature(vendor)
  const prevBaseSig = getLoadedBaseSignature(vendor)
  if (descriptor.isReady() && prevSig) {
    if (prevSig !== signature) {
      const handled = descriptor.onAlreadyLoaded
        ? await withCallerAbort(
            Promise.resolve(descriptor.onAlreadyLoaded(prevBaseSig, prevSig)),
            vendor,
            signal,
          )
        : false
      if (handled) {
        setLoadedSignature(vendor, signature, baseSignature)
      } else {
        console.warn(
          `[map-core] "${vendor}" SDK was already loaded with different options; the new options are ignored. Reload the page to apply them.`,
        )
      }
    }
    setSdkStatus({ status: 'loaded', vendor })
    return
  }

  const existing = inflight.get(vendor)
  if (existing) {
    return withCallerAbort(existing, vendor, signal)
  }

  const task = runLoadWithRetry(descriptor).finally(() => {
    inflight.delete(vendor)
  })
  inflight.set(vendor, task)
  return withCallerAbort(task, vendor, signal)
}

async function runLoadWithRetry(descriptor: VendorScriptDescriptor): Promise<void> {
  const { vendor, loader } = descriptor
  const retries = loader?.retries ?? DEFAULT_RETRIES
  const timeoutMs = loader?.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let lastError: MapError | undefined

  setSdkStatus({ status: 'loading', vendor })
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      await attemptLoad(descriptor, timeoutMs)
      setLoadedSignature(vendor, descriptor.signature, descriptor.baseSignature)
      setSdkStatus({ status: 'loaded', vendor })
      return
    } catch (err) {
      const mapErr =
        err instanceof MapError
          ? err
          : new MapError(
              'SDK_LOAD_FAILED',
              `failed to load map SDK for "${vendor}": ${err instanceof Error ? err.message : String(err)}`,
              { vendor, retriable: true, cause: err },
            )
      lastError = mapErr
      if (mapErr.code === 'CONFIG_INVALID' || mapErr.code === 'ABORTED') {
        setSdkStatus({ status: 'failed', vendor, error: mapErr })
        throw mapErr
      }
      if (attempt < retries) {
        setSdkStatus({ status: 'loading', vendor })
        await sleep(Math.min(500 * 2 ** attempt, 4000))
        continue
      }
      setSdkStatus({ status: 'failed', vendor, error: mapErr })
      throw mapErr
    }
  }
  throw lastError ?? new MapError('SDK_LOAD_FAILED', `unknown load failure for "${vendor}"`, { vendor })
}

async function attemptLoad(descriptor: VendorScriptDescriptor, timeoutMs: number): Promise<void> {
  const { vendor, url, callbackName, loader, isReady, beforeInject, afterReady } = descriptor
  if (typeof document === 'undefined') {
    throw new MapError(
      'SDK_LOAD_FAILED',
      `SDK loading for "${vendor}" requires a browser environment (document is unavailable)`,
      { vendor, retriable: false },
    )
  }

  beforeInject?.()

  let callbackFired = false
  let notifyReadySignal: (() => void) | undefined
  if (callbackName) {
    const existing = g()[callbackName]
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
    g()[callbackName] = wrapper
  }

  const scriptId = `sparknest-map-sdk-${vendor}`
  let scriptError = false
  let scriptLoaded = false
  let injectedScript: HTMLScriptElement | undefined

  if (!isReady()) {
    const stale = document.getElementById(scriptId)
    stale?.remove?.()

    const script = document.createElement('script')
    script.type = 'text/javascript'
    if ('async' in script) {
      script.async = true
    }
    try {
      script.src = getTrustedTypesPolicy().createScriptURL(url)
    } catch {
      script.src = url
    }
    script.id = scriptId
    const nonce = resolveNonce(loader?.nonce)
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

  const expectsCallback = Boolean(injectedScript && callbackName && url.includes(callbackName))
  const isAttemptComplete = () => {
    if (!isReady()) return false
    if (!injectedScript) return true
    if (expectsCallback) return callbackFired
    return scriptLoaded || scriptError
  }

  const pollIntervalMs = loader?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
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
        if (isAttemptComplete()) {
          finish(resolve)
          return
        }
        if (scriptError) {
          finish(() =>
            reject(
              new MapError('SDK_LOAD_FAILED', `failed to load map SDK for "${vendor}" from ${url}`, {
                vendor,
                retriable: true,
              }),
            ),
          )
          return
        }
        if (Date.now() > deadline) {
          finish(() =>
            reject(
              new MapError(
                'SDK_LOAD_TIMEOUT',
                `map SDK for "${vendor}" not ready within ${timeoutMs}ms`,
                { vendor, retriable: true },
              ),
            ),
          )
          return
        }
        timer = setTimeout(check, pollIntervalMs)
      }
      notifyReadySignal = check
      check()
    })
  } catch (err) {
    injectedScript?.remove?.()
    throw err
  }

  await afterReady?.()
}

export function resetLoaderInflight(): void {
  inflight.clear()
}
