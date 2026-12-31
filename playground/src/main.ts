import './style.css'
import {
  DEFAULT_VENDOR_CRS,
  VERSION,
  getAllSdkStates,
  onSdkStatusChange,
  type BuiltinVendorId,
  type CoordinateSystem,
} from '@sparknest/map-core'
import { DEMO_ENTRIES, DOC_ENTRIES, type DemoEntry, type DocEntry } from './registry'
import { renderMarkdown } from './utils/markdown'

const STORAGE_KEY = 'sparknest:map-core-site-v2'

const ENV_KEYS: Record<BuiltinVendorId, string> = {
  amap: (import.meta.env.VITE_MAP_AMAP_KEY ?? '').trim(),
  qqmap: (import.meta.env.VITE_MAP_QQMAP_KEY ?? '').trim(),
  qqmapgl: (import.meta.env.VITE_MAP_QQMAPGL_KEY ?? import.meta.env.VITE_MAP_QQMAP_KEY ?? '').trim(),
  google: (import.meta.env.VITE_MAP_GOOGLE_KEY ?? '').trim(),
  bmapgl: (import.meta.env.VITE_MAP_BMAPGL_KEY ?? '').trim(),
}
const ENV_AMAP_SEC = (import.meta.env.VITE_MAP_AMAP_SECURITY_JS_CODE ?? '').trim()

interface SitePrefs {
  vendor?: BuiltinVendorId
  coordinateType?: CoordinateSystem | ''
  googleLang?: string
  keys?: Partial<Record<BuiltinVendorId, string>>
  amapSec?: string
}

function loadPrefs(): SitePrefs {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function savePrefs(prefs: SitePrefs): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
}

const prefs = loadPrefs()
let activeVendor: BuiltinVendorId = prefs.vendor ?? 'amap'
let activeCrs: CoordinateSystem | undefined = (prefs.coordinateType as CoordinateSystem) || undefined
let activeCleanup: (() => void) | undefined
let mountToken = 0

document.getElementById('sdk-ver')!.textContent = `v${VERSION}`
const statusPill = document.getElementById('sdk-status-pill')!
const crsSelect = document.getElementById('global-crs-select') as HTMLSelectElement
const keyDrawer = document.getElementById('key-drawer')!
const sidebarEl = document.getElementById('sidebar-nav')!
const outletEl = document.getElementById('main-outlet')!

function getEffectiveVendorKey(v: BuiltinVendorId): { key: string; fromEnv: boolean; securityJsCode?: string } {
  const localKey =
    (prefs.keys?.[v] ?? '').trim() ||
    (v === 'qqmapgl' ? (prefs.keys?.qqmap ?? '').trim() : '')
  const key = localKey || ENV_KEYS[v] || ''
  const fromEnv = !localKey && Boolean(ENV_KEYS[v])
  const sec = (prefs.amapSec ?? '').trim() || ENV_AMAP_SEC || undefined
  return { key, fromEnv, securityJsCode: v === 'amap' ? sec : undefined }
}

function updateStatusBadge(): void {
  const states = getAllSdkStates()
  const current = states[activeVendor]
  const effectiveCrs = activeCrs ?? DEFAULT_VENDOR_CRS[activeVendor]
  const keyInfo = getEffectiveVendorKey(activeVendor)
  if (!keyInfo.key) {
    statusPill.className = 'status-pill warn'
    statusPill.textContent = `${activeVendor}: 未配置 Key (${effectiveCrs})`
    return
  }
  if (current?.status === 'loaded') {
    statusPill.className = 'status-pill ok'
    statusPill.textContent = `${activeVendor} 已加载 · CRS=${effectiveCrs}`
  } else if (current?.status === 'failed') {
    statusPill.className = 'status-pill warn'
    statusPill.textContent = `${activeVendor} 加载失败`
  } else {
    statusPill.className = 'status-pill'
    statusPill.textContent = `${activeVendor} Key就绪 (${keyInfo.fromEnv ? 'env.local' : 'local'}) · CRS=${effectiveCrs}`
  }
}

onSdkStatusChange(() => updateStatusBadge())

