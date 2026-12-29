/**
 * 请求适配器：包内所有 HTTP/JSONP 请求的唯一出口。
 *
 * 设计约束：
 * - 包自身零运行时依赖，不绑定任何具体请求库；
 * - 使用方负责注入鉴权头、token 刷新、网关前缀等业务逻辑；
 * - 未注入时仅厂商直连/geocoder 代理不可用，纯 SDK 能力（地图渲染、搜索建议）不受影响。
 */

export interface RequestOptions {
  /** 追加到 URL 的 query 参数 */
  params?: Record<string, unknown>
  /** POST 请求体（对象自动 JSON 序列化，也可直接传 BodyInit） */
  body?: unknown
  headers?: Record<string, string>
  timeoutMs?: number
  signal?: AbortSignal
}

export interface JsonpOptions extends RequestOptions {
  /** 回调参数名，默认 'callback' */
  callbackParam?: string
}

export interface RequestAdapter {
  get<T = unknown>(url: string, options?: RequestOptions): Promise<T>
  post<T = unknown>(url: string, options?: RequestOptions): Promise<T>
  /** 部分厂商直连接口（如腾讯逆地理）要求 JSONP；未实现时调用会抛错 */
  jsonp?<T = unknown>(url: string, options?: JsonpOptions): Promise<T>
}

export function createRequestAdapter(impl: {
  get?: RequestAdapter['get']
  post?: RequestAdapter['post']
  jsonp?: RequestAdapter['jsonp']
}): RequestAdapter {
  const missing = (method: string) => () =>
    Promise.reject(new Error(`[map-core] RequestAdapter.${method} is not implemented`))
  return {
    get: impl.get ?? missing('get'),
    post: impl.post ?? missing('post'),
    jsonp: impl.jsonp,
  }
}
