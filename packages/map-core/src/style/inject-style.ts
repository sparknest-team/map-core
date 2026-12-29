/**
 * 按需在浏览器 `<head>` 中单次注入腾讯地图自定义浮层（OverlayInfoWindow）样式。
 * 使调用方无需额外引入任何 `.css` 文件，支持自动继承页面 CSP nonce。
 */
const STYLE_ELEMENT_ID = 'sparknest-map-core-style'

const OVERLAY_INFO_WINDOW_CSS = `
.sparknest-info-window {
  position: absolute;
  background: #fff;
  overflow: visible;
  z-index: 99;
  box-shadow: 0 2px 6px #828282;
}
.sparknest-info-window.BC::before {
  content: '';
  position: absolute;
  bottom: -14px;
  left: 50%;
  margin-left: -7px;
  border-left: 7px solid transparent;
  border-right: 7px solid transparent;
  border-top: 14px solid #b7b7b7;
}
.sparknest-info-window.BC::after {
  content: '';
  position: absolute;
  bottom: -12px;
  left: 50%;
  margin-left: -6px;
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-top: 12px solid #fff;
}
.sparknest-info-window.BL::before {
  content: '';
  position: absolute;
  bottom: -14px;
  left: -1px;
  border-width: 14px 14px 0 0;
  border-color: #b7b7b7 transparent;
  border-style: solid;
}
.sparknest-info-window.BL::after {
  content: '';
  position: absolute;
  bottom: -12px;
  left: 0;
  border-width: 12px 12px 0 0;
  border-color: #fff transparent;
  border-style: solid;
}
`.trim()

export function ensureInfoWindowStyle(explicitNonce?: string): void {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(STYLE_ELEMENT_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ELEMENT_ID
  const nonce =
    explicitNonce ||
    (document.querySelector('script[nonce],style[nonce]') as HTMLElement | null)?.nonce ||
    ''
  if (nonce) style.nonce = nonce
  style.textContent = OVERLAY_INFO_WINDOW_CSS
  document.head.appendChild(style)
}
