/**
 * 统一结构化错误体系。
 * 所有错误均为 MapError 实例，通过 `code` 进行机器可读判别（替代分散子类），
 * 并提供跨 realm / bundler 安全的 `isMapError(err, code?)` 类型守卫。
 */
export type MapErrorCode =
  | 'CONFIG_INVALID'
  | 'SDK_LOAD_FAILED'
  | 'SDK_LOAD_TIMEOUT'
  | 'PROVIDER_NOT_READY'
  | 'UNSUPPORTED_CAPABILITY'
  | 'LOCATE_UNSUPPORTED'
  | 'LOCATE_PERMISSION_DENIED'
  | 'LOCATE_UNAVAILABLE'
  | 'LOCATE_TIMEOUT'
  | 'GEOCODE_FAILED'
  | 'SEARCH_FAILED'
  | 'PERMISSION_DENIED'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'DISPOSED'
  | 'UNKNOWN'

export interface MapErrorOptions {
  vendor?: string
  retriable?: boolean
  cause?: unknown
}

export class MapError extends Error {
  public readonly code: MapErrorCode
  public readonly vendor?: string
  public readonly retriable?: boolean
  public readonly cause?: unknown

  constructor(code: MapErrorCode, message: string, options?: MapErrorOptions) {
    super(message)
    this.name = 'MapError'
    this.code = code
    this.vendor = options?.vendor
    this.retriable = options?.retriable
    if (options && 'cause' in options) {
      this.cause = options.cause
    }
  }
}

export function isMapError(error: unknown, code?: MapErrorCode): error is MapError {
  if (!(error instanceof Error)) return false
  const candidate = error as Partial<MapError>
  const matched =
    error instanceof MapError ||
    (candidate.name === 'MapError' && typeof candidate.code === 'string')
  if (!matched) return false
  return code ? candidate.code === code : true
}

export function createAbortError(message = 'Operation was aborted', vendor?: string): MapError {
  return new MapError('ABORTED', message, { vendor, retriable: false })
}

export function toMapError(
  error: unknown,
  fallbackCode: MapErrorCode,
  fallbackMessage: string,
  options?: { vendor?: string; retriable?: boolean },
): MapError {
  if (isMapError(error)) return error
  const msg = error instanceof Error && error.message ? error.message : fallbackMessage
  return new MapError(fallbackCode, msg, {
    vendor: options?.vendor,
    retriable: options?.retriable,
    cause: error,
  })
}
