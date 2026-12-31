/**
 * 腾讯 GL 自定义 HTML 点标记覆盖物（适配 `Marker({ element })` / `Marker({ label })`）。
 * 基于官方 `TMap.DOMOverlay` 生命周期实现；无真实 `DOMOverlay` 基类的轻量单测环境下自动回退普通实例。
 */
export interface DomMarkerOverlayOptions {
  map?: any
  position?: any
  content: string | HTMLElement
  offset?: { x: number; y: number }
  zIndex?: number
  onClick?: (nativeEvent: MouseEvent) => void
}

export interface DomMarkerOverlayInstance {
  dom?: HTMLElement
  setMap(map: any): void
  setPosition(position: any): void
  setContent(content: string | HTMLElement): void
  setZIndex(zIndex: number): void
  destroy(): void
}

function applyContent(el: HTMLElement, content: string | HTMLElement): void {
  if (typeof content === 'string') {
    el.textContent = content
  } else {
    el.replaceChildren(content)
  }
}

export function createDomMarkerOverlay(
  ns: Record<string, any>,
  options: DomMarkerOverlayOptions,
): DomMarkerOverlayInstance {
  const BaseOverlay = ns.DOMOverlay
  if (typeof BaseOverlay === 'function') {
    class QqmapglDomMarker extends (BaseOverlay as new (opts: any) => any) {
      declare private pos: any
      declare private contentNode: string | HTMLElement
      declare private off: { x: number; y: number }
      declare private zIdx: number
      declare private clickCb?: (ev: MouseEvent) => void
      declare private handleDomClick?: (ev: MouseEvent) => void

      public onInit(opts: DomMarkerOverlayOptions) {
        this.pos = opts.position
        this.contentNode = opts.content
        this.off = opts.offset ?? { x: 0, y: 0 }
        this.zIdx = opts.zIndex ?? 1
        this.clickCb = opts.onClick
      }

      public createDOM(): HTMLElement {
        const el = document.createElement('div')
        el.className = 'sparknest-qqmapgl-dom-marker'
        el.style.position = 'absolute'
        el.style.top = '0'
        el.style.left = '0'
        el.style.willChange = 'transform'
        el.style.cursor = 'pointer'
        el.style.zIndex = String(this.zIdx ?? 1)
        applyContent(el, this.contentNode)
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
        this.dom.style.transform = `translate3d(${Number(px.x ?? 0) + off.x}px, ${Number(px.y ?? 0) + off.y}px, 0)`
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

      public setContent(next: string | HTMLElement): void {
        this.contentNode = next
        if (this.dom) applyContent(this.dom, next)
        this.updateDOM()
      }

      public setZIndex(nextZ: number): void {
        this.zIdx = nextZ
        if (this.dom) this.dom.style.zIndex = String(nextZ)
      }
    }

    return new QqmapglDomMarker(options) as unknown as DomMarkerOverlayInstance
  }

  const dom = typeof document !== 'undefined' ? document.createElement('div') : undefined
  if (dom) {
    dom.className = 'sparknest-qqmapgl-dom-marker'
    applyContent(dom, options.content)
    if (options.onClick) dom.addEventListener('click', options.onClick)
  }
  return {
    dom,
    setMap(nextMap: any) {
      if (!nextMap && dom?.parentNode) dom.parentNode.removeChild(dom)
    },
    setPosition(nextPos: any) {
      options.position = nextPos
    },
    setContent(next: string | HTMLElement) {
      options.content = next
      if (dom) applyContent(dom, next)
    },
    setZIndex(nextZ: number) {
      options.zIndex = nextZ
      if (dom) dom.style.zIndex = String(nextZ)
    },
    destroy() {
      if (dom?.parentNode) dom.parentNode.removeChild(dom)
    },
  }
}
