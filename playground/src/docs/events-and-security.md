# 事件系统、安全配置与可插拔定位

## 一等公民事件协议

```ts
// 返回幂等取消函数，支持 AbortSignal 自动清理
const off = map.on('moveEnd', ({ center, zoom, source }) => {
  if (source === 'programmatic') return
  console.log('用户拖动结束:', center, zoom)
}, { signal: controller.signal })

// 内置 once Promise，支持超时与取消
await map.once('tilesLoaded', { timeoutMs: 5000, signal: controller.signal })
```

## 高德 `serviceHost` 生产 Nginx 代理模式

```ts
import { amap } from '@sparknest/map-core/amap'

const provider = amap({
  apiKey: AMAP_KEY,
  serviceHost: 'https://your-domain.com/_AMapService',
})
```

Nginx 参考配置：

```nginx
location /_AMapService/ {
    set $args "$args&jscode=你的安全密钥";
    proxy_pass https://restapi.amap.com/;
    proxy_ssl_server_name on;
    proxy_set_header Host restapi.amap.com;
}
```

## 可插拔定位器（适配微信 JS-SDK / 小程序 / 混合 App）

```ts
const map = await createMap({
  container: '#map',
  provider: amap({ apiKey }),
  locator: async () => {
    const res = await wxGetLocation({ type: 'gcj02' })
    return {
      lng: res.longitude,
      lat: res.latitude,
      accuracy: res.accuracy,
      coordinateType: 'gcj02', // 直接声明坐标系，零二次偏移！
    }
  },
})
```

## 控件插件中立 CSS 变量（`@sparknest/map-core/controls`）

`controls()` 插件运行时按需向 `<head>` 单次注入样式，无需引入任何 `.css` 文件。支持通过以下 CSS 变量定制主题：
`--sparknest-map-control-bg`、`--sparknest-map-control-color`、`--sparknest-map-control-border`、`--sparknest-map-control-hover-bg`、`--sparknest-map-control-accent`、`--sparknest-map-control-focus-ring`、`--sparknest-map-control-danger`、`--sparknest-map-control-radius`、`--sparknest-map-control-shadow`、`--sparknest-map-control-z-index`。

## 结构化错误码（`MapError`）

使用 `isMapError(err, code)` 进行机器可读判别：`CONFIG_INVALID` | `SDK_LOAD_FAILED` | `SDK_LOAD_TIMEOUT` | `PROVIDER_NOT_READY` | `UNSUPPORTED_CAPABILITY` | `LOCATE_UNSUPPORTED` | `LOCATE_PERMISSION_DENIED` | `LOCATE_UNAVAILABLE` | `LOCATE_TIMEOUT` | `GEOCODE_FAILED` | `SEARCH_FAILED` | `PERMISSION_DENIED` | `TIMEOUT` | `ABORTED` | `DISPOSED` | `UNKNOWN`。
