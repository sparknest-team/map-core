import { createEventBridge, createMapContext, type MapClickEvent } from '@sparknest/map-core'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const basicMapDemo: DemoDefinition = {
  id: 'basic-map',
  title: '基础地图与标准事件',
  subtitle: '解构 createMapContext、视角缩放平移、MapClickEvent 与标准像素坐标互转',
  tags: ['createMapContext', 'MapClickEvent', 'fromLngLatToPixel'],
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

    const { Map, LngLat, Marker } = ctx
    const defaultCoord =
      env.vendor === 'google' ? [139.745433, 35.658581] : [116.397428, 39.90923]
    const initCenter = new LngLat(defaultCoord[0], defaultCoord[1])

    // 先渲染顶部控制栏使舞台容器高度定型，再实例化 WebGL / 2D 地图，避免初始化视口尺寸偏差
    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-desc">
          当前上下文：<code>vendor="${ctx.vendor}"</code> · 对外坐标系：<code>${ctx.coordinateType}</code>。点击地图任意位置可验证统一 <code>MapClickEvent</code> 与 <code>fromLngLatToPixel</code>。
        </div>
        <div class="btn-row">
          <button data-act="zoom-in">放大 ZoomIn</button>
          <button data-act="zoom-out">缩小 ZoomOut</button>
          <button data-act="pan-offset">向东北平移 500m</button>
          <button data-act="reset">重置初始中心</button>
        </div>
      </div>
    `

    const map = new Map({
      container: env.stageEl,
      center: initCenter,
      zoom: 14,
      zoomEnable: true,
      dragEnable: true,
    })
    const marker = new Marker({ map, position: initCenter })

    const bridge = createEventBridge(map)
    bridge.subscribe<MapClickEvent>('click', (e) => {
      marker.setPosition(e.lngLat)
      let pixelInfo: unknown = null
      try {
        const px = map.fromLngLatToPixel(e.lngLat)
        const roundtrip = map.fromPixelToLngLat(px)
        pixelInfo = {
          pixel: { x: Math.round(px.getX()), y: Math.round(px.getY()) },
          roundtripLngLat: [
            Number(roundtrip.getLng().toFixed(6)),
            Number(roundtrip.getLat().toFixed(6)),
          ],
        }
      } catch (err: any) {
        pixelInfo = err?.message
      }
      env.log('地图点击事件 (MapClickEvent)', {
        vendor: ctx.vendor,
        coordinateType: ctx.coordinateType,
        lng: Number(e.lng.toFixed(6)),
        lat: Number(e.lat.toFixed(6)),
        pixelConversion: pixelInfo,
      })
    })

    bridge.subscribe('zoomEnd', (e) => {
      env.log('缩放变更 (zoomEnd)', { zoom: e?.zoom ?? map.getZoom() })
    })

    env.controlsEl.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = (btn as HTMLElement).dataset.act
        if (act === 'zoom-in') map.setZoom(map.getZoom() + 1)
        if (act === 'zoom-out') map.setZoom(Math.max(3, map.getZoom() - 1))
        if (act === 'pan-offset') {
          const next = map.getCenter().offset(350, 350)
          map.setCenter(next)
          marker.setPosition(next)
          env.log('视野向东北偏移', {
            center: [Number(next.getLng().toFixed(6)), Number(next.getLat().toFixed(6))],
          })
        }
        if (act === 'reset') {
          map.setZoom(14)
          map.setCenter(initCenter)
          marker.setPosition(initCenter)
        }
      })
    })

    env.log('基础地图挂载就绪', {
      vendor: ctx.vendor,
      coordinateType: ctx.coordinateType,
      center: [initCenter.getLng(), initCenter.getLat()],
      zoom: map.getZoom(),
    })

    return () => {
      bridge.destroy()
      map.destroy()
    }
  },
}
