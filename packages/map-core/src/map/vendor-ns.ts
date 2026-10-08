/**
 * 厂商命名空间注册表：替代原实现的 MapService 全局静态变量。
 * 每个厂商 SDK 全局只加载一次，加载完成后其命名空间在此注册；
 * 适配层通过 getVendorNamespace(vendor) 取用，未注册时抛 MapNotInitializedError。
 */
import { MapNotInitializedError } from '../errors'
import type { VendorId } from '../types'

export type VendorNamespace = Record<string, any>

const namespaces = new Map<VendorId, VendorNamespace>()

export function setVendorNamespace(vendor: VendorId, ns: VendorNamespace): void {
  namespaces.set(vendor, ns)
}

export function hasVendorNamespace(vendor: VendorId): boolean {
  return namespaces.has(vendor)
}

export function getVendorNamespace(vendor: VendorId): VendorNamespace {
  const ns = namespaces.get(vendor)
  if (!ns) throw new MapNotInitializedError(vendor)
  return ns
}

/** 仅供测试与热替换场景使用。 */
export function clearVendorNamespaces(): void {
  namespaces.clear()
}
