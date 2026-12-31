import {
  DEFAULT_VENDOR_CRS,
  NATIVE_VENDOR_CRS,
  createMap,
  transform,
  type CoordinateSystem,
} from '@sparknest/map-core'
import { controls } from '@sparknest/map-core/controls'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const coordinateModesDemo: DemoDefinition = {
  id: 'coordinate-modes',
  title: '实例级坐标系与四端互转',
  subtitle: 'CoordCodec 实例级隔离 + DEFAULT_VENDOR_CRS / NATIVE_VENDOR_CRS + transform()',
  tags: ['coordinateType', 'DEFAULT_VENDOR_CRS', 'transform', '实例隔离'],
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

    const effectiveCrs: CoordinateSystem = env.coordinateType ?? DEFAULT_VENDOR_CRS[env.vendor]
    const nativeCrs: CoordinateSystem = NATIVE_VENDOR_CRS[env.vendor]
    const refWgs = { lng: 116.391275, lat: 39.906217 }
    const startCenter = transform(refWgs, 'wgs84', effectiveCrs)

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-desc">
          厂商 <code>${env.vendor}</code> 原生坐标系为 <code>${nativeCrs}</code>，默认对外 <code>${DEFAULT_VENDOR_CRS[env.vendor]}</code>，当前实例使用 <code>${effectiveCrs}</code>（严格实例级隔离，不修改任何全局状态）。
        </div>
      </div>
    `

    const map = await createMap({
      container: env.stageEl,
      provider,
      center: startCenter,
      zoom: 15,
      coordinateType: effectiveCrs,
      plugins: [controls()],
    })

    map.addMarker({ position: startCenter })

    env.log('坐标转换对照表', {
      vendor: map.vendor,
      nativeCrs,
      externalCrs: map.coordinateType,
      wgs84: refWgs,
      gcj02: transform(refWgs, 'wgs84', 'gcj02'),
      bd09: transform(refWgs, 'wgs84', 'bd09'),
    })

    return () => {
      map.destroy()
    }
  },
}
