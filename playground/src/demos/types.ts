import type { BuiltinVendorId, CoordinateSystem } from '@sparknest/map-core'

export interface DemoRuntimeEnv {
  vendor: BuiltinVendorId
  key: string
  securityJsCode?: string
  serviceHost?: string
  mapId?: string
  language?: string
  /** 用户在顶栏显式指定的坐标系；未指定时为 undefined（走各厂商默认：google=wgs84，其余=gcj02） */
  coordinateType?: CoordinateSystem
  /** 地图主画布容器 */
  stageEl: HTMLElement
  /** 场景交互控制面板容器 */
  controlsEl: HTMLElement
  /** 输出结构化 JSON 日志到右侧调试面板 */
  log: (title: string, payload: unknown) => void
  /** 读取任意厂商的有效 Key（供双厂商并存等场景使用） */
  getVendorKey: (vendor: BuiltinVendorId) => {
    key: string
    securityJsCode?: string
    serviceHost?: string
    mapId?: string
  }
}

export interface DemoDefinition {
  id: string
  title: string
  subtitle: string
  tags: string[]
  mount: (env: DemoRuntimeEnv) => Promise<() => void>
}

export function renderMissingKeyNotice(stageEl: HTMLElement, vendor: BuiltinVendorId): void {
  stageEl.innerHTML = `
    <div class="empty-stage">
      <div class="empty-card">
        <h4>当前厂商 <code>${vendor}</code> 尚未配置 JSAPI Key</h4>
        <p>请点击右上角 <b>「密钥与全局参数」</b> 填入对应厂商 Key（仅保存在本地浏览器 <code>localStorage</code>，或写入已忽略的 <code>playground/.env.development.local</code>）。</p>
      </div>
    </div>
  `
}
