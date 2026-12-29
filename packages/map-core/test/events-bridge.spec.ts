import { describe, expect, it, vi } from 'vitest'
import { MapEventBridge, createEventBridge } from '../src/events/bridge'

function makeFakeMap() {
  const handlers = new Map<string, Set<(...args: any[]) => void>>()
  const on = vi.fn((event: string, cb: (...args: any[]) => void) => {
    if (!handlers.has(event)) handlers.set(event, new Set())
    handlers.get(event)!.add(cb)
  })
  const off = vi.fn((event: string, cb: (...args: any[]) => void) => {
    handlers.get(event)?.delete(cb)
  })
  const emit = (event: string, ...args: any[]) => {
    handlers.get(event)?.forEach((h) => h(...args))
  }
  return { on, off, emit, callCount: () => on.mock.calls.length }
}

describe('MapEventBridge', () => {
  it('subscribe returns subscription and forwards events', () => {
    const map = makeFakeMap()
    const bridge = createEventBridge(map)
    const cb = vi.fn()
    const sub = bridge.subscribe('moveend', cb)
    map.emit('moveend', { lng: 116, lat: 39 })
    expect(cb).toHaveBeenCalledWith({ lng: 116, lat: 39 })
    sub.unsubscribe()
    map.emit('moveend', { lng: 0, lat: 0 })
    expect(cb).toHaveBeenCalledTimes(1)
    expect(map.off).toHaveBeenCalled()
  })

  it('dedupes identical listener subscriptions on the same event while allowing shared listeners across different events', () => {
    const map = makeFakeMap()
    const bridge = createEventBridge(map)
    const cb = vi.fn()
    const subClick1 = bridge.subscribe('click', cb)
    bridge.subscribe('click', cb)
    const subMove = bridge.subscribe('moveend', cb)

    map.emit('click', 1)
    map.emit('moveend', 2)
    expect(cb).toHaveBeenCalledTimes(2)
    expect(map.on).toHaveBeenCalledTimes(2)

    subClick1.unsubscribe()
    map.emit('click', 3)
    map.emit('moveend', 4)
    expect(cb).toHaveBeenCalledTimes(3)

    subMove.unsubscribe()
    map.emit('moveend', 5)
    expect(cb).toHaveBeenCalledTimes(3)
  })

  it('once(event) resolves with payload on first emit', async () => {
    const map = makeFakeMap()
    const bridge = createEventBridge(map)
    const promise = bridge.once('moveend')
    map.emit('moveend', { lng: 1, lat: 2 })
    map.emit('moveend', { lng: 3, lat: 4 })
    await expect(promise).resolves.toEqual({ lng: 1, lat: 2 })
  })

  it('once(event) rejects on timeout', async () => {
    const bridge = createEventBridge(makeFakeMap())
    await expect(bridge.once('moveend', 20)).rejects.toThrow(/timed out/)
  })

  it('destroy rejects pending onces and blocks further use', async () => {
    const map = makeFakeMap()
    const bridge = createEventBridge(map)
    const promise = bridge.once('moveend')
    const cb = vi.fn()
    bridge.subscribe('click', cb)
    bridge.destroy()
    bridge.destroy() // 幂等
    await expect(promise).rejects.toThrow(/destroyed/)
    map.emit('click', 1)
    expect(cb).not.toHaveBeenCalled()
    expect(() => bridge.subscribe('click', vi.fn())).toThrow(/destroyed/)
    expect(() => bridge.once('click')).toThrow(/destroyed/)
  })

  it('is a class with typed constructor', () => {
    const map = makeFakeMap()
    const bridge = new MapEventBridge(map)
    expect(bridge).toBeInstanceOf(MapEventBridge)
  })
})
