import { createMapContext, type IInfoWindow, type IMarker } from '@sparknest/map-core'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const searchSuggestDemo: DemoDefinition = {
  id: 'search-suggest',
  title: '关键词建议与惰性详情',
  subtitle: '200ms 输入防抖、空词防竞态取消、Google updatePlaceDetail() 详情补全与 InfoWindow 联动',
  tags: ['SearchService', 'PoiInfo', 'updatePlaceDetail', 'InfoWindow'],
  async mount(env) {
    if (!env.key) {
      renderMissingKeyNotice(env.stageEl, env.vendor)
      return () => {}
    }

    const ctx = await createMapContext({
      vendor: env.vendor,
      apiKey: env.key,
      securityJsCode: env.vendor === 'amap' ? env.securityJsCode : undefined,
      language: env.vendor === 'google' ? env.language : undefined,
      coordinateType: env.coordinateType,
    })

    const { Map, LngLat, Marker, InfoWindow, createSearchService } = ctx
    const center =
      env.vendor === 'google'
        ? new LngLat(139.745433, 35.658581)
        : new LngLat(121.473701, 31.230416)

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="input-row">
          <input id="demo-kw-input" placeholder="输入关键词（如：人民广场 / 东方明珠 / Tokyo Tower）..." />
          <button id="demo-kw-clear">清空</button>
        </div>
        <ul class="demo-poi-list" id="demo-poi-list"></ul>
      </div>
    `

    const map = new Map({ container: env.stageEl, center, zoom: 14 })
    let marker: IMarker | undefined
    let infoWin: IInfoWindow | undefined

    const kwInput = env.controlsEl.querySelector('#demo-kw-input') as HTMLInputElement
    const clearBtn = env.controlsEl.querySelector('#demo-kw-clear') as HTMLButtonElement
    const listEl = env.controlsEl.querySelector('#demo-poi-list') as HTMLUListElement

    const search = createSearchService({
      map,
      searchDebounceMs: 200,
      complete: (result, status) => {
        listEl.innerHTML = ''
        if (status !== 'success' || result.list.length === 0) {
          listEl.innerHTML = '<li class="muted">未检索到匹配候选点</li>'
          return
        }
        env.log(`检索返回 ${result.list.length} 条候选`, {
          vendor: ctx.vendor,
          coordinateType: ctx.coordinateType,
          sample: result.list.slice(0, 3),
        })
        for (const item of result.list) {
          const li = document.createElement('li')
          const coordText =
            typeof item.longitude === 'number' && typeof item.latitude === 'number'
              ? `${item.longitude.toFixed(5)}, ${item.latitude.toFixed(5)}`
              : '点击惰性拉取坐标'
          li.innerHTML = `<strong>${item.name}</strong><span>${item.address ?? ''} · <em>${coordText}</em></span>`
          li.addEventListener('click', async () => {
            if (typeof item.updatePlaceDetail === 'function') {
              await item.updatePlaceDetail()
            }
            if (typeof item.longitude === 'number' && typeof item.latitude === 'number') {
              const pt = new LngLat(item.longitude, item.latitude)
              map.setZoom(16)
              map.setCenter(pt)
              if (!marker) {
                marker = new Marker({ map, position: pt })
              } else {
                marker.setPosition(pt)
              }
              const html = `<div style="padding:6px 10px;font-size:12px;"><b>${item.name}</b><div style="color:#4e5969;margin-top:2px;">${item.address ?? ''}</div></div>`
              if (!infoWin) {
                infoWin = new InfoWindow({ map, position: pt, content: html })
              } else {
                infoWin.setPosition(pt)
                infoWin.setContent(html)
              }
              infoWin.open()
            }
            env.log('选中候选 POI 详情', item)
          })
          listEl.appendChild(li)
        }
      },
    })

    kwInput.addEventListener('input', () => {
      const q = kwInput.value.trim()
      if (!q) listEl.innerHTML = ''
      search.search(q)
    })

    clearBtn.addEventListener('click', () => {
      kwInput.value = ''
      listEl.innerHTML = ''
      search.search('') // 立即取消未决防抖请求
    })

    // 自动触发一次默认示例词方便直观预览
    const initKeyword = env.vendor === 'google' ? 'Tokyo Tower' : '人民广场'
    kwInput.value = initKeyword
    search.search(initKeyword)

    return () => {
      infoWin?.close()
      search.destroy?.()
      map.destroy()
    }
  },
}
