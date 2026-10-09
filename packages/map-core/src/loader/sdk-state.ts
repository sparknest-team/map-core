/**
 * SDK 加载状态机：模块级单例真相 + 订阅广播（visgl 模式）。
 * 厂商 SDK 一个 runtime 只能加载一次，状态全局共享。
 */
export type SdkStatus = 'not-loaded' | 'loading' | 'loaded' | 'failed'

export interface SdkState {
  status: SdkStatus
  vendor?: string
  error?: Error
}

let state: SdkState = { status: 'not-loaded' }
const listeners = new Set<(state: SdkState) => void>()

export function getSdkState(): SdkState {
  return state
}

/** 订阅状态变化，返回取消订阅函数 */
export function onSdkStatusChange(cb: (state: SdkState) => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function setSdkStatus(next: SdkState): void {
  if (next.status === state.status && next.vendor === state.vendor) {
    return
  }
  state = next
  listeners.forEach((listener) => listener(state))
}

/** 测试/热替换逃生口：完全重置状态机 */
export function resetSdkState(): void {
  state = { status: 'not-loaded' }
  listeners.clear()
}
