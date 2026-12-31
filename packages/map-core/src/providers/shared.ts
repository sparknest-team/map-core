import { MapError } from '../core/errors'
import type { LngLat } from '../core/geo'

export const globalRef = (): Record<string, any> => globalThis as unknown as Record<string, any>

export function mergeUniqueStrings(
  defaults: readonly string[],
  extras?: readonly string[],
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of [...defaults, ...(extras ?? [])]) {
    if (typeof raw !== 'string') continue
    const item = raw.trim()
    if (!item || seen.has(item)) continue
    seen.add(item)
    out.push(item)
  }
  return out
}

export function getCallbackName(vendor: string): string {
  return `__sparknest_map_cb_${vendor}`
}

export function requireGlobal(vendor: string, getNs: () => Record<string, any> | undefined): Record<string, any> {
  const ns = getNs()
  if (!ns) {
    throw new MapError(
      'PROVIDER_NOT_READY',
      `map vendor "${vendor}" is not initialized; call createMap() or await provider.load() first`,
      { vendor },
    )
  }
  return ns
}

export function readNativeLngLat(raw: any): LngLat | undefined {
  if (!raw) return undefined
  const lng = typeof raw.getLng === 'function' ? raw.getLng() : raw.lng
  const lat = typeof raw.getLat === 'function' ? raw.getLat() : raw.lat
  if (typeof lng === 'number' && Number.isFinite(lng) && typeof lat === 'number' && Number.isFinite(lat)) {
    return { lng, lat }
  }
  return undefined
}

export function readNativePoint(raw: any): { x: number; y: number } | undefined {
  if (!raw) return undefined
  const x = typeof raw.getX === 'function' ? raw.getX() : raw.x
  const y = typeof raw.getY === 'function' ? raw.getY() : raw.y
  if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
    return { x, y }
  }
  return undefined
}
