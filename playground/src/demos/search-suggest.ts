import { createMap, type PoiItem } from '@sparknest/map-core'
import { controls } from '@sparknest/map-core/controls'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const searchSuggestDemo: DemoDefinition = {
  id: 'search-suggest',
  title: 'Promise 检索与 POI 详情补全',
  subtitle: '无状态 map.search() + AbortSignal + Google Places (New) 不可变 resolvePoiDetail()',
  tags: ['search', 'resolvePoiDetail', 'Places API New', 'AbortSignal'],
  async mount(env) {
    if (!env.key) {
      renderMissingKeyNotice(env.stageEl, env.vendor)
      return () => {}
    }

    const provider = await loadBuiltinProvider(env.vendor, {
      apiKey: env.key,
      securityJsCode: env.vendor === 'amap' ? env.securityJsCode : undefined,
      serviceHost: env.vendor === 'amap' ? env.serviceHost : undefined,
      mapId: env.vendor === 'google' ? env.mapId : undefined,
      language: env.vendor === 'google' ? env.language : undefined,
    })

    const initCenter: [number, number] =
      env.vendor === 'google' ? [139.745433, 35.658581] : [121.473701, 31.230416]

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="btn-row" style="gap:8px;align-items:center;">
          <input id="search-kw" type="text" value="${env.vendor === 'google' ? 'Tokyo Tower' : '人民广场'}" placeholder="输入关键词..." style="padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;min-width:220px;" />
          <button id="search-go" class="primary">执行搜索</button>
        </div>
        <div id="search-results" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;"></div>
      </div>
    `

    const map = await createMap({
      container: env.stageEl,
      provider,
      center: initCenter,
      zoom: 14,
      coordinateType: env.coordinateType,
      plugins: [controls()],
    })

    const marker = map.addMarker({ position: initCenter })
    const resultsEl = env.controlsEl.querySelector('#search-results')!
    const kwInput = env.controlsEl.querySelector('#search-kw') as HTMLInputElement
    let ac: AbortController | undefined

    const selectPoi = async (item: PoiItem) => {
      try {
        const finalPoi = item.needsDetail ? await map.resolvePoiDetail(item) : item
        if (finalPoi.location) {
          map.setCamera({ center: finalPoi.location, zoom: 16 })
          marker.update({ position: finalPoi.location })
        }
        env.log('选中 POI 详情', finalPoi)
      } catch (err: any) {
        env.log('获取 POI 详情失败', { code: err?.code, message: err?.message })
      }
    }

    const doSearch = async () => {
      ac?.abort()
      ac = new AbortController()
      resultsEl.innerHTML = ''
      try {
        const resp = await map.search(kwInput.value, { pageSize: 6, signal: ac.signal })
        env.log('搜索结果 (SearchResponse)', resp)
        for (const item of resp.items) {
          const btn = document.createElement('button')
          btn.textContent = item.needsDetail ? `${item.name} (需拉详情)` : item.name
          btn.addEventListener('click', () => void selectPoi(item))
          resultsEl.appendChild(btn)
        }
      } catch (err: any) {
        env.log('搜索失败', { code: err?.code, message: err?.message })
      }
    }

    env.controlsEl.querySelector('#search-go')!.addEventListener('click', () => void doSearch())
    void doSearch()

    return () => {
      ac?.abort()
      map.destroy()
    }
  },
}
