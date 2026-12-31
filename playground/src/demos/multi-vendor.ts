import {
  createEventBridge,
  createMapContext,
  getAllSdkStates,
  type IMap,
  type IMarker,
  type MapClickEvent,
  type VendorId,
} from '@sparknest/map-core'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const multiVendorDemo: DemoDefinition = {
  id: 'multi-vendor',
  title: '同屏双厂商并存与联动',
  subtitle: '同一页面并排运行两套不同厂商 MapContext，直接共享 ILngLat 同步视野并展示隔离状态机',
  tags: ['多厂商并存', '跨 Context ILngLat', 'getAllSdkStates', '跨端防护'],
  async mount(env) {
    const candidates: VendorId[] = ['amap', 'qqmap', 'qqmapgl', 'google', 'bmapgl']
    let secondaryVendor: VendorId =
      candidates.find((v) => v !== env.vendor && Boolean(env.getVendorKey(v).key)) ??
      (env.vendor === 'amap' ? 'qqmap' : 'amap')

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="btn-row">
          <span>副屏对比厂商：</span>
          <select id="demo-second-vendor">
            ${candidates
              .filter((v) => v !== env.vendor)
              .map(
                (v) =>
                  `<option value="${v}" ${v === secondaryVendor ? 'selected' : ''}>${v}</option>`,
              )
              .join('')}
          </select>
          <button id="demo-cross-guard-btn">测试跨厂商误挂覆盖物防护</button>
        </div>
      </div>
    `

    env.stageEl.innerHTML = `
      <div class="split-stage">
        <div class="split-pane">
          <div class="split-label">主地图：${env.vendor}</div>
          <div class="split-canvas" id="split-left"></div>
        </div>
        <div class="split-pane">
          <div class="split-label" id="split-right-label">副地图：${secondaryVendor}</div>
          <div class="split-canvas" id="split-right"></div>
        </div>
      </div>
    `

    const leftEl = env.stageEl.querySelector('#split-left') as HTMLElement
    const rightEl = env.stageEl.querySelector('#split-right') as HTMLElement
    const rightLabel = env.stageEl.querySelector('#split-right-label') as HTMLElement

    let mapLeft: IMap | undefined
    let mapRight: IMap | undefined
    let markerRight: IMarker | undefined
    let cleanups: Array<() => void> = []

    const bootPair = async () => {
      cleanups.forEach((fn) => fn())
      cleanups = []
      leftEl.innerHTML = ''
      rightEl.innerHTML = ''
      rightLabel.textContent = `副地图：${secondaryVendor}`

      if (!env.key) {
        renderMissingKeyNotice(leftEl, env.vendor)
      }
      const secKeyInfo = env.getVendorKey(secondaryVendor)
      if (!secKeyInfo.key) {
        renderMissingKeyNotice(rightEl, secondaryVendor)
      }
      if (!env.key || !secKeyInfo.key) return

      // 两个不同厂商均统一使用 gcj02 对外坐标系，实现跨端点击 1:1 零偏差同步
      const [ctxLeft, ctxRight] = await Promise.all([
        createMapContext({
          vendor: env.vendor,
          apiKey: env.key,
          securityJsCode: env.vendor === 'amap' ? env.securityJsCode : undefined,
          coordinateType: 'gcj02',
        }),
        createMapContext({
          vendor: secondaryVendor,
          apiKey: secKeyInfo.key,
          securityJsCode: secondaryVendor === 'amap' ? secKeyInfo.securityJsCode : undefined,
          coordinateType: 'gcj02',
        }),
      ])

      const sharedStart = new ctxLeft.LngLat(121.473701, 31.230416)
      mapLeft = new ctxLeft.Map({ container: leftEl, center: sharedStart, zoom: 14 })
      // 直接把主地图的 ILngLat 实例传给副地图构造器，验证跨厂商值对象自动转换！
      mapRight = new ctxRight.Map({ container: rightEl, center: sharedStart, zoom: 14 })

      const markerLeft = new ctxLeft.Marker({ map: mapLeft, position: sharedStart })
      markerRight = new ctxRight.Marker({ map: mapRight, position: sharedStart })

      const bridgeLeft = createEventBridge(mapLeft)
      bridgeLeft.subscribe<MapClickEvent>('click', (e) => {
        markerLeft.setPosition(e.lngLat)
        // 直接把主厂商点击产出的 e.lngLat 传给副厂商 Map 与 Marker
        mapRight?.setCenter(e.lngLat)
        markerRight?.setPosition(e.lngLat)
        env.log('双地图跨 Context 坐标同步', {
          clickedOn: ctxLeft.vendor,
          syncedTo: ctxRight.vendor,
          sharedLngLatVendor: e.lngLat.vendor,
          gcj02Coord: [Number(e.lng.toFixed(6)), Number(e.lat.toFixed(6))],
        })
      })

      ;(env.controlsEl.querySelector('#demo-cross-guard-btn') as HTMLButtonElement).onclick = () => {
        try {
          new ctxRight.Marker({ map: mapLeft, position: sharedStart })
        } catch (err: any) {
          env.log('跨厂商混挂安全拦截生效 (预期抛出 MapConfigError)', {
            errorName: err?.name,
            message: err?.message,
          })
        }
      }

      env.log('同屏双厂商并存就绪', {
        left: { vendor: ctxLeft.vendor, crs: ctxLeft.coordinateType },
        right: { vendor: ctxRight.vendor, crs: ctxRight.coordinateType },
        sdkStates: getAllSdkStates(),
      })

      cleanups.push(() => {
        bridgeLeft.destroy()
        mapLeft?.destroy()
        mapRight?.destroy()
      })
    }

    const selectEl = env.controlsEl.querySelector('#demo-second-vendor') as HTMLSelectElement
    selectEl.addEventListener('change', () => {
      secondaryVendor = selectEl.value as VendorId
      bootPair()
    })

    await bootPair()

    return () => {
      cleanups.forEach((fn) => fn())
    }
  },
}
