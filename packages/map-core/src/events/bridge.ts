/**
 * 事件桥（P1b 事件协议，MapLibre 模式）：
 * 在厂商适配层 on/off 之上提供统一订阅 API——
 * - subscribe() 返回 EventSubscription（不依赖引用比对的取消方式）
 * - once(event) 返回 Promise（await bridge.once('moveend')），可带超时
 * - 注册去重（同一 listener 重复订阅为 no-op，首个订阅生效）
 * - destroy()：解绑全部监听、拒绝所有未决 once；幂等；销毁后所有方法抛错
 *
 * 事件载荷的归一化（如统一为 { lng, lat }）由调用方处理，本层只做订阅编排。
 */
export interface EventSubscription {
  unsubscribe(): void
}

export type EventBridgeListener = (...args: any[]) => void

interface Binding {
  event: string
  wrapped: (...args: any[]) => void
}

const DESTROYED_MESSAGE = '[map-core] event bridge has been destroyed'

export class MapEventBridge {
  /** listener → 绑定信息（去重与解绑的单一事实源） */
  private readonly bindings = new Map<EventBridgeListener, Binding>()
  private readonly pendingOnces = new Set<(reason: Error) => void>()
  private destroyed = false

  constructor(
    private readonly target: {
      on: (event: string, callback: (e?: any) => void, context: any) => void
      off?: (event: string, callback: (e?: any) => void, context: any) => void
    },
  ) {}

  subscribe(event: string, listener: EventBridgeListener): EventSubscription {
    this.assertAlive()
    // 注册去重：同一 listener 已订阅则复用（重复 unsubscribe 幂等）
    if (!this.bindings.has(listener)) {
      const wrapped: EventBridgeListener = (...args) => {
        if (!this.destroyed) listener(...args)
      }
      this.bindings.set(listener, { event, wrapped })
      this.target.on(event, wrapped, null)
    }
    return { unsubscribe: () => this.unsubscribe(listener) }
  }

  /** once(event)：事件触发时 resolve；桥销毁或超时则 reject。 */
  once(event: string, timeoutMs?: number): Promise<any> {
    this.assertAlive()
    return new Promise((resolve, reject) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      let rejectDestroy: (reason: Error) => void
      const listener: EventBridgeListener = (payload) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        this.pendingOnces.delete(rejectDestroy)
        this.unsubscribe(listener)
        resolve(payload)
      }
      rejectDestroy = (reason: Error) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        this.unsubscribe(listener)
        reject(reason)
      }
      this.pendingOnces.add(rejectDestroy)
      this.target.on(event, listener, null)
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
    for (const listener of [...this.bindings.keys()]) {
      this.unsubscribe(listener)
    }
    const reason = new Error(DESTROYED_MESSAGE)
    for (const reject of [...this.pendingOnces]) reject(reason)
    this.pendingOnces.clear()
  }

  private unsubscribe(listener: EventBridgeListener): void {
    const binding = this.bindings.get(listener)
    if (!binding) return
    this.bindings.delete(listener)
    this.target.off?.(binding.event, binding.wrapped, null)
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
