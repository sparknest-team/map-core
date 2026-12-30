import {
  DEFAULT_VENDOR_CRS,
  NATIVE_VENDOR_CRS,
  createMapContext,
  tools,
  type CoordinateSystem,
  type IMap,
} from '@sparknest/map-core'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

// 同一物理地标（北京天安门）在三种标准坐标系下的真实基准值
const TIANANMEN_BY_CRS: Record<CoordinateSystem, [number, number]> = {
  gcj02: [116.397428, 39.90923],
  wgs84: tools.gcj02ToWgs84([116.397428, 39.90923]),
  bd09: tools.gcj02ToBd09([116.397428, 39.90923]),
}

export const coordinateModesDemo: DemoDefinition = {
  id: 'coordinate-modes',
  title: '四端坐标系自由切换 (wgs84 / gcj02 / bd09)',
  subtitle: '验证 Google 默认 wgs84、高德/腾讯启用 bd09 模式、百度切换 gcj02 vs 原始 bd09 时的底层原生坐标对齐',
  tags: ['coordinateType', 'wgs84', 'gcj02', 'bd09', 'tools.transform'],
  async mount(env) {
    let activeMode: CoordinateSystem | undefined = env.coordinateType
    let map: IMap | undefined

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-desc">
          当前厂商 <code>${env.vendor}</code> 底层原生坐标系为 <code>${NATIVE_VENDOR_CRS[env.vendor]}</code>，SDK 默认对外坐标系为 <code>${DEFAULT_VENDOR_CRS[env.vendor]}</code>。点击下方按钮可在当前厂商上实时切换对外交互坐标系：
        </div>
        <div class="btn-row" id="demo-crs-tabs">
          <button data-crs="">厂商默认 (${DEFAULT_VENDOR_CRS[env.vendor]})</button>
          <button data-crs="gcj02">强制 gcj02</button>
          <button data-crs="bd09">强制 bd09（高德/腾讯同样支持）</button>
          <button data-crs="wgs84">强制 wgs84</button>
        </div>
      </div>
    `

    const mountWithCrs = async (crs?: CoordinateSystem) => {
      activeMode = crs
      env.controlsEl.querySelectorAll('#demo-crs-tabs button').forEach((btn) => {
        const val = (btn as HTMLElement).dataset.crs || undefined
        btn.classList.toggle('primary', val === activeMode)
      })

      map?.destroy()
      env.stageEl.innerHTML = ''

      if (!env.key) {
        renderMissingKeyNotice(env.stageEl, env.vendor)
        const effective = crs ?? DEFAULT_VENDOR_CRS[env.vendor]
        const input = TIANANMEN_BY_CRS[effective]
        env.log('离线坐标转换矩阵预览（未配置 Key 亦可计算）', {
          vendor: env.vendor,
          nativeCrs: NATIVE_VENDOR_CRS[env.vendor],
          configuredExternalCrs: effective,
          externalInput: input,
          convertedForVendorNative: tools.transform(
            input[0],
            input[1],
            effective,
            NATIVE_VENDOR_CRS[env.vendor],
          ),
        })
        return
      }

      const ctx = await createMapContext({
        vendor: env.vendor,
        apiKey: env.key,
        securityJsCode: env.vendor === 'amap' ? env.securityJsCode : undefined,
        language: env.vendor === 'google' ? env.language : undefined,
        coordinateType: crs,
      })

      const [inLng, inLat] = TIANANMEN_BY_CRS[ctx.coordinateType]
      const pt = new ctx.LngLat(inLng, inLat)
      map = new ctx.Map({ container: env.stageEl, center: pt, zoom: 16 })
      new ctx.Marker({ map, position: pt })

      const org = pt.getOrg()
      const nativeLng = typeof org.lng === 'function' ? org.lng() : (org.getLng?.() ?? org.lng)
      const nativeLat = typeof org.lat === 'function' ? org.lat() : (org.getLat?.() ?? org.lat)

      env.log(`坐标系实测 · ${ctx.vendor} (${ctx.coordinateType})`, {
        vendor: ctx.vendor,
        vendorNativeCrs: NATIVE_VENDOR_CRS[ctx.vendor],
        activeExternalCrs: ctx.coordinateType,
        passedExternalCoord: [Number(inLng.toFixed(6)), Number(inLat.toFixed(6))],
        underlyingNativeOrgCoord: [Number(nativeLng.toFixed(6)), Number(nativeLat.toFixed(6))],
        readBackFromMapGetCenter: [
          Number(map.getCenter().getLng().toFixed(6)),
          Number(map.getCenter().getLat().toFixed(6)),
        ],
      })
    }

    env.controlsEl.querySelectorAll('#demo-crs-tabs button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = (btn as HTMLElement).dataset.crs as CoordinateSystem | ''
        mountWithCrs(raw || undefined)
      })
    })

    await mountWithCrs(activeMode)

    return () => {
      map?.destroy()
    }
  },
}
