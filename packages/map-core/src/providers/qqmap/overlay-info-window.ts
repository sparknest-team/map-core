/**
 * 腾讯 2D V2 自定义浮层 InfoWindow（按需懒注入最小 CSS，支持 CSP nonce）。
 */
const STYLE_ID = 'sparknest-qqmap-infowindow-style'

const CSS = `
.sparknest-info-window {
  position: absolute;
  box-sizing: border-box;
  background: #ffffff;
  color: #1e293b;
  border-radius: 8px;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.14);
  z-index: 100;
}
.sparknest-info-window::after {
  content: '';
  position: absolute;
  width: 0;
  height: 0;
  border: 7px solid transparent;
}
.sparknest-info-window.BC::after {
  left: 50%;
  bottom: -14px;
  transform: translateX(-50%);
  border-top-color: #ffffff;
}
`

export function ensureQqmapInfoWindowStyle(nonce?: string): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  if (nonce) style.nonce = nonce
  style.textContent = CSS
  document.head.appendChild(style)
}

function updateDom(wrapper: HTMLDivElement, content: string | HTMLElement): void {
  if (typeof content === 'string') {
    wrapper.innerHTML = content
  } else {
    wrapper.replaceChildren(content)
  }
}

function applyOffset(that: any): void {
  if (!that.adapter?.position || !that.contentWrapper) return
  const proj = that.getProjection?.()
  const pixel = proj?.fromLatLngToDivPixel?.(that.adapter.position)
  if (!pixel) return
  const arrowH = 14
  let ox = 0
  let oy = 0
  if (that.adapter.arrowOrientation === 'BC') {
    ox = -that.contentWrapper.offsetWidth / 2
    oy = -that.contentWrapper.offsetHeight - arrowH
  } else if (that.adapter.arrowOrientation === 'BL') {
    oy = -that.contentWrapper.offsetHeight - arrowH
  }
  if (that.adapter.offset) {
    ox += that.adapter.offset.x
    oy += that.adapter.offset.y
  }
  that.contentWrapper.style.left = `${pixel.x + ox}px`
  that.contentWrapper.style.top = `${pixel.y + oy}px`
}

export function ensureOverlayInfoWindowCtor(ns: Record<string, any>, nonce?: string): any {
  ensureQqmapInfoWindowStyle(nonce)
  if (ns.OverlayInfoWindow) return ns.OverlayInfoWindow
  const Overlay = ns.Overlay ?? class {}
  const ctor = function (this: any, adapter: any) {
    this.adapter = adapter
  } as any
  ctor.prototype = new Overlay()
  ctor.prototype.constructor = ctor
  const protoMethods: Record<string, any> = {
    construct() {
      ensureQqmapInfoWindowStyle(nonce)
      this.adapter.arrowOrientation = this.adapter.arrowOrientation || 'BC'
      const wrapper = document.createElement('div')
      wrapper.className = `sparknest-info-window ${this.adapter.arrowOrientation}`
      updateDom(wrapper, this.adapter.content ?? '')
      if (!this.adapter.open) wrapper.style.display = 'none'
      this.contentWrapper = wrapper
      const panes = this.getPanes?.()
      panes?.overlayMouseTarget?.appendChild(wrapper)
      this.adapter.onInit?.()
    },
    draw() {
      if (this.contentWrapper) applyOffset(this)
    },
    setContent(content: string | HTMLElement) {
      this.adapter.content = content
      if (this.contentWrapper) {
        updateDom(this.contentWrapper, content)
        this.draw()
      }
    },
    setOffset(offset?: { x: number; y: number }) {
      this.adapter.offset = offset
      applyOffset(this)
    },
    setPosition(pos: any) {
      this.adapter.position = pos
      applyOffset(this)
    },
    open() {
      this.adapter.open = true
      if (this.contentWrapper) {
        this.contentWrapper.style.display = ''
        applyOffset(this)
      }
    },
    close() {
      this.adapter.open = false
      if (this.contentWrapper) {
        this.contentWrapper.style.display = 'none'
      }
    },
    destroy() {
      if (this.contentWrapper?.parentNode) {
        this.contentWrapper.parentNode.removeChild(this.contentWrapper)
      }
      this.contentWrapper = null
    },
  }
  Object.assign(ctor.prototype, protoMethods)
  ns.OverlayInfoWindow = ctor
  return ctor
}