function syncKeyDrawerUI(): void {
  const vendors: BuiltinVendorId[] = ['amap', 'qqmap', 'qqmapgl', 'google', 'bmapgl']
  for (const v of vendors) {
    const inp = document.getElementById(`inp-key-${v}`) as HTMLInputElement | null
    const lbl = document.getElementById(`lbl-${v}`)
    if (!inp || !lbl) continue
    inp.value = prefs.keys?.[v] ?? ''
    if (ENV_KEYS[v]) {
      inp.placeholder = `已读 .env.local (${ENV_KEYS[v].slice(0, 4)}****) — 输入可覆盖`
      lbl.textContent = `${v.toUpperCase()} Key (本地已配置)`
    }
  }
  const secInp = document.getElementById('inp-sec-amap') as HTMLInputElement
  secInp.value = prefs.amapSec ?? ''
  if (ENV_AMAP_SEC) {
    secInp.placeholder = `已读 .env.local (${ENV_AMAP_SEC.slice(0, 4)}****)`
  }
  const langSel = document.getElementById('inp-lang-google') as HTMLSelectElement
  langSel.value = prefs.googleLang ?? 'zh-CN'

  document.querySelectorAll('#global-vendor-seg button').forEach((btn) => {
    const v = (btn as HTMLElement).dataset.vendor
    btn.classList.toggle('active', v === activeVendor)
  })
  crsSelect.value = activeCrs ?? ''
  updateStatusBadge()
}

function bindCopyButtons(root: HTMLElement): void {
  root.querySelectorAll<HTMLButtonElement>('.copy-code-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const raw = decodeURIComponent(btn.dataset.copy ?? '')
      await navigator.clipboard?.writeText(raw)
      const prev = btn.textContent
      btn.textContent = '已复制 ✓'
      setTimeout(() => {
        btn.textContent = prev
      }, 1400)
    })
  })
}

function parseRoute(): { kind: 'doc'; entry: DocEntry } | { kind: 'demo'; entry: DemoEntry } {
  const hash = window.location.hash.replace(/^#\/?/, '')
  if (hash.startsWith('demo/')) {
    const id = hash.slice(5)
    const found = DEMO_ENTRIES.find((d) => d.definition.id === id)
    if (found) return { kind: 'demo', entry: found }
  }
  if (hash.startsWith('doc/')) {
    const slug = hash.slice(4)
    const found = DOC_ENTRIES.find((d) => d.slug === slug)
    if (found) return { kind: 'doc', entry: found }
  }
  return { kind: 'doc', entry: DOC_ENTRIES[0] }
}

function renderSidebar(activeRoute: ReturnType<typeof parseRoute>): void {
  const docItems = DOC_ENTRIES.map((d) => {
    const isActive = activeRoute.kind === 'doc' && activeRoute.entry.slug === d.slug
    return `
      <button class="nav-item ${isActive ? 'active' : ''}" data-nav="doc/${d.slug}">
        <span>${d.title}</span>
        ${d.badge ? `<span class="nav-badge">${d.badge}</span>` : ''}
      </button>
    `
  }).join('')

  const demoItems = DEMO_ENTRIES.map((d) => {
    const isActive =
      activeRoute.kind === 'demo' && activeRoute.entry.definition.id === d.definition.id
    return `
      <button class="nav-item ${isActive ? 'active' : ''}" data-nav="demo/${d.definition.id}">
        <span>${d.definition.title}</span>
      </button>
    `
  }).join('')

  sidebarEl.innerHTML = `
    <div class="nav-group">
      <div class="nav-group-title">指南与 API 文档</div>
      ${docItems}
    </div>
    <div class="nav-group">
      <div class="nav-group-title">可运行 TS 场景示例 (${DEMO_ENTRIES.length})</div>
      ${demoItems}
    </div>
  `

  sidebarEl.querySelectorAll<HTMLButtonElement>('button[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.location.hash = `#${btn.dataset.nav}`
    })
  })
}

function renderDocPage(entry: DocEntry): void {
  outletEl.innerHTML = `
    <div class="doc-container">
      <article class="doc-card">
        ${renderMarkdown(entry.markdown)}
      </article>
    </div>
  `
  outletEl.scrollTop = 0
  bindCopyButtons(outletEl)
}

