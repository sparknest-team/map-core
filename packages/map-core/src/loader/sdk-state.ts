/**
 * 厂商 SDK 加载状态机：按 VendorId 独立维护加载状态 + 订阅广播。
 * v1.3 已彻底移除与 CRS / adcodeResolver 全局单例的耦合。
 */
import type { MapError } from '../core/errors'
import type { VendorId } from '../core/types'

export type SdkStatus = 'not-loaded' | 'loading' | 'loaded' | 'failed'

export interface SdkState {
  readonly status: SdkStatus
  readonly vendor?: VendorId
  readonly error?: MapError | Error
}

const vendorStates = new Map<VendorId, SdkState>()
const vendorSignatures = new Map<VendorId, string>()
const vendorBaseSignatures = new Map<VendorId, string>()
let latestState: SdkState = { status: 'not-loaded' }
const listeners = new Set<(state: SdkState) => void>()

export function getSdkState(vendor?: VendorId): SdkState {
  if (vendor) {
    return vendorStates.get(vendor) ?? { status: 'not-loaded', vendor }
  }
  return latestState
}

export function getAllSdkStates(): Record<string, SdkState> {
  const snapshot: Record<string, SdkState> = {}
  for (const [v, s] of vendorStates.entries()) {
    snapshot[v] = s
  }
  return snapshot
}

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

export function getLoadedSignature(vendor: VendorId): string | undefined {
  return vendorSignatures.get(vendor)
}

export function getLoadedBaseSignature(vendor: VendorId): string | undefined {
  return vendorBaseSignatures.get(vendor)
}

export function setLoadedSignature(vendor: VendorId, signature: string, baseSignature?: string): void {
  vendorSignatures.set(vendor, signature)
  if (baseSignature !== undefined) {
    vendorBaseSignatures.set(vendor, baseSignature)
  }
}

/** 重置单个或全部厂商的加载状态与签名记录（供测试/热替换场景使用）。 */
export function resetSdkState(vendor?: VendorId): void {
  if (vendor) {
    vendorStates.delete(vendor)
    vendorSignatures.delete(vendor)
    vendorBaseSignatures.delete(vendor)
    if (latestState.vendor === vendor) {
      latestState = { status: 'not-loaded' }
    }
    return
  }
  vendorStates.clear()
  vendorSignatures.clear()
  vendorBaseSignatures.clear()
  latestState = { status: 'not-loaded' }
  listeners.clear()
}
