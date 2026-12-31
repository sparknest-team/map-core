/**
 * 厂商命名空间注册表：替代原实现的 MapService 全局静态变量。
 * 每个厂商 SDK 按 VendorId 独立注册，同页面可同时持有多个厂商命名空间；
 * 适配层通过 getVendorNamespace(vendor) 取用，未注册时抛 MapNotInitializedError。
 */
import { MapNotInitializedError } from '../errors'
import type { VendorId } from '../types'

export type VendorNamespace = Record<string, any>

const namespaces = new Map<VendorId, VendorNamespace>()
const signatures = new Map<VendorId, string>()
const baseSignatures = new Map<VendorId, string>()

export function setVendorNamespace(
  vendor: VendorId,
  ns: VendorNamespace,
  signature?: string,
  baseSignature?: string,
): void {
  namespaces.set(vendor, ns)
  if (signature !== undefined) {
    signatures.set(vendor, signature)
  }
  if (baseSignature !== undefined) {
    baseSignatures.set(vendor, baseSignature)
  }
}

export function getVendorBaseSignature(vendor: VendorId): string | undefined {
  return baseSignatures.get(vendor)
}

export function getVendorSignature(vendor: VendorId): string | undefined {
  return signatures.get(vendor)
}

export function hasVendorNamespace(vendor: VendorId): boolean {
  return namespaces.has(vendor)
}

export function getVendorNamespace(vendor: VendorId): VendorNamespace {
  const ns = namespaces.get(vendor)
  if (!ns) throw new MapNotInitializedError(vendor)
  return ns
}

/** 仅供测试与热替换场景使用；支持按单个厂商或全量清理。 */
export function clearVendorNamespaces(vendor?: VendorId): void {
  if (vendor) {
    namespaces.delete(vendor)
    signatures.delete(vendor)
    baseSignatures.delete(vendor)
    return
  }
  namespaces.clear()
  signatures.clear()
  baseSignatures.clear()
}