async function renderDemoPage(entry: DemoEntry): Promise<void> {
  const token = ++mountToken
  const def = entry.definition
  outletEl.innerHTML = `
    <div class="demo-shell">
      <div class="demo-header">
        <div class="demo-title-box">
          <h2>${def.title}</h2>
          <p>${def.subtitle}</p>
          <div class="demo-tags">
            ${def.tags.map((t) => `<span class="demo-tag">${t}</span>`).join('')}
          </div>
        </div>
        <div class="view-tabs">
          <button id="tab-preview-btn" class="primary">实时交互预览</button>
          <button id="tab-code-btn">查看 TS 源码 (${entry.fileName})</button>
        </div>
      </div>
      <div class="demo-workspace">
        <div class="demo-main-col">
          <div class="demo-controls" id="demo-controls"></div>
          <div class="demo-stage" id="demo-stage"></div>
          <div class="demo-source-pane" id="demo-source-pane">
            ${renderMarkdown(`\`\`\`ts\n${entry.sourceCode.trim()}\n\`\`\``)}
          </div>
        </div>
        <aside class="demo-log-col">
          <div class="log-header">
            <span>实时输出与结构化日志</span>
            <button id="clear-log-btn">清空</button>
          </div>
          <div class="log-list" id="demo-log-list"></div>
        </aside>
      </div>
    </div>
  `

  bindCopyButtons(outletEl)

  const stageEl = document.getElementById('demo-stage')!
  const controlsEl = document.getElementById('demo-controls')!
  const sourcePane = document.getElementById('demo-source-pane')!
  const logList = document.getElementById('demo-log-list')!
  const tabPreview = document.getElementById('tab-preview-btn')!
  const tabCode = document.getElementById('tab-code-btn')!

  tabPreview.addEventListener('click', () => {
    tabPreview.classList.add('primary')
    tabCode.classList.remove('primary')
    stageEl.style.display = 'block'
    controlsEl.style.display = 'block'
    sourcePane.style.display = 'none'
  })

  tabCode.addEventListener('click', () => {
    tabCode.classList.add('primary')
    tabPreview.classList.remove('primary')
    stageEl.style.display = 'none'
    controlsEl.style.display = 'none'
    sourcePane.style.display = 'block'
  })

  document.getElementById('clear-log-btn')!.addEventListener('click', () => {
    logList.innerHTML = ''
  })

  const appendLog = (title: string, payload: unknown) => {
    const item = document.createElement('div')
    item.className = 'log-entry'
    const time = new Date().toLocaleTimeString('zh-CN', { hour12: false })
    item.innerHTML = `<div class="log-entry-title">[${time}] ${title}</div><pre></pre>`
    item.querySelector('pre')!.textContent = JSON.stringify(payload, null, 2)
    logList.prepend(item)
  }

  const keyInfo = getEffectiveVendorKey(activeVendor)
  try {
    const cleanup = await def.mount({
      vendor: activeVendor,
      key: keyInfo.key,
      securityJsCode: keyInfo.securityJsCode,
      language: prefs.googleLang ?? 'zh-CN',
      coordinateType: activeCrs,
      stageEl,
      controlsEl,
      log: appendLog,
      getVendorKey: (v) => {
        const info = getEffectiveVendorKey(v)
        return { key: info.key, securityJsCode: info.securityJsCode }
      },
    })
    if (token !== mountToken) {
      cleanup()
      return
    }
    activeCleanup = cleanup
    updateStatusBadge()
  } catch (err: any) {
    appendLog('场景挂载失败', {
      vendor: activeVendor,
      errorName: err?.name ?? 'Error',
      message: err?.message ?? String(err),
    })
    updateStatusBadge()
  }
}

async function renderCurrentRoute(): Promise<void> {
  activeCleanup?.()
  activeCleanup = undefined
  const route = parseRoute()
  renderSidebar(route)
  if (route.kind === 'doc') {
    renderDocPage(route.entry)
  } else {
    await renderDemoPage(route.entry)
  }
}

// Topbar bindings
document.querySelectorAll<HTMLButtonElement>('#global-vendor-seg button').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeVendor = btn.dataset.vendor as BuiltinVendorId
    prefs.vendor = activeVendor
    savePrefs(prefs)
    syncKeyDrawerUI()
    if (parseRoute().kind === 'demo') {
      renderCurrentRoute()
    }
  })
})

crsSelect.addEventListener('change', () => {
  activeCrs = (crsSelect.value as CoordinateSystem) || undefined
  prefs.coordinateType = crsSelect.value as CoordinateSystem | ''
  savePrefs(prefs)
  updateStatusBadge()
  if (parseRoute().kind === 'demo') {
    renderCurrentRoute()
  }
})

document.getElementById('toggle-keys-btn')!.addEventListener('click', () => {
  keyDrawer.classList.toggle('open')
})

document.getElementById('save-keys-btn')!.addEventListener('click', () => {
  const vendors: BuiltinVendorId[] = ['amap', 'qqmap', 'qqmapgl', 'google', 'bmapgl']
  const nextKeys: Partial<Record<BuiltinVendorId, string>> = {}
  for (const v of vendors) {
    const el = document.getElementById(`inp-key-${v}`) as HTMLInputElement | null
    const val = el?.value.trim() ?? ''
    if (val) nextKeys[v] = val
  }
  prefs.keys = nextKeys
  prefs.amapSec =
    (document.getElementById('inp-sec-amap') as HTMLInputElement).value.trim() || undefined
  prefs.googleLang = (document.getElementById('inp-lang-google') as HTMLSelectElement).value
  savePrefs(prefs)
  window.location.reload()
})

window.addEventListener('hashchange', () => {
  renderCurrentRoute()
})

syncKeyDrawerUI()
renderCurrentRoute()
