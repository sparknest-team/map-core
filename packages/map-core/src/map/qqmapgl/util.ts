import LngLat from './LngLat'
import Pixel from './Pixel'
import Bounds from './Bounds'

export function toRgbaColor(color?: string, opacity?: number, fallback = '#3777FF'): string {
  const base = (color && color.trim()) || fallback
  if (typeof opacity !== 'number' || !Number.isFinite(opacity) || opacity >= 1) {
    return base
  }
  const alpha = Math.max(0, Math.min(1, opacity))
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(base)
  if (hexMatch) {
    const raw = hexMatch[1]
    const hex =
      raw.length === 3
        ? `${raw[0]}${raw[0]}${raw[1]}${raw[1]}${raw[2]}${raw[2]}`
        : raw
    const r = Number.parseInt(hex.slice(0, 2), 16)
    const g = Number.parseInt(hex.slice(2, 4), 16)
    const b = Number.parseInt(hex.slice(4, 6), 16)
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(base)
  if (rgbMatch) {
    return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`
  }
  return base
}

export default {
  convertLngLat(nativePt: any): LngLat {
    return LngLat.fromNative(nativePt)
  },
  convertPixel(nativePx: any): Pixel {
    return new Pixel(Number(nativePx?.x ?? 0), Number(nativePx?.y ?? 0))
  },
  convertBounds(nativeBounds: any): Bounds {
    const sw = LngLat.fromNative(nativeBounds.getSouthWest())
    const ne = LngLat.fromNative(nativeBounds.getNorthEast())
    return new Bounds(sw, ne)
  },
}
