/**
 * `@sparknest/map-core/controls` 控件插件中立样式（运行时按需单次注入，零外部 CSS 引入，支持 CSP nonce）。
 *
 * 彻底解除与上层组件库的 CSS 层级倒置：仅定义中立 `--sparknest-map-control-*` 变量，
 * 任何设计系统（Cedar / Maple / 自定义宿主）只需桥接这些变量即可无缝跟随主题。
 */
const STYLE_ELEMENT_ID = 'sparknest-map-controls-style'

const CONTROLS_CSS = `
:where(.sparknest-map-container) {
  position: relative;
}
.sparknest-map-container--fullscreen {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 9999 !important;
}

@keyframes sparknest-map-control-spin {
  to { transform: rotate(360deg); }
}
@keyframes sparknest-map-control-shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-3px); }
  40%, 80% { transform: translateX(3px); }
}

.sparknest-map-controls {
  --_mc-bg: var(--sparknest-map-control-bg, rgba(255, 255, 255, 0.88));
  --_mc-color: var(--sparknest-map-control-color, #1e293b);
  --_mc-border: var(--sparknest-map-control-border, rgba(15, 23, 42, 0.12));
  --_mc-border-width: var(--sparknest-map-control-border-width, 1px);
  --_mc-radius: var(--sparknest-map-control-radius, 999px);
  --_mc-hover-bg: var(--sparknest-map-control-hover-bg, rgba(15, 23, 42, 0.06));
  --_mc-accent: var(--sparknest-map-control-accent, #0d9488);
  --_mc-focus-ring: var(--sparknest-map-control-focus-ring, rgba(13, 148, 136, 0.45));
  --_mc-danger: var(--sparknest-map-control-danger, #ef4444);
  --_mc-shadow: var(--sparknest-map-control-shadow, 0 6px 20px rgba(15, 23, 42, 0.1), 0 1px 3px rgba(15, 23, 42, 0.06));

  position: absolute;
  inset: 0;
  z-index: var(--sparknest-map-control-z-index, 1100);
  pointer-events: none;
  box-sizing: border-box;
  font-family: var(--sparknest-map-control-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", sans-serif);
  user-select: none;
  -webkit-user-select: none;
}

@media (prefers-color-scheme: dark) {
  .sparknest-map-controls[data-theme="auto"] {
    --_mc-bg: var(--sparknest-map-control-bg, rgba(24, 34, 52, 0.86));
    --_mc-color: var(--sparknest-map-control-color, #f1f5f9);
    --_mc-border: var(--sparknest-map-control-border, rgba(255, 255, 255, 0.16));
    --_mc-hover-bg: var(--sparknest-map-control-hover-bg, rgba(255, 255, 255, 0.1));
    --_mc-accent: var(--sparknest-map-control-accent, #2dd4bf);
    --_mc-focus-ring: var(--sparknest-map-control-focus-ring, rgba(45, 212, 191, 0.45));
    --_mc-danger: var(--sparknest-map-control-danger, #f87171);
    --_mc-shadow: var(--sparknest-map-control-shadow, 0 8px 24px rgba(2, 6, 23, 0.48));
  }
}

:where([data-theme="dark"], .dark) .sparknest-map-controls[data-theme="auto"],
.sparknest-map-controls[data-theme="dark"] {
  --_mc-bg: var(--sparknest-map-control-bg, rgba(24, 34, 52, 0.86));
  --_mc-color: var(--sparknest-map-control-color, #f1f5f9);
  --_mc-border: var(--sparknest-map-control-border, rgba(255, 255, 255, 0.16));
  --_mc-hover-bg: var(--sparknest-map-control-hover-bg, rgba(255, 255, 255, 0.1));
  --_mc-accent: var(--sparknest-map-control-accent, #2dd4bf);
  --_mc-focus-ring: var(--sparknest-map-control-focus-ring, rgba(45, 212, 191, 0.45));
  --_mc-danger: var(--sparknest-map-control-danger, #f87171);
  --_mc-shadow: var(--sparknest-map-control-shadow, 0 8px 24px rgba(2, 6, 23, 0.48));
}

:where([data-theme="light"], .light) .sparknest-map-controls[data-theme="auto"],
.sparknest-map-controls[data-theme="light"] {
  --_mc-bg: var(--sparknest-map-control-bg, rgba(255, 255, 255, 0.88));
  --_mc-color: var(--sparknest-map-control-color, #1e293b);
  --_mc-border: var(--sparknest-map-control-border, rgba(15, 23, 42, 0.12));
  --_mc-hover-bg: var(--sparknest-map-control-hover-bg, rgba(15, 23, 42, 0.06));
  --_mc-accent: var(--sparknest-map-control-accent, #0d9488);
  --_mc-focus-ring: var(--sparknest-map-control-focus-ring, rgba(13, 148, 136, 0.45));
  --_mc-danger: var(--sparknest-map-control-danger, #ef4444);
  --_mc-shadow: var(--sparknest-map-control-shadow, 0 6px 20px rgba(15, 23, 42, 0.1), 0 1px 3px rgba(15, 23, 42, 0.06));
}

.sparknest-map-control-slot {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
}
.sparknest-map-control-slot[data-position="top-left"] { align-items: flex-start; }
.sparknest-map-control-slot[data-position="top-right"] { align-items: flex-end; }
.sparknest-map-control-slot[data-position="bottom-left"] { align-items: flex-start; }
.sparknest-map-control-slot[data-position="bottom-right"] { align-items: flex-end; }

.sparknest-map-control-surface {
  pointer-events: auto;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  background: var(--_mc-bg);
  color: var(--_mc-color);
  border: var(--_mc-border-width) solid var(--_mc-border);
  border-radius: var(--_mc-radius);
  box-shadow: var(--_mc-shadow);
  backdrop-filter: blur(12px) saturate(140%);
  -webkit-backdrop-filter: blur(12px) saturate(140%);
  overflow: hidden;
}

.sparknest-map-control-button {
  appearance: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, opacity 140ms ease;
}
.sparknest-map-control-button svg {
  width: 17px;
  height: 17px;
  display: block;
}
.sparknest-map-control-button:hover:not(:disabled) {
  background: var(--_mc-hover-bg);
}
.sparknest-map-control-button:focus-visible {
  outline: 2px solid var(--_mc-focus-ring);
  outline-offset: -2px;
}
.sparknest-map-control-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.sparknest-map-control-divider {
  width: 20px;
  height: 1px;
  background: var(--_mc-border);
}

.sparknest-map-control-locate[data-state="busy"] .sparknest-map-control-button {
  color: var(--_mc-accent);
}
.sparknest-map-control-locate[data-state="busy"] svg {
  animation: sparknest-map-control-spin 800ms linear infinite;
}
.sparknest-map-control-locate[data-state="error"] .sparknest-map-control-button {
  color: var(--_mc-danger);
  animation: sparknest-map-control-shake 320ms ease;
}

.sparknest-map-control-scale {
  padding: 4px 8px 5px;
  border-radius: 6px;
  gap: 2px;
}
.sparknest-map-control-scale-label {
  font-size: 11px;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.sparknest-map-control-scale-bar {
  height: 4px;
  border: 1px solid currentColor;
  border-top: 0;
  box-sizing: border-box;
  border-radius: 0 0 2px 2px;
}
`

export function ensureControlsStyle(nonce?: string): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ELEMENT_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ELEMENT_ID
  if (nonce) style.nonce = nonce
  style.textContent = CONTROLS_CSS
  document.head.appendChild(style)
}
