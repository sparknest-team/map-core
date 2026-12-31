/**
 * 统一错误体系。
 * 所有错误继承 MapError，便于使用方按 `instanceof MapError` 兜底捕获。
 */

export class MapError extends Error {
  constructor(message: string) {
    super(message)
    this.name = new.target.name
  }
}

/** 配置缺失或非法（key 未传、geocoder 未配置任何策略等）。 */
export class MapConfigError extends MapError {}

/** 厂商命名空间尚未注册：先 createMapContext()/loadVendorSdk() 再使用工厂类。 */
export class MapNotInitializedError extends MapError {
  constructor(public readonly vendor: string) {
    super(
      `map vendor "${vendor}" is not initialized; ` +
        'call createMapContext() (or await loadVendorSdk()) before constructing vendor classes',
    )
  }
}

/** SDK script 加载失败（网络错误、非法 key 等）。 */
export class MapLoadError extends MapError {
  constructor(
    public readonly vendor: string,
    public readonly url: string,
    reason?: string,
  ) {
    super(`failed to load map SDK for "${vendor}"${url ? ` from ${url}` : ''}${reason ? `: ${reason}` : ''}`)
  }
}

/** SDK 在限定时间内未就绪。 */
export class MapLoadTimeoutError extends MapLoadError {
  constructor(
    vendor: string,
    url: string,
    public readonly timeoutMs: number,
  ) {
    super(vendor, url, `not ready within ${timeoutMs}ms`)
  }
}

export type MapLocateErrorCode =
  | 'UNSUPPORTED'
  | 'PERMISSION_DENIED'
  | 'POSITION_UNAVAILABLE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'UNKNOWN'

/** 浏览器定位失败（不支持、权限拒绝、位置不可用、超时或主动取消）。 */
export class MapLocateError extends MapError {
  constructor(
    public readonly code: MapLocateErrorCode,
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message)
  }
}
