/**
 * 事件桥（P1b 事件协议，MapLibre 模式）：
 * 在厂商适配层 on/off 之上提供统一订阅 API——
 * - subscribe() 返回 EventSubscription（不依赖引用比对的取消方式）
 * - once(event) 返回 Promise（await bridge.once('moveEnd')），可带超时
 * - 按 (event, listener) 维度注册去重（同一事件重复订阅同一 listener 为 no-op，跨事件共享同一 listener 互不干扰）
 * - destroy()：解绑全部监听、拒绝所有未决 once；幂等；销毁后所有方法抛错
 *
 * 事件载荷的归一化（如统一为 { lng, lat }）由调用方处理，本层只做订阅编排。
 */
export interface EventSubscription {
  unsubscribe(): void
}

export type EventBridgeListener<T = any> = (payload: T, ...rest: any[]) => void

const DESTROYED_MESSAGE = '[map-core] event bridge has been destroyed'

export class MapEventBridge {
  /** event → (listener → wrapped)，保证同事件去重且跨事件独立解绑 */
  private readonly bindings = new Map<string, Map<EventBridgeListener<any>, EventBridgeListener<any>>>()
  private readonly pendingOnces = new Set<(reason: Error) => void>()
  private destroyed = false

  constructor(
    private readonly target: {
      on: (event: string, callback: (e?: any) => void, context: any) => void
      off?: (event: string, callback: (e?: any) => void, context: any) => void
    },
  ) {}

  subscribe<T = any>(event: string, listener: EventBridgeListener<T>): EventSubscription {
    this.assertAlive()
    let eventMap = this.bindings.get(event)
    if (!eventMap) {
      eventMap = new Map()
      this.bindings.set(event, eventMap)
    }
    // 注册去重：同一 (event, listener) 已订阅则复用（重复 unsubscribe 幂等）
    if (!eventMap.has(listener)) {
      const wrapped: EventBridgeListener = (payload, ...args) => {
        if (!this.destroyed) listener(payload, ...args)
      }
      eventMap.set(listener, wrapped)
      this.target.on(event, wrapped, null)
    }
    return { unsubscribe: () => this.unsubscribe(event, listener) }
  }

  /** once(event)：事件触发时 resolve；桥销毁或超时则 reject。 */
  once<T = any>(event: string, timeoutMs?: number): Promise<T> {
    this.assertAlive()
    return new Promise((resolve, reject) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      let sub: EventSubscription | undefined
      let rejectDestroy: (reason: Error) => void
      const listener: EventBridgeListener = (payload) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        this.pendingOnces.delete(rejectDestroy)
        sub?.unsubscribe()
        resolve(payload)
      }
      rejectDestroy = (reason: Error) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        sub?.unsubscribe()
        reject(reason)
      }
      this.pendingOnces.add(rejectDestroy)
      sub = this.subscribe(event, listener)
      if (typeof timeoutMs === 'number') {
        timer = setTimeout(() => {
          this.pendingOnces.delete(rejectDestroy)
          rejectDestroy(new Error(`[map-core] once("${event}") timed out after ${timeoutMs}ms`))
        }, timeoutMs)
      }
    })
  }

  /** 解绑全部监听并拒绝所有未决 once；幂等。 */
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    // 快照后解绑（防止监听器内增删导致的遍历问题，MapLibre 语义）
    for (const [event, eventMap] of Array.from(this.bindings.entries())) {
      for (const listener of Array.from(eventMap.keys())) {
        this.unsubscribe(event, listener)
      }
    }
    const reason = new Error(DESTROYED_MESSAGE)
    for (const reject of Array.from(this.pendingOnces)) reject(reason)
    this.pendingOnces.clear()
  }

  private unsubscribe(event: string, listener: EventBridgeListener): void {
    const eventMap = this.bindings.get(event)
    if (!eventMap) return
    const wrapped = eventMap.get(listener)
    if (!wrapped) return
    eventMap.delete(listener)
    if (eventMap.size === 0) {
      this.bindings.delete(event)
    }
    this.target.off?.(event, wrapped, null)
  }

  private assertAlive(): void {
    if (this.destroyed) {
      throw new Error(DESTROYED_MESSAGE)
    }
  }
}

/** 便捷工厂：包装厂商 map 实例 */
export function createEventBridge(
  target: ConstructorParameters<typeof MapEventBridge>[0],
): MapEventBridge {
  return new MapEventBridge(target)
}
