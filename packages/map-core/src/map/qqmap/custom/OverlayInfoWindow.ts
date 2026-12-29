import { ensureInfoWindowStyle } from '../../../style/inject-style'

function updateDom(contentWrapper: HTMLDivElement, content: any) {
  if (typeof content === 'string') {
    contentWrapper.innerHTML = content
  } else {
    if (contentWrapper.hasChildNodes() && contentWrapper.parentNode) {
      contentWrapper.parentNode.replaceChild(content, contentWrapper)
    } else {
      contentWrapper.appendChild(content)
    }
  }
}

function setOffset(that: any) {
  if (that.adapter.position) {
    const overlayProjection = that.getProjection()
    // 返回覆盖物容器的相对像素坐标
    const pixel = overlayProjection.fromLatLngToDivPixel(that.adapter.position)
    let offset = {
      width: 0,
      height: 0,
    }
    switch (that.adapter.arrowOrientation) {
      case 'LT':
        break
      case 'LC':
        break
      case 'BL':
        offset = {
          width: 0,
          height: -that.contentWrapper.offsetHeight - that.getArrowSize().height,
        }
        break
      case 'BC':
        offset = {
          width: -that.contentWrapper.offsetWidth / 2,
          height: -that.contentWrapper.offsetHeight - that.getArrowSize().height,
        }
        break
    }
    if (that.adapter.offset) {
      offset.width += that.adapter.offset.getWidth()
      offset.height += that.adapter.offset.getHeight()
    }
    const contentWrapperStyle = that.contentWrapper.style
    contentWrapperStyle.left = pixel.x + offset.width + 'px'
    contentWrapperStyle.top = pixel.y + offset.height + 'px'
  }
}

export function ensureOverlayInfoWindowCtor(ns: Record<string, any>): any {
  ensureInfoWindowStyle()
  if (ns.OverlayInfoWindow) return ns.OverlayInfoWindow
  const Overlay = ns.Overlay ?? class {}
  const ctor = function (this: any, adapter: any) {
    this.adapter = adapter
  } as any
  ctor.prototype = new Overlay()
  ctor.constructor = ctor
  Object.assign(ctor.prototype, OverlayInfoWindow)
  ns.OverlayInfoWindow = ctor
  return ctor
}

export const OverlayInfoWindow: any = {
  construct() {
    ensureInfoWindowStyle()
    this.adapter.arrowOrientation = this.adapter.arrowOrientation || 'BC'
    this.contentWrapper = document.createElement('div')
    const contentWrapper = this.contentWrapper
    this.contentWrapper.className = 'sparknest-info-window ' + this.adapter.arrowOrientation
    updateDom(this.contentWrapper, this.adapter.content)
    if (!this.adapter.open) {
      this.contentWrapper.style.display = 'none'
    }
    // 将contentWrapper添加到覆盖物层
    const panes = this.getPanes()
    // 设置panes的层级，overlayMouseTarget可接收点击事件
    panes.overlayMouseTarget.appendChild(contentWrapper)
    this.contentWrapper.onclick = null
    if (this.adapter.onInit) {
      this.adapter.onInit()
    }
  },
  draw() {
    if (this.contentWrapper) {
      setOffset(this)
    }
  },
  getArrowSize() {
    return {
      width: 14,
      height: 14,
    }
  },
  getArrowOrientation() {
    return this.adapter.arrowOrientation
  },
  setContent(content: string | HTMLElement) {
    this.adapter.content = content
    if (this.contentWrapper) {
      updateDom(this.contentWrapper, this.adapter.content)
      this.draw()
    }
  },
  getContent(): string | HTMLElement {
    return this.adapter.content
  },
  setOffset(offset: any) {
    this.adapter.offset = offset
    setOffset(this)
  },
  setPosition(lngLat: any) {
    this.adapter.position = lngLat
    setOffset(this)
  },
  getPosition() {
    return this.adapter.position
  },
  open() {
    this.adapter.open = true
    if (this.contentWrapper) {
      this.contentWrapper.style.display = ''
      setOffset(this)
    }
  },
  close() {
    this.adapter.open = false
    if (this.contentWrapper) {
      this.contentWrapper.style.display = 'none'
    }
  },
  destroy() {
    this.contentWrapper.onclick = null
    if (this.contentWrapper.parentNode) {
      this.contentWrapper.parentNode.removeChild(this.contentWrapper)
    }
    this.adapter = {}
    this.contentWrapper = null
  },
}
