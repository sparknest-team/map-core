import { createMap, offsetLngLat } from '@sparknest/map-core'
import { controls } from '@sparknest/map-core/controls'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const basicMapDemo: DemoDefinition = {
  id: 'basic-map',
  title: '基础地图与原生事件',
  subtitle: 'createMap + 纯值对象坐标 + source 交互来源判定 + Controls 插件',
  tags: ['createMap', 'controls', 'InteractionSource', 'project'],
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
      env.vendor === 'google' ? [139.745433, 35.658581] : [116.397428, 39.90923]

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-desc">
          当前驱动：<code>vendor="${provider.vendor}"</code> · 对外坐标系：<code>${env.coordinateType ?? provider.defaultCrs}</code>。
          点击地图或拖动视口可验证 <code>source: 'user' | 'programmatic'</code> 与 <code>project / unproject</code>。
        </div>
        <div class="btn-row">
          <button data-act="zoom-in">放大 ZoomIn</button>
          <button data-act="zoom-out">缩小 ZoomOut</button>
          <button data-act="pan-offset">向东北平移 500m</button>
          <button data-act="reset">重置初始中心</button>
        </div>
      </div>
    `

    const map = await createMap({
      container: env.stageEl,
      provider,
      center: initCenter,
      zoom: 14,
      coordinateType: env.coordinateType,
      plugins: [controls({ locate: true, zoom: true, scale: true, fullscreen: true })],
    })

    const marker = map.addMarker({ position: initCenter })

    map.on('click', (e) => {
      marker.update({ position: e.location })
      let pixelInfo: unknown = null
      try {
        const px = map.project(e.location)
        const roundtrip = map.unproject(px)
        pixelInfo = {
          pixel: { x: Math.round(px.x), y: Math.round(px.y) },
          roundtrip: [Number(roundtrip.lng.toFixed(6)), Number(roundtrip.lat.toFixed(6))],
        }
      } catch (err: any) {
        pixelInfo = err?.message
      }
      env.log('地图点击事件 (click)', {
        vendor: map.vendor,
        coordinateType: map.coordinateType,
        lng: Number(e.lng.toFixed(6)),
        lat: Number(e.lat.toFixed(6)),
        pixelConversion: pixelInfo,
      })
    })

    map.on('moveEnd', (e) => {
      env.log('视口移动结束 (moveEnd)', {
        source: e.source,
        center: [Number(e.center.lng.toFixed(6)), Number(e.center.lat.toFixed(6))],
        zoom: e.zoom,
      })
    })

    map.on('zoomEnd', (e) => {
      env.log('缩放变更 (zoomEnd)', { zoom: e.zoom, source: e.source })
    })

    env.controlsEl.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = (btn as HTMLElement).dataset.act
        const cam = map.getCamera()
        if (act === 'zoom-in') map.setCamera({ center: cam.center, zoom: cam.zoom + 1 })
        if (act === 'zoom-out') map.setCamera({ center: cam.center, zoom: Math.max(3, cam.zoom - 1) })
        if (act === 'pan-offset') {
          const next = offsetLngLat(cam.center, 350, 350)
          map.setCamera({ center: next })
          marker.update({ position: next })
        }
        if (act === 'reset') {
          map.setCamera({ center: initCenter, zoom: 14 })
          marker.update({ position: initCenter })
        }
      })
    })

    env.log('基础地图挂载就绪', {
      vendor: map.vendor,
      coordinateType: map.coordinateType,
      capabilities: map.capabilities,
      camera: map.getCamera(),
    })

    return () => {
      map.destroy()
    }
  },
}
