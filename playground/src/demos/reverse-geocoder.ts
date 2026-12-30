import { getChinaAreaOptions } from '@sparknest/area-data'
import {
  createAdcodeResolver,
  createEventBridge,
  createMapContext,
  type IMarker,
  type ISearchService,
  type MapClickEvent,
} from '@sparknest/map-core'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

type GeocoderDemoMode = 'raw-sdk' | 'area-resolver' | 'custom-handler'

const EXTREME_PRESETS = [
  { title: '北京天安门', tag: '直辖市 · 验证无重复前缀 & 110101', lng: 116.397428, lat: 39.90923 },
  { title: '上海人民广场', tag: '直辖市 · 对比腾讯/百度注入前后 adcode', lng: 121.473701, lat: 31.230416 },
  { title: '重庆奉节县', tag: '直辖市郊县 · 500236 adcode', lng: 109.4657, lat: 31.0199 },
  { title: '河南济源市政府', tag: '省直辖县级市 · city 空回退 & 419001', lng: 112.601919, lat: 35.067241 },
  { title: '湖北仙桃市', tag: '省直辖县级市 · 429004 adcode', lng: 113.453974, lat: 30.364953 },
  { title: '乌鲁木齐天山区', tag: '自治区 · 650102 adcode', lng: 87.6168, lat: 43.793 },
  { title: '香港中环', tag: '特别行政区 · 810101 adcode', lng: 114.15769, lat: 22.28552 },
  { title: '东京塔 (JP)', tag: '海外跨国 · ISO countryCode="JP"', lng: 139.745433, lat: 35.658581 },
  { title: '纽约时代广场 (US)', tag: '西半球负经度 · countryCode="US"', lng: -73.98513, lat: 40.758896 },
  { title: '太平洋公海', tag: '极端海域无数据 · 验证显式 reject', lng: 140.0, lat: 20.0 },
]

export const reverseGeocoderDemo: DemoDefinition = {
  id: 'reverse-geocoder',
  title: '逆地理解析与可插拔 adcode',
  subtitle: '10 组极端场景实测：对比纯客户端 JSAPI、外部注入 @sparknest/area-data (adcodeResolver) 与服务端 GIS handler',
  tags: ['geocoder.handler', 'adcodeResolver', '@sparknest/area-data', '极端场景'],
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

    const { Map, LngLat, Marker, createSearchService } = ctx
    const initPt =
      env.vendor === 'google'
        ? new LngLat(139.745433, 35.658581)
        : new LngLat(121.473701, 31.230416)
    const map = new Map({ container: env.stageEl, center: initPt, zoom: 14 })
    let marker: IMarker | undefined = new Marker({ map, position: initPt })
    let search: ISearchService | undefined
    let mode: GeocoderDemoMode = 'area-resolver'

    // 基于与自家组件库 Cascader 同构的 { value, label, children } 树创建外部解析器
    const fallbackResolver = createAdcodeResolver(getChinaAreaOptions())

    const rebuildSearch = () => {
      search?.destroy()
      search = createSearchService({
        map,
        geocoderDebounceMs: 120,
        geocoder:
          mode === 'custom-handler'
            ? {
                handler: async (lng, lat) => ({
                  name: `[服务端 GIS 网关示例] (${lng.toFixed(4)}, ${lat.toFixed(4)})`,
                  address: '生产环境推荐由企业服务端 GIS 接口统一输出实时权威 adcode 与地址',
                  country: '中国',
                  countryCode: 'CN',
                  province: '上海市',
                  city: '上海市',
                  adcode: '310101',
                }),
              }
            : mode === 'area-resolver'
              ? { adcodeResolver: fallbackResolver }
              : undefined,
      })
    }
    rebuildSearch()

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="btn-row" style="margin-bottom:8px;">
          <span style="font-size:12.5px;font-weight:600;">逆地理与 adcode 策略：</span>
          <select id="demo-geo-mode">
            <option value="area-resolver" selected>内置 JSAPI + 外部注入 adcodeResolver (@sparknest/area-data 兜底)</option>
            <option value="raw-sdk">纯内置 JSAPI 原生直出（零字典注入：腾讯 V2/百度无 adcode）</option>
            <option value="custom-handler">一级 geocoder.handler 接管（对接服务端 GIS 接口 · 生产推荐）</option>
          </select>
        </div>
        <div class="preset-grid" id="demo-preset-grid"></div>
      </div>
    `

    const probe = async (lng: number, lat: number, label: string) => {
      if (!search) return
      const pt = new LngLat(lng, lat)
      map.setCenter(pt)
      if (!marker) {
        marker = new Marker({ map, position: pt })
      } else {
        marker.setPosition(pt)
      }
      const t0 = performance.now()
      try {
        const result = await search.geocoder(lng, lat)
        env.log(`逆地理成功 · ${label}`, {
          vendor: ctx.vendor,
          coordinateType: ctx.coordinateType,
          mode,
          costMs: Math.round(performance.now() - t0),
          result,
        })
      } catch (err: any) {
        env.log(`逆地理异常捕获 · ${label}`, {
          vendor: ctx.vendor,
          mode,
          errorName: err?.name ?? 'Error',
          message: err?.message ?? String(err),
        })
      }
    }

    const grid = env.controlsEl.querySelector('#demo-preset-grid')!
    for (const item of EXTREME_PRESETS) {
      const btn = document.createElement('button')
      btn.className = 'preset-card'
      btn.innerHTML = `<strong>${item.title}</strong><small>${item.tag}</small>`
      btn.addEventListener('click', () => probe(item.lng, item.lat, item.title))
      grid.appendChild(btn)
    }

    const modeSelect = env.controlsEl.querySelector('#demo-geo-mode') as HTMLSelectElement
    modeSelect.addEventListener('change', () => {
      mode = modeSelect.value as GeocoderDemoMode
      rebuildSearch()
      const c = map.getCenter()
      probe(c.getLng(), c.getLat(), `切换策略 -> ${mode}`)
    })

    const bridge = createEventBridge(map)
    bridge.subscribe<MapClickEvent>('click', (e) => {
      probe(e.lng, e.lat, '地图点击拾取')
    })

    await probe(initPt.getLng(), initPt.getLat(), '初始位置')

    return () => {
      bridge.destroy()
      search?.destroy()
      map.destroy()
    }
  },
}
