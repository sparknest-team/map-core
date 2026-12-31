import { createAdcodeResolver, createMap } from '@sparknest/map-core'
import { getChinaAreaOptions } from '@sparknest/area-data'
import { controls } from '@sparknest/map-core/controls'
import { loadBuiltinProvider } from '@sparknest/map-core/providers'
import { renderMissingKeyNotice, type DemoDefinition } from './types'

export const reverseGeocoderDemo: DemoDefinition = {
  id: 'reverse-geocoder',
  title: '逆地理解析与 adcode 补齐',
  subtitle: '统一 reverseGeocode 管线 + 实例级可插拔 adcodeResolver + AbortSignal 取消',
  tags: ['reverseGeocode', 'adcodeResolver', 'district', 'area-data'],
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

    const resolver = createAdcodeResolver(getChinaAreaOptions())
    const center =
      env.vendor === 'google'
        ? { lng: 139.745433, lat: 35.658581 }
        : { lng: 121.473701, lat: 31.230416 }

    env.controlsEl.innerHTML = `
      <div class="ctrl-group">
        <div class="ctrl-desc">
          点击地图任意位置触发 <code>map.reverseGeocode(pos, { signal })</code>，并自动用实例级 <code>adcodeResolver</code> 补齐大中华区 6 位 <code>adcode</code>。
        </div>
      </div>
    `

    const map = await createMap({
      container: env.stageEl,
      provider,
      center,
      zoom: 14,
      coordinateType: env.coordinateType,
      adcodeResolver: resolver,
      plugins: [controls()],
    })

    const marker = map.addMarker({ position: center })
    let activeAc: AbortController | undefined

    const run = async (lng: number, lat: number) => {
      activeAc?.abort()
      const ac = new AbortController()
      activeAc = ac
      marker.update({ position: [lng, lat] })
      try {
        const res = await map.reverseGeocode([lng, lat], { signal: ac.signal })
        env.log('逆地理解析结果 (GeocodeResult)', res)
      } catch (err: any) {
        env.log('逆地理请求终止/失败', { code: err?.code, message: err?.message })
      }
    }

    map.on('click', (e) => {
      void run(e.lng, e.lat)
    })

    void run(center.lng, center.lat)

    return () => {
      activeAc?.abort()
      map.destroy()
    }
  },
}
