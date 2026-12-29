import { clearVendorNamespaces } from '../map/vendor-ns'
import { resetVendorAdcodeResolvers } from '../map/base/adcode-resolver'
import { resetVendorCoordinateTypes } from '../map/base/vendor-coord'
import type { VendorId } from '../types'

/**
 * SDK 加载状态机：按 VendorId 独立维护各厂商加载状态 + 订阅广播。
 * 同页面多厂商并存时互不覆盖。
 */
export type SdkStatus = 'not-loaded' | 'loading' | 'loaded' | 'failed'

export interface SdkState {
  status: SdkStatus
  vendor?: VendorId
  error?: Error
}

const vendorStates = new Map<VendorId, SdkState>()
let latestState: SdkState = { status: 'not-loaded' }
const listeners = new Set<(state: SdkState) => void>()

/**
 * 查询 SDK 加载状态：
 * - 传入 `vendor` 时返回该厂商的独立状态（多厂商并存推荐用法）；
 * - 不传时返回最近一次变更的状态。
 */
export function getSdkState(vendor?: VendorId): SdkState {
  if (vendor) {
    return vendorStates.get(vendor) ?? { status: 'not-loaded', vendor }
  }
  return latestState
}

/** 返回所有已记录厂商的状态快照。 */
export function getAllSdkStates(): Partial<Record<VendorId, SdkState>> {
  const snapshot: Partial<Record<VendorId, SdkState>> = {}
  for (const [v, s] of vendorStates.entries()) {
    snapshot[v] = s
  }
  return snapshot
}

/** 订阅状态变化（可选按 `vendor` 过滤），返回取消订阅函数。 */
export function onSdkStatusChange(
  cb: (state: SdkState) => void,
  vendor?: VendorId,
): () => void {
  const listener = vendor
    ? (s: SdkState) => {
        if (s.vendor === vendor) cb(s)
      }
    : cb
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setSdkStatus(next: SdkState): void {
  const prev = next.vendor ? vendorStates.get(next.vendor) : latestState
  if (prev && next.status === prev.status && next.vendor === prev.vendor && next.error === prev.error) {
    return
  }
  if (next.vendor) {
    vendorStates.set(next.vendor, next)
  }
  latestState = next
  listeners.forEach((listener) => listener(next))
}

/** 测试/热替换逃生口：重置单个或全部厂商状态与命名空间注册表。 */
export function resetSdkState(vendor?: VendorId): void {
  if (vendor) {
    vendorStates.delete(vendor)
    if (latestState.vendor === vendor) {
      latestState = { status: 'not-loaded' }
    }
    clearVendorNamespaces(vendor)
    resetVendorCoordinateTypes(vendor)
    resetVendorAdcodeResolvers(vendor)
    return
  }
  vendorStates.clear()
  latestState = { status: 'not-loaded' }
  listeners.clear()
  clearVendorNamespaces()
  resetVendorCoordinateTypes()
  resetVendorAdcodeResolvers()
}
