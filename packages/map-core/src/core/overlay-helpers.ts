import { offsetLngLat, getBoundsFromPoints, normalizeSize, normalizePoint, type Bounds, type LngLat } from './geo'
import type { MarkerIcon } from './types'
import type { NormalizedMarkerIcon } from '../driver/types'

export function normalizeIcon(icon?: MarkerIcon): NormalizedMarkerIcon | undefined {
  if (!icon) return undefined
  if (typeof icon === 'string') return icon
  return {
    url: icon.url,
    size: icon.size !== undefined ? normalizeSize(icon.size) : undefined,
    anchor: icon.anchor !== undefined ? normalizePoint(icon.anchor) : undefined,
    origin: icon.origin !== undefined ? normalizePoint(icon.origin) : undefined,
  }
}

export function normalizePadding(
  padding: number | readonly [top: number, right: number, bottom: number, left: number],
): readonly [top: number, right: number, bottom: number, left: number] {
  if (typeof padding === 'number') {
    const p = Number.isFinite(padding) && padding >= 0 ? padding : 0
    return [p, p, p, p]
  }
  return [padding[0] ?? 0, padding[1] ?? 0, padding[2] ?? 0, padding[3] ?? 0]
}

export function getBoundsFromPointsSafe(points: readonly LngLat[]): Bounds {
  if (!points.length) {
    return { southWest: { lng: 0, lat: 0 }, northEast: { lng: 0, lat: 0 } }
  }
  return getBoundsFromPoints(points)
}

export function boundsFromCircle(center: LngLat, radiusMeters: number): Bounds {
  const r = Math.max(0, radiusMeters)
  const sw = offsetLngLat(center, -r, -r)
  const ne = offsetLngLat(center, r, r)
  return { southWest: sw, northEast: ne }
}
