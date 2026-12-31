import { describe, expect, it, vi } from 'vitest'
import { animateMarker, isMapError, type MarkerHandle } from '../src/index'

function createFakeMarker(): MarkerHandle & { updates: Array<{ position?: any; angle?: number }> } {
  const updates: Array<{ position?: any; angle?: number }> = []
  let pos = { lng: 116.39, lat: 39.9 }
  return {
    updates,
    getPosition: () => pos,
    isVisible: () => true,
    update(patch) {
      if (patch.position) pos = patch.position as { lng: number; lat: number }
      updates.push({ position: patch.position, angle: patch.angle })
    },
    on: () => () => {},
    off: () => {},
    once: async () => ({ location: pos, lng: pos.lng, lat: pos.lat }),
    remove: () => {},
    getNativeInstance: <T = unknown>() => ({}) as T,
  }
}

describe('animateMarker (unified spherical trajectory animator)', () => {
  it('interpolates position and auto-rotation heading across all vendors', async () => {
    const marker = createFakeMarker()
    const onProgress = vi.fn()
    const anim = animateMarker(
      marker,
      [
        [116.39, 39.9],
        [116.39, 39.91],
      ],
      {
        durationMs: 40,
        autoRotation: true,
        onProgress,
      },
    )

    await anim.finished
    expect(marker.updates.length).toBeGreaterThanOrEqual(2)
    const last = marker.updates[marker.updates.length - 1]
    expect(last.position).toEqual({ lng: 116.39, lat: 39.91 })
    expect(last.angle).toBeCloseTo(0, 0)
    expect(onProgress).toHaveBeenCalled()
  })

  it('supports AbortSignal cancellation cleanly', async () => {
    const marker = createFakeMarker()
    const ac = new AbortController()
    const anim = animateMarker(
      marker,
      [
        [116.39, 39.9],
        [116.4, 39.91],
      ],
      { durationMs: 2000, signal: ac.signal },
    )
    ac.abort()
    await expect(anim.finished).rejects.toSatisfy((err) => isMapError(err, 'ABORTED'))
  })
})
