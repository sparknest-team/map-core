import { createMap } from '@sparknest/map-core'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const multiVendorDemo: DemoDefinition = {
  id: 'multi-vendor',
  title: '多厂商同页并存与实例隔离',
  subtitle: '双实例并行渲染 + 独立 coordinateType + 独立生命周期',
  tags: ['multi-vendor', 'isolation', 'loadBuiltinProvider'],
  async mount(env) {
    const primaryKey = env.getVendorKey(env.vendor)
    if (!primaryKey.key) {
      renderMissingKeyNotice(env.stageEl, env.vendor)
      return () => {}
    }

    const secondaryVendor = env.vendor === 'amap' ? 'qqmap' : 'amap'
    const secondaryKey = env.getVendorKey(secondaryVendor)

    env.stageEl.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;height:100%;width:100%;">
        <div id="mv-left" style="width:100%;height:100%;border-radius:8px;overflow:hidden;"></div>
        <div id="mv-right" style="width:100%;height:100%;border-radius:8px;overflow:hidden;"></div>
      </div>
    `
    const leftEl = env.stageEl.querySelector('#mv-left') as HTMLElement
    const rightEl = env.stageEl.querySelector('#mv-right') as HTMLElement

    const pLeft = await loadBuiltinProvider(env.vendor, {
      apiKey: primaryKey.key,
      securityJsCode: env.vendor === 'amap' ? primaryKey.securityJsCode : undefined,
      serviceHost: env.vendor === 'amap' ? primaryKey.serviceHost : undefined,
      mapId: env.vendor === 'google' ? primaryKey.mapId : undefined,
    })

    const mapLeft = await createMap({
      container: leftEl,
      provider: pLeft,
      center: [121.473701, 31.230416],
      zoom: 14,
      coordinateType: 'gcj02',
    })

    let mapRight: Awaited<ReturnType<typeof createMap>> | undefined
    if (secondaryKey.key) {
      const pRight = await loadBuiltinProvider(secondaryVendor, {
        apiKey: secondaryKey.key,
        securityJsCode: secondaryVendor === 'amap' ? secondaryKey.securityJsCode : undefined,
        serviceHost: secondaryVendor === 'amap' ? secondaryKey.serviceHost : undefined,
      })
      mapRight = await createMap({
        container: rightEl,
        provider: pRight,
        center: [121.473701, 31.230416],
        zoom: 14,
        coordinateType: 'wgs84',
      })
    } else {
      rightEl.innerHTML = `<div class="empty-stage"><div class="empty-card">配置 <code>${secondaryVendor}</code> Key 即可体验同页双厂商并存</div></div>`
    }

    env.log('双实例隔离状态', {
      left: { vendor: mapLeft.vendor, coordinateType: mapLeft.coordinateType },
      right: mapRight ? { vendor: mapRight.vendor, coordinateType: mapRight.coordinateType } : null,
    })

    return () => {
      mapLeft.destroy()
      mapRight?.destroy()
    }
  },
}
