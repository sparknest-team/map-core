/**
 * Map 级共享 `TMap.MultiMarker` 图层管理器：
 * - 腾讯 GL 取消了单实例 `TMap.Marker`，采用图层合批渲染的 `TMap.MultiMarker`；
 * - 同一 `Map` 实例下相同 `zIndex`（默认 `0`）的所有图标点标记共享**同一个** `TMap.MultiMarker` 实例与去重后的 `MarkerStyle` 字典，
 *   避免业务循环 `new Marker({ map })` 时创建数百个 WebGL 图层；
 * - 点击与轨迹动画事件按 `geometry.id` 精确路由回对应的 `Marker` 包装实例。
 */
import type { IMarkerAdapter } from '../interface/IMarkerAdapter'
import { getVendorNamespace } from '../vendor-ns'

export interface SharedMarkerSpec {
  id: string
  zIndex: number
  position?: any
  icon?: IMarkerAdapter['icon']
  offset?: IMarkerAdapter['offset']
  angle?: number
  autoRotation?: boolean
  onNativeEvent: (type: 'click' | 'moving' | 'moveEnd', payload: any) => void
}

interface MarkerBucket {
  zIndex: number
  layer: any
  styles: Record<string, any>
  styleKeyToId: Map<string, string>
  entries: Map<string, { spec: SharedMarkerSpec; styleId?: string }>
  handlers: Array<{ event: string; fn: (...args: any[]) => void }>
}

let styleSeq = 0

export class SharedMultiMarkerHub {
  private readonly buckets = new Map<number, MarkerBucket>()

  constructor(private readonly nativeMap: any) {}

  public getLayer(zIndex = 0): any {
    return this.ensureBucket(zIndex).layer
  }

  public upsert(spec: SharedMarkerSpec): any {
    const bucket = this.ensureBucket(spec.zIndex)
    const styleId = this.resolveStyleId(bucket, spec)
    bucket.entries.set(spec.id, { spec, styleId })
    if (spec.position) {
      const geom = this.toGeometry(spec.id, spec.position, styleId)
      if (typeof bucket.layer.updateGeometries === 'function') {
        bucket.layer.updateGeometries([geom])
      } else if (typeof bucket.layer.setGeometries === 'function') {
        this.syncAllGeometries(bucket)
      }
    }
    return bucket.layer
  }

  public remove(id: string, zIndex: number): void {
    const bucket = this.buckets.get(zIndex)
    if (!bucket || !bucket.entries.has(id)) return
    bucket.entries.delete(id)
    if (typeof bucket.layer.remove === 'function') {
      bucket.layer.remove([id])
    } else if (typeof bucket.layer.setGeometries === 'function') {
      this.syncAllGeometries(bucket)
    }
    if (bucket.entries.size === 0 && zIndex !== 0) {
      this.disposeBucket(bucket)
      this.buckets.delete(zIndex)
    }
  }

  public moveAlong(
    id: string,
    zIndex: number,
    nativePath: any[],
    options: { speed?: number; duration?: number; autoRotation?: boolean },
  ): void {
    const bucket = this.buckets.get(zIndex)
    if (!bucket || !nativePath.length) return
    bucket.layer.moveAlong?.(
      {
        [id]: {
          path: nativePath,
          ...(typeof options.speed === 'number' ? { speed: options.speed } : {}),
          ...(typeof options.duration === 'number' ? { duration: options.duration } : {}),
        },
      },
      { autoRotation: Boolean(options.autoRotation) },
    )
  }

  public controlMove(zIndex: number, action: 'pauseMove' | 'resumeMove' | 'stopMove'): void {
    const bucket = this.buckets.get(zIndex)
    bucket?.layer?.[action]?.()
  }

  public clearAll(): void {
    for (const bucket of this.buckets.values()) {
      const ids = Array.from(bucket.entries.keys())
      bucket.entries.clear()
      if (ids.length && typeof bucket.layer.remove === 'function') {
        bucket.layer.remove(ids)
      } else if (typeof bucket.layer.setGeometries === 'function') {
        bucket.layer.setGeometries([])
      }
    }
  }

  public destroy(): void {
    for (const bucket of this.buckets.values()) {
      this.disposeBucket(bucket)
    }
    this.buckets.clear()
  }

