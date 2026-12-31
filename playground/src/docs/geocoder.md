# 逆地理解析与 `adcodeResolver`

v1.3 将 `map.reverseGeocode` 与 `services.reverseGeocode` 统一到同一条实例级解析管线，并把 `district` 提升为一等公共字段。

## 解析优先级

1. **`geocoder.handler`（企业生产首选）**：对接企业自有服务端 GIS 网关，透传 `{ signal, vendor }`。
2. **厂商 JSAPI 内置 `Geocoder`**：默认开启（除非显式设置 `geocoder: { sdk: false }`）。
3. **实例级 `adcodeResolver`**：若返回结果缺失 `adcode` 且位于大中华区（`CN/HK/MO/TW`），自动调用当前实例注入的 `adcodeResolver` 补齐 6 位 GB/T 2260 代码。

```ts
import { createAdcodeResolver, createMap } from '@sparknest/map-core'
import { qqmap } from '@sparknest/map-core/qqmap'
import { getChinaAreaOptions } from '@sparknest/area-data'

const map = await createMap({
  container: '#map',
  provider: qqmap({ apiKey: QQ_KEY }),
  adcodeResolver: createAdcodeResolver(getChinaAreaOptions()),
})

const geo = await map.reverseGeocode([121.473701, 31.230416])
// geo.district === '黄浦区', geo.adcode === '310101'
```

## 注意事项

- 同页多实例各自持有独立的 `geocoder` 与 `adcodeResolver`，绝不相互覆盖。
- 传入 `AbortSignal` 可随时取消在途逆地理请求，取消时抛出 `MapError('ABORTED')`。
