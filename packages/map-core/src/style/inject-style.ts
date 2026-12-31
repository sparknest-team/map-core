/**
 * 按需在浏览器 `<head>` 中单次注入 `@sparknest/map-core` 内置浮层与统一地图控制器样式。
 * - 调用方无需手动引入任何 `.css` 文件；
 * - 自动继承宿主 CSP `nonce`；
 * - 内置 Light / Dark 两套毛玻璃皮肤，自动同步 Cedar (`--c-sys-*` / `data-c-theme`)、
 *   Maple (`--mp-sys-*` / `data-mp-theme`) 及宿主暗黑模式，同时支持通过 `--sparknest-map-control-*` 变量无损覆盖。
 */
const STYLE_ELEMENT_ID = 'sparknest-map-core-style'

const MAP_CORE_CSS = `
:where(.sparknest-map-wrapper) {
  position: relative;
}
.sparknest-map-wrapper--fullscreen {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 9999 !important;
}

@keyframes sparknest-map-control-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sparknest-map-control-shake {
  0%, 100% {
    transform: translateX(0);
  }
  20%, 60% {
    transform: translateX(-3px);
  }
  40%, 80% {
    transform: translateX(3px);
  }
}

.sparknest-map-controls {
  --_sn-bg: color-mix(in srgb, var(--c-sys-color-surface-overlay, var(--mp-sys-color-surface-overlay, #ffffff)) 86%, transparent);
  --_sn-color: var(--c-sys-color-content-primary, var(--mp-sys-color-content-primary, #1e293b));
  --_sn-border: color-mix(in srgb, var(--c-sys-color-border-default, var(--mp-sys-color-border-default, rgba(15, 23, 42, 0.14))) 80%, transparent);
  --_sn-border-width: var(--c-sys-border-width, var(--mp-sys-border-width, 1px));
  --_sn-radius: var(--c-sys-radius-pill, var(--mp-sys-radius-pill, 999px));
  --_sn-hover-bg: var(--c-sys-color-state-hover, var(--mp-sys-color-state-hover, rgba(15, 23, 42, 0.06)));
  --_sn-active: var(--c-sys-color-content-accent, var(--c-sys-color-accent, var(--mp-sys-color-content-accent, var(--mp-sys-color-accent, #0d9488))));
  --_sn-focus-ring: var(--c-sys-focus-ring-color, var(--mp-sys-focus-ring-color, var(--_sn-active)));
  --_sn-danger: var(--c-sys-color-content-danger, var(--c-sys-color-status-danger, var(--mp-sys-color-content-danger, var(--mp-sys-color-status-danger, #ef4444))));
  --_sn-shadow: var(--c-sys-shadow-md, var(--mp-sys-shadow-md, 0 6px 20px rgba(15, 23, 42, 0.1), 0 1px 3px rgba(15, 23, 42, 0.06)));

  position: absolute;
  inset: 0;
  z-index: var(--sparknest-map-control-z-index, 1100);
  pointer-events: none;
  box-sizing: border-box;
  font-family: var(--c-sys-font-family, var(--mp-sys-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", sans-serif));
  user-select: none;
  -webkit-user-select: none;
}

:where([cedar-theme="dark"], [data-c-theme="dark"], [maple-theme="dark"], [data-mp-theme="dark"], [data-theme="dark"], .dark)
  .sparknest-map-controls[data-theme="auto"] {
  --_sn-bg: color-mix(in srgb, var(--c-sys-color-surface-overlay, var(--mp-sys-color-surface-overlay, #182234)) 84%, transparent);
  --_sn-color: var(--c-sys-color-content-primary, var(--mp-sys-color-content-primary, #f1f5f9));
  --_sn-border: color-mix(in srgb, var(--c-sys-color-border-default, var(--mp-sys-color-border-default, rgba(255, 255, 255, 0.16))) 80%, transparent);
  --_sn-border-width: var(--c-sys-border-width, var(--mp-sys-border-width, 1px));
  --_sn-radius: var(--c-sys-radius-pill, var(--mp-sys-radius-pill, 999px));
  --_sn-hover-bg: var(--c-sys-color-state-hover, var(--mp-sys-color-state-hover, rgba(255, 255, 255, 0.1)));
  --_sn-active: var(--c-sys-color-content-accent, var(--c-sys-color-accent, var(--mp-sys-color-content-accent, var(--mp-sys-color-accent, #2dd4bf))));
  --_sn-focus-ring: var(--c-sys-focus-ring-color, var(--mp-sys-focus-ring-color, var(--_sn-active)));
  --_sn-danger: var(--c-sys-color-content-danger, var(--c-sys-color-status-danger, var(--mp-sys-color-content-danger, var(--mp-sys-color-status-danger, #f87171))));
  --_sn-shadow: var(--c-sys-shadow-md, var(--mp-sys-shadow-md, 0 8px 24px rgba(2, 6, 23, 0.48)));
}

:where([cedar-theme="light"], [data-c-theme="light"], [maple-theme="light"], [data-mp-theme="light"], [data-theme="light"], .light)
  .sparknest-map-controls[data-theme="auto"] {
  --_sn-bg: color-mix(in srgb, var(--c-sys-color-surface-overlay, var(--mp-sys-color-surface-overlay, #ffffff)) 86%, transparent);
  --_sn-color: var(--c-sys-color-content-primary, var(--mp-sys-color-content-primary, #1e293b));
  --_sn-border: color-mix(in srgb, var(--c-sys-color-border-default, var(--mp-sys-color-border-default, rgba(15, 23, 42, 0.14))) 80%, transparent);
  --_sn-border-width: var(--c-sys-border-width, var(--mp-sys-border-width, 1px));
  --_sn-radius: var(--c-sys-radius-pill, var(--mp-sys-radius-pill, 999px));
  --_sn-hover-bg: var(--c-sys-color-state-hover, var(--mp-sys-color-state-hover, rgba(15, 23, 42, 0.06)));
  --_sn-active: var(--c-sys-color-content-accent, var(--c-sys-color-accent, var(--mp-sys-color-content-accent, var(--mp-sys-color-accent, #0d9488))));
  --_sn-focus-ring: var(--c-sys-focus-ring-color, var(--mp-sys-focus-ring-color, var(--_sn-active)));
  --_sn-danger: var(--c-sys-color-content-danger, var(--c-sys-color-status-danger, var(--mp-sys-color-content-danger, var(--mp-sys-color-status-danger, #ef4444))));
  --_sn-shadow: var(--c-sys-shadow-md, var(--mp-sys-shadow-md, 0 6px 20px rgba(15, 23, 42, 0.1), 0 1px 3px rgba(15, 23, 42, 0.06)));
}

.sparknest-map-controls[data-theme="light"] {
  --_sn-bg: rgba(255, 255, 255, 0.86);
  --_sn-color: #1e293b;
  --_sn-border: rgba(15, 23, 42, 0.12);
  --_sn-border-width: 1px;
  --_sn-radius: 999px;
  --_sn-hover-bg: rgba(15, 23, 42, 0.06);
  --_sn-active: #0d9488;
  --_sn-focus-ring: rgba(13, 148, 136, 0.45);
  --_sn-danger: #ef4444;
  --_sn-shadow: 0 6px 20px rgba(15, 23, 42, 0.1), 0 1px 3px rgba(15, 23, 42, 0.06);
}

.sparknest-map-controls[data-theme="dark"] {
  --_sn-bg: rgba(24, 34, 52, 0.84);
  --_sn-color: #f1f5f9;
  --_sn-border: rgba(255, 255, 255, 0.16);
  --_sn-border-width: 1px;
  --_sn-radius: 999px;
  --_sn-hover-bg: rgba(255, 255, 255, 0.1);
  --_sn-active: #2dd4bf;
  --_sn-focus-ring: rgba(45, 212, 191, 0.45);
  --_sn-danger: #f87171;
  --_sn-shadow: 0 8px 24px rgba(2, 6, 23, 0.48);
}

.sparknest-map-control-slot {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: var(--sparknest-map-control-gap, 8px);
  pointer-events: none;
}
.sparknest-map-control-slot--top-left {
  top: var(--_sn-offset-y, 14px);
  left: var(--_sn-offset-x, 14px);
  align-items: flex-start;
}
.sparknest-map-control-slot--top-right {
  top: var(--_sn-offset-y, 14px);
  right: var(--_sn-offset-x, 14px);
  align-items: flex-end;
}
.sparknest-map-control-slot--bottom-left {
  bottom: var(--_sn-offset-bottom, 24px);
  left: var(--_sn-offset-x, 14px);
  align-items: flex-start;
}
.sparknest-map-control-slot--bottom-right {
  bottom: var(--_sn-offset-bottom, 24px);
  right: var(--_sn-offset-x, 14px);
  align-items: flex-end;
}

.sparknest-map-control-surface {
  pointer-events: auto;
  box-sizing: border-box;
  background-color: var(--sparknest-map-control-bg, var(--_sn-bg));
  color: var(--sparknest-map-control-color, var(--_sn-color));
  border: var(--sparknest-map-control-border-width, var(--_sn-border-width)) solid var(--sparknest-map-control-border-color, var(--_sn-border));
  border-radius: var(--sparknest-map-control-radius, var(--_sn-radius));
  box-shadow: var(--sparknest-map-control-shadow, var(--_sn-shadow));
  backdrop-filter: var(--sparknest-map-control-backdrop-filter, saturate(180%) blur(14px));
  -webkit-backdrop-filter: var(--sparknest-map-control-backdrop-filter, saturate(180%) blur(14px));
  overflow: hidden;
  transition:
    background-color 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease,
    transform 0.18s ease;
}

.sparknest-map-control-zoom {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
}

.sparknest-map-control-divider {
  width: calc(var(--sparknest-map-control-size, 36px) * 0.56);
  height: 1px;
  background-color: var(--sparknest-map-control-border-color, var(--_sn-border));
  flex-shrink: 0;
}

.sparknest-map-control-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--sparknest-map-control-size, 36px);
  height: var(--sparknest-map-control-size, 36px);
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  outline: none;
  appearance: none;
  transition: background-color 0.15s ease, color 0.15s ease, opacity 0.15s ease;
}

.sparknest-map-control-button:hover:not(:disabled) {
  background-color: var(--sparknest-map-control-hover-bg, var(--_sn-hover-bg));
  color: var(--sparknest-map-control-active-color, var(--_sn-active));
}

.sparknest-map-control-button:focus-visible {
  box-shadow: inset 0 0 0 2px var(--sparknest-map-control-focus-ring-color, var(--_sn-focus-ring));
}

.sparknest-map-control-button:disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.sparknest-map-control-button svg {
  width: var(--sparknest-map-control-icon-size, 16px);
  height: var(--sparknest-map-control-icon-size, 16px);
  pointer-events: none;
  flex-shrink: 0;
}

.sparknest-map-control-locate--busy .sparknest-map-control-button {
  cursor: wait;
  opacity: 1;
  color: var(--sparknest-map-control-active-color, var(--_sn-active));
}

.sparknest-map-control-locate--busy svg {
  animation: sparknest-map-control-spin 0.8s linear infinite;
}

.sparknest-map-control-locate--error {
  color: var(--sparknest-map-control-danger-color, var(--_sn-danger));
  border-color: var(--sparknest-map-control-danger-color, var(--_sn-danger));
  animation: sparknest-map-control-shake 0.36s ease-in-out;
}

.sparknest-map-control-scale {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 26px;
  padding: 0 11px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.sparknest-map-control-scale-bar {
  height: 6px;
  box-sizing: border-box;
  border-bottom: 2px solid currentColor;
  border-left: 2px solid currentColor;
  border-right: 2px solid currentColor;
  transition: width 0.2s ease;
}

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

export function ensureMapCoreStyle(explicitNonce?: string): void {
  if (typeof document === 'undefined' || !document.head) return
  if (document.getElementById(STYLE_ELEMENT_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ELEMENT_ID
  const nonce =
    explicitNonce ||
    (document.querySelector('script[nonce],style[nonce]') as HTMLElement | null)?.nonce ||
    ''
  if (nonce) style.nonce = nonce
  style.textContent = MAP_CORE_CSS
  document.head.appendChild(style)
}