  private ensureBucket(zIndex: number): MarkerBucket {
    const existing = this.buckets.get(zIndex)
    if (existing) return existing

    const ns = getVendorNamespace('qqmapgl')
    const MultiMarkerCtor = ns.MultiMarker
    const layer = new MultiMarkerCtor({
      map: this.nativeMap,
      zIndex,
      styles: {},
      geometries: [],
    })

    const bucket: MarkerBucket = {
      zIndex,
      layer,
      styles: {},
      styleKeyToId: new Map(),
      entries: new Map(),
      handlers: [],
    }

    const onClick = (e: any) => {
      const id = e?.geometry?.id
      const hit = id ? bucket.entries.get(id) : undefined
      hit?.spec.onNativeEvent('click', e)
    }
    const onMoving = (e: any) => {
      if (!e || typeof e !== 'object') return
      for (const [id, entry] of bucket.entries.entries()) {
        if (e[id]) {
          entry.spec.onNativeEvent('moving', e[id])
        } else if (Array.isArray(e.passedLatLngs) && bucket.entries.size === 1) {
          entry.spec.onNativeEvent('moving', e)
        }
      }
    }
    const onMoveEnded = (e: any) => {
      const id = e?.geometry?.id
      if (id && bucket.entries.has(id)) {
        bucket.entries.get(id)!.spec.onNativeEvent('moveEnd', e)
        return
      }
      for (const entry of bucket.entries.values()) {
        entry.spec.onNativeEvent('moveEnd', e)
      }
    }

    if (typeof layer.on === 'function') {
      layer.on('click', onClick)
      layer.on('moving', onMoving)
      layer.on('move_ended', onMoveEnded)
      bucket.handlers.push(
        { event: 'click', fn: onClick },
        { event: 'moving', fn: onMoving },
        { event: 'move_ended', fn: onMoveEnded },
      )
    }

    this.buckets.set(zIndex, bucket)
    return bucket
  }

  private resolveStyleId(bucket: MarkerBucket, spec: SharedMarkerSpec): string | undefined {
    const { icon, offset, angle } = spec
    if (!icon && !offset && typeof angle !== 'number') {
      return undefined
    }
    const ns = getVendorNamespace('qqmapgl')
    const styleProps: Record<string, any> = {}
    // TMap.MarkerStyle 默认图标尺寸为 34x50，且 MultiMarker 强制要求 width/height 为正整数、rotate >= 0
    let width = 34
    let height = 50
    let anchorX: number | undefined
    let anchorY: number | undefined

    if (typeof icon === 'string') {
      styleProps.src = icon
    } else if (icon && typeof icon === 'object') {
      styleProps.src = icon.url
      if (icon.size) {
        width = Math.max(1, Math.round(icon.size.getWidth()))
        height = Math.max(1, Math.round(icon.size.getHeight()))
        styleProps.width = width
        styleProps.height = height
      }
      if (icon.anchor) {
        anchorX = icon.anchor.getX()
        anchorY = icon.anchor.getY()
      }
    }
    // TMap.MarkerStyle.offset 仅作用于文本 label；图标屏幕像素偏移需折算到 anchor（基准锚点默认底部中心 width/2, height）
    if (offset) {
      const baseX = anchorX ?? width / 2
      const baseY = anchorY ?? height
      anchorX = baseX - offset.getWidth()
      anchorY = baseY - offset.getHeight()
    }
    if (anchorX !== undefined && anchorY !== undefined) {
      styleProps.anchor = { x: anchorX, y: anchorY }
    }
    if (typeof angle === 'number' && Number.isFinite(angle)) {
      styleProps.rotate = ((angle % 360) + 360) % 360
    }

    const sig = JSON.stringify(styleProps)
    const cached = bucket.styleKeyToId.get(sig)
    if (cached) return cached

    const styleId = `sparknest_ms_${++styleSeq}`
    const MarkerStyleCtor = ns.MarkerStyle
    bucket.styles[styleId] = MarkerStyleCtor ? new MarkerStyleCtor(styleProps) : styleProps
    bucket.styleKeyToId.set(sig, styleId)
    bucket.layer.setStyles?.({ ...bucket.styles })
    return styleId
  }

  private toGeometry(id: string, position: any, styleId?: string) {
    return {
      id,
      ...(styleId ? { styleId } : {}),
      position,
    }
  }

  private syncAllGeometries(bucket: MarkerBucket): void {
    const all = []
    for (const { spec, styleId } of bucket.entries.values()) {
      if (spec.position) {
        all.push(this.toGeometry(spec.id, spec.position, styleId))
      }
    }
    bucket.layer.setGeometries?.(all)
  }

  private disposeBucket(bucket: MarkerBucket): void {
    for (const h of bucket.handlers) {
      bucket.layer.off?.(h.event, h.fn)
    }
    bucket.handlers.length = 0
    bucket.entries.clear()
    bucket.layer.setMap?.(null)
    bucket.layer.destroy?.()
  }
}
