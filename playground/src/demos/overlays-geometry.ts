import {
  animateMarker,
  boundsContains,
  computeDistance,
  createBounds,
  createMap,
  extendBounds,
  offsetLngLat,
  type CircleHandle,
  type InfoWindowHandle,
  type MarkerAnimationHandle,
  type PolygonHandle,
} from '@sparknest/map-core'
import { controls } from '@sparknest/map-core/controls'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const overlaysGeometryDemo: DemoDefinition = {
  id: 'overlays-geometry',
  title: '覆盖物、圆与统一轨迹动画',
  subtitle: 'Marker / Polyline / Polygon / Circle / InfoWindow + animateMarker 球面插值动画',
  tags: ['Marker', 'Circle', 'Polygon', 'InfoWindow', 'animateMarker'],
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

    const origin =
      env.vendor === 'google'
        ? { lng: 139.745433, lat: 35.658581 }
        : { lng: 121.473701, lat: 31.230416 }

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="btn-row">
          <button id="demo-draw-btn" class="primary">重绘全套覆盖物</button>
          <button id="demo-animate-btn">播放统一轨迹动画</button>
          <button id="demo-toggle-poly">切换 Polygon 显隐</button>
          <button id="demo-fit-bounds">fitBounds 自适应</button>
          <button id="demo-clear-map">clearOverlays</button>
        </div>
      </div>
    `

    const map = await createMap({
      container: env.stageEl,
      provider,
      center: origin,
      zoom: 15,
      coordinateType: env.coordinateType,
      plugins: [controls()],
    })

    let polygonVisible = true
    let activePolygon: PolygonHandle | undefined
    let activeCircle: CircleHandle | undefined
    let activeInfo: InfoWindowHandle | undefined
    let activeAnim: MarkerAnimationHandle | undefined

    const drawSuite = () => {
      activeAnim?.stop()
      map.clearOverlays()
      const c = map.getCamera().center
      const pEast = offsetLngLat(c, 450, 0)
      const pNorthEast = offsetLngLat(c, 450, 360)
      const pNorth = offsetLngLat(c, 0, 360)

      const runner = map.addMarker({
        position: c,
        onClick: (e) => env.log('起点 Marker 点击', { lng: e.lng, lat: e.lat }),
      })
      map.addMarker({
        position: pNorthEast,
        onClick: (e) => env.log('对角点 Marker 点击', { lng: e.lng, lat: e.lat }),
      })

      map.addPolyline({
        path: [c, pEast, pNorthEast],
        strokeColor: '#165dff',
        strokeWeight: 4,
        strokeOpacity: 0.9,
      })

      activePolygon = map.addPolygon({
        path: [c, pEast, pNorthEast, pNorth],
        strokeColor: '#00b42a',
        strokeWeight: 2,
        strokeOpacity: 0.85,
        fillColor: '#00b42a',
        fillOpacity: 0.18,
      })

      activeCircle = map.addCircle({
        center: pEast,
        radius: 180,
        strokeColor: '#f59e0b',
        fillColor: '#f59e0b',
        fillOpacity: 0.15,
      })

      const card = document.createElement('div')
      card.style.cssText = 'padding:6px 10px;font-size:12px;'
      card.innerHTML = `<b>${map.vendor.toUpperCase()} InfoWindow</b><div>原生 DOM 挂载 · 零 XSS</div>`
      activeInfo = map.addInfoWindow({
        position: pNorth,
        content: card,
        open: true,
      })

      const bounds = extendBounds(createBounds(c, pEast), pNorthEast)
      const diagonalMeters = Math.round(computeDistance(c, pNorthEast))

      env.log('覆盖物与纯函数几何自检', {
        vendor: map.vendor,
        coordinateType: map.coordinateType,
        expectedDiagonalMeters: Math.round(Math.hypot(450, 360)),
        measuredDistanceMeters: diagonalMeters,
        boundsContainsNorthEast: boundsContains(bounds, pNorthEast),
        circleRadius: activeCircle.getRadius(),
      })

      return { runner, path: [c, pEast, pNorthEast, pNorth, c] }
    }

    let state = drawSuite()

    env.controlsEl.querySelector('#demo-draw-btn')!.addEventListener('click', () => {
      state = drawSuite()
    })
    env.controlsEl.querySelector('#demo-animate-btn')!.addEventListener('click', () => {
      activeAnim?.stop()
      activeAnim = animateMarker(state.runner, state.path, {
        durationMs: 4000,
        autoRotation: true,
      })
      void activeAnim.finished.then(
        () => env.log('轨迹动画完成', { vendor: map.vendor }),
        () => {},
      )
    })
    env.controlsEl.querySelector('#demo-toggle-poly')!.addEventListener('click', () => {
      if (!activePolygon) return
      polygonVisible = !polygonVisible
      activePolygon.update({ visible: polygonVisible })
      env.log('Polygon 显隐切换', { visible: polygonVisible })
    })
    env.controlsEl.querySelector('#demo-fit-bounds')!.addEventListener('click', () => {
      if (!activePolygon) return
      map.fitBounds(activePolygon.getBounds(), { padding: 48 })
    })
    env.controlsEl.querySelector('#demo-clear-map')!.addEventListener('click', () => {
      activeAnim?.stop()
      activeInfo?.close()
      map.clearOverlays()
    })

    return () => {
      activeAnim?.stop()
      map.destroy()
    }
  },
}
