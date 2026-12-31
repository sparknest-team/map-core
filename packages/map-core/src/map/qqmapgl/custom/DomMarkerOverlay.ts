/**
 * 腾讯 GL 自定义 HTML 点标记覆盖物（适配 `Marker({ content })` 与 `marker.setContent()`）。
 * 基于官方 `TMap.DOMOverlay` 生命周期实现；无真实 `DOMOverlay` 基类的轻量单测环境下自动回退普通实例。
 */
export interface DomMarkerOverlayOptions {
  map?: any
  position?: any
  content: string
  offset?: { x: number; y: number }
  zIndex?: number
  onClick?: (nativeEvent: MouseEvent) => void
}

export interface DomMarkerOverlayInstance {
  dom?: HTMLElement
  setMap(map: any): void
  setPosition(position: any): void
  setContent(content: string): void
  setZIndex(zIndex: number): void
  destroy(): void
}

export function createDomMarkerOverlay(
  ns: Record<string, any>,
  options: DomMarkerOverlayOptions,
): DomMarkerOverlayInstance {
  const BaseOverlay = ns.DOMOverlay
  if (typeof BaseOverlay === 'function') {
    class QqmapglDomMarker extends (BaseOverlay as new (opts: any) => any) {
      // 注意：必须使用 declare 声明而不能写运行时字段初始化器（如 `private html = ''`），
      // 因为 TMap.DOMOverlay 在 super(options) 内部就会同步调用 onInit -> createDOM -> updateDOM，
      // 若使用 ES2020 字段初始化器会在 super() 返回后把 onInit 赋好的属性重新覆盖为空值。
      declare private pos: any
      declare private html: string
      declare private off: { x: number; y: number }
      declare private zIdx: number
      declare private clickCb?: (ev: MouseEvent) => void
      declare private handleDomClick?: (ev: MouseEvent) => void

      public onInit(opts: DomMarkerOverlayOptions) {
        this.pos = opts.position
        this.html = opts.content ?? ''
        this.off = opts.offset ?? { x: 0, y: 0 }
        this.zIdx = opts.zIndex ?? 1
        this.clickCb = opts.onClick
      }

      // TMap.DOMOverlay 官方生命周期钩子名严格为大写 DOM：createDOM / updateDOM
      public createDOM(): HTMLElement {
        const el = document.createElement('div')
        el.className = 'sparknest-qqmapgl-dom-marker'
        el.style.position = 'absolute'
        el.style.top = '0'
        el.style.left = '0'
        el.style.willChange = 'transform'
        el.style.cursor = 'pointer'
        el.style.zIndex = String(this.zIdx ?? 1)
        el.innerHTML = this.html ?? ''
        this.handleDomClick = (ev: MouseEvent) => {
          this.clickCb?.(ev)
        }
        el.addEventListener('click', this.handleDomClick)
        return el
      }

      public updateDOM(): void {
        if (!this.dom || !this.map || !this.pos) return
        const px = this.map.projectToContainer?.(this.pos)
        if (!px) return
        const off = this.off ?? { x: 0, y: 0 }
        const x = Number(px.x ?? 0) + off.x
        const y = Number(px.y ?? 0) + off.y
        this.dom.style.transform = `translate3d(${x}px, ${y}px, 0)`
        this.dom.style.zIndex = String(this.zIdx ?? 1)
      }

      public onDestroy(): void {
        if (this.dom && this.handleDomClick) {
          this.dom.removeEventListener('click', this.handleDomClick)
        }
      }

      public setPosition(nextPos: any): void {
        this.pos = nextPos
        this.updateDOM()
      }

      public setContent(nextHtml: string): void {
        this.html = nextHtml
        if (this.dom) {
          this.dom.innerHTML = nextHtml
        }
        this.updateDOM()
      }

      public setZIndex(nextZ: number): void {
        this.zIdx = nextZ
        if (this.dom) {
          this.dom.style.zIndex = String(nextZ)
        }
      }
    }

    return new QqmapglDomMarker(options) as unknown as DomMarkerOverlayInstance
  }

  // 单测轻量替身回退（当 mock TMap 未提供 DOMOverlay 基类时）
  const dom = typeof document !== 'undefined' ? document.createElement('div') : undefined
  if (dom) {
    dom.className = 'sparknest-qqmapgl-dom-marker'
    dom.innerHTML = options.content
    if (options.onClick) dom.addEventListener('click', options.onClick)
  }
  let attachedMap = options.map ?? null
  return {
    dom,
    setMap(nextMap: any) {
      attachedMap = nextMap
      if (!attachedMap && dom?.parentNode) {
        dom.parentNode.removeChild(dom)
      }
    },
    setPosition(nextPos: any) {
      options.position = nextPos
    },
    setContent(nextHtml: string) {
      options.content = nextHtml
      if (dom) dom.innerHTML = nextHtml
    },
    setZIndex(nextZ: number) {
      options.zIndex = nextZ
      if (dom) dom.style.zIndex = String(nextZ)
    },
    destroy() {
      if (dom?.parentNode) dom.parentNode.removeChild(dom)
      attachedMap = null
    },
  }
}
