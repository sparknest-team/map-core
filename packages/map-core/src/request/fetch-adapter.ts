/**
 * 零依赖默认 RequestAdapter 实现（fetch + 手写 JSONP）。
 * 需要对接业务网关（鉴权头、统一前缀等）时，请用 createRequestAdapter 包装自己的实现。
 */
import type { JsonpOptions, RequestAdapter, RequestOptions } from './adapter'

function buildUrl(url: string, params?: Record<string, unknown>): string {
  if (!params) return url
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) search.append(key, String(value))
  }
  const qs = search.toString()
  if (!qs) return url
  return url + (url.includes('?') ? '&' : '?') + qs
}

function fetchWithTimeout(url: string, init: RequestInit, timeoutMs?: number): Promise<Response> {
  if (!timeoutMs) return fetch(url, init)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return fetch(url, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
}

async function request<T>(method: 'GET' | 'POST', url: string, options: RequestOptions): Promise<T> {
  const res = await fetchWithTimeout(buildUrl(url, options.params), {
    method,
    headers: options.headers,
    signal: options.signal,
  })
  if (!res.ok) {
    throw new Error(`[map-core] ${method} ${url} failed with status ${res.status}`)
  }
  return (await res.json()) as T
}

let jsonpSeq = 0

function jsonpRequest<T>(url: string, options: JsonpOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    const callbackName = `__nexivo_jsonp_${++jsonpSeq}`
    const callbackParam = options.callbackParam ?? 'callback'
    const script = document.createElement('script')
    const w = window as unknown as Record<string, unknown>
    let timer: ReturnType<typeof setTimeout> | undefined
    const cleanup = () => {
      if (timer) clearTimeout(timer)
      delete w[callbackName]
      script.remove()
    }
    timer = setTimeout(() => {
      cleanup()
      reject(new Error(`[map-core] jsonp ${url} timed out`))
    }, options.timeoutMs ?? 10_000)
    w[callbackName] = (data: T) => {
      cleanup()
      resolve(data)
    }
    script.onerror = () => {
      cleanup()
      reject(new Error(`[map-core] jsonp ${url} failed to load`))
    }
    script.src = buildUrl(url, { [callbackParam]: callbackName, ...options.params })
    document.head.appendChild(script)
  })
}

export const fetchRequestAdapter: RequestAdapter = {
  get<T>(url: string, options: RequestOptions = {}) {
    return request<T>('GET', url, options)
  },
  post<T>(url: string, options: RequestOptions = {}) {
    return request<T>('POST', url, options)
  },
  jsonp<T>(url: string, options: JsonpOptions = {}) {
    return jsonpRequest<T>(url, options)
  },
}
