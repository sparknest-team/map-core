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

function isBodyInitLike(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body)
  )
}

function fetchWithTimeout(url: string, init: RequestInit, timeoutMs?: number): Promise<Response> {
  if (!timeoutMs) return fetch(url, init)
  const controller = new AbortController()
  const upstream = init.signal
  const onUpstreamAbort = () => controller.abort(upstream?.reason)
  if (upstream) {
    if (upstream.aborted) {
      controller.abort(upstream.reason)
    } else {
      upstream.addEventListener('abort', onUpstreamAbort, { once: true })
    }
  }
  const timer = setTimeout(() => controller.abort(new Error(`[map-core] request ${url} timed out after ${timeoutMs}ms`)), timeoutMs)
  return fetch(url, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer)
    upstream?.removeEventListener('abort', onUpstreamAbort)
  })
}

async function request<T>(method: 'GET' | 'POST', url: string, options: RequestOptions): Promise<T> {
  const headers: Record<string, string> = { ...options.headers }
  let body: BodyInit | undefined
  if (method === 'POST' && options.body !== undefined) {
    if (isBodyInitLike(options.body)) {
      body = options.body
    } else {
      body = JSON.stringify(options.body)
      const hasContentType = Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')
      if (!hasContentType) {
        headers['Content-Type'] = 'application/json'
      }
    }
  }
  const res = await fetchWithTimeout(
    buildUrl(url, options.params),
    {
      method,
      headers,
      body,
      signal: options.signal,
    },
    options.timeoutMs,
  )
  if (!res.ok) {
    throw new Error(`[map-core] ${method} ${url} failed with status ${res.status}`)
  }
  return (await res.json()) as T
}

let jsonpSeq = 0

function jsonpRequest<T>(url: string, options: JsonpOptions): Promise<T> {
  return new Promise((resolve, reject) => {
    const callbackName = `__sparknest_jsonp_${++jsonpSeq}`
    const callbackParam = options.callbackParam ?? 'callback'
    const script = document.createElement('script')
    const w = window as unknown as Record<string, unknown>
    let timer: ReturnType<typeof setTimeout> | undefined
    const onAbort = () => {
      cleanup()
      reject(options.signal?.reason ?? new Error(`[map-core] jsonp ${url} aborted`))
    }
    const cleanup = () => {
      if (timer) clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      delete w[callbackName]
      script.remove()
    }
    if (options.signal) {
      if (options.signal.aborted) {
        reject(options.signal.reason ?? new Error(`[map-core] jsonp ${url} aborted`))
        return
      }
      options.signal.addEventListener('abort', onAbort, { once: true })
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

export const fetchRequestAdapter: Required<RequestAdapter> = {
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
