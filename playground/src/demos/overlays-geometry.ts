import { createMapContext } from '@sparknest/map-core'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const overlaysGeometryDemo: DemoDefinition = {
  id: 'overlays-geometry',
  title: '覆盖物与几何计算闭环',
  subtitle: 'Marker / Polyline / Polygon / 零外部 CSS InfoWindow + LngLat.offset / Bounds.extend / getDistance',
  tags: ['Marker', 'Polyline', 'Polygon', 'InfoWindow', 'Bounds', '零 CSS'],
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

    const { Map, LngLat, Marker, Polyline, Polygon, InfoWindow, Bounds } = ctx
    const origin =
      env.vendor === 'google'
        ? new LngLat(139.745433, 35.658581)
        : new LngLat(121.473701, 31.230416)

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="btn-row">
          <button id="demo-draw-btn" class="primary">在当前中心重绘全套覆盖物</button>
          <button id="demo-toggle-poly">切换 Polygon 显隐</button>
          <button id="demo-fit-bounds">setBounds 视野自适应</button>
          <button id="demo-clear-map">清空覆盖物 (clearMap)</button>
        </div>
      </div>
    `

    const map = new Map({ container: env.stageEl, center: origin, zoom: 15 })

    let polygonVisible = true
    let activePolygon: InstanceType<typeof Polygon> | undefined
    let activePolyline: InstanceType<typeof Polyline> | undefined
    let activeInfo: InstanceType<typeof InfoWindow> | undefined

    const drawSuite = () => {
      map.clearMap()
      const c = map.getCenter()
      const pEast = c.offset(450, 0)
      const pNorthEast = c.offset(450, 360)
      const pNorth = c.offset(0, 360)

      new Marker({
        map,
        position: c,
        onClick: (e) => env.log('起点 Marker 点击', { lng: e.lng, lat: e.lat }),
      })
      new Marker({
        map,
        position: pNorthEast,
        onClick: (e) => env.log('对角点 Marker 点击', { lng: e.lng, lat: e.lat }),
      })

      activePolyline = new Polyline({
        map,
        path: [c, pEast, pNorthEast],
        strokeColor: '#165dff',
        strokeWeight: 4,
        strokeOpacity: 0.9,
      })

      activePolygon = new Polygon({
        map,
        path: [c, pEast, pNorthEast, pNorth],
        strokeColor: '#00b42a',
        strokeWeight: 2,
        strokeOpacity: 0.85,
        fillColor: '#00b42a',
        fillOpacity: 0.18,
      })

      // 腾讯地图下会自动触发 ensureInfoWindowStyle() 向 <head> 单次注入 CSS，无需任何外部样式引入
      activeInfo = new InfoWindow({
        map,
        position: pNorth,
        content: `<div style="padding:6px 10px;font-size:12px;"><b>${ctx.vendor.toUpperCase()} InfoWindow</b><div>零外部 CSS 自动按需注入</div></div>`,
      })
      activeInfo.open()

      const bounds = new Bounds(c, pEast)
      bounds.extend(pNorthEast)
      const diagonalMeters = Math.round(map.getDistance(c, pNorthEast))

      env.log('覆盖物绘制与几何自检报告', {
        vendor: ctx.vendor,
        coordinateType: ctx.coordinateType,
        autoInjectedStyleTagPresent: Boolean(document.getElementById('sparknest-map-core-style')),
        expectedDiagonalMeters: Math.round(Math.hypot(450, 360)), // ~576m
        measuredDistanceMeters: diagonalMeters,
        boundsContainsNorthEast: bounds.contains(pNorthEast),
        polygonVertexCount: activePolygon.getPath().length,
        polylineColor: activePolyline.getStrokeColor(),
      })
    }

    env.controlsEl.querySelector('#demo-draw-btn')!.addEventListener('click', drawSuite)
    env.controlsEl.querySelector('#demo-toggle-poly')!.addEventListener('click', () => {
      if (!activePolygon) return
      polygonVisible = !polygonVisible
      activePolygon.setVisible(polygonVisible)
      env.log('Polygon 显隐切换', { visible: polygonVisible })
    })
    env.controlsEl.querySelector('#demo-fit-bounds')!.addEventListener('click', () => {
      if (!activePolygon) return
      map.setBounds(activePolygon.getBounds())
    })
    env.controlsEl.querySelector('#demo-clear-map')!.addEventListener('click', () => {
      activeInfo?.close()
      map.clearMap()
    })

    drawSuite()

    return () => {
      activeInfo?.close()
      map.destroy()
    }
  },
}
