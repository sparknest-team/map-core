# 标准 API 手册

`@sparknest/map-core` 遵循严格的标准化命名规范（零外部 CSS 依赖、零静态字典捆绑、无任何历史拼写错误别名）。

## 1. 顶层导出

| 导出项 | 类别 | 说明 |
| --- | --- | --- |
| `createMapContext(config)` | 异步工厂 | 加载指定厂商 JSAPI 并返回强类型 `MapContext<V>` |
| `createAdcodeResolver(options, config?)` | 行政区划 | 从 `{ value, label, children }` 省市区级联树创建可插拔 `AdcodeResolver` |
| `loadVendorSdk(options)` | 加载器 | 仅加载厂商 `<script>`（含并发去重、超时与 `retries` 重试） |
| `getSdkState(vendor)` / `getAllSdkStates()` | 状态机 | 查询单厂商或全部厂商的加载状态快照 |
| `onSdkStatusChange(listener, vendor?)` | 状态机 | 订阅状态变更，返回取消订阅函数 |
| `createEventBridge(target)` | 事件桥 | 为 `Map` 或 `Marker` 创建现代化泛型订阅与 `once` Promise 管理器 |
| `ensureMapCoreStyle(nonce?)` | 样式注入 | 幂等注入内置地图控件与浮层 CSS（内部初始化时自动调用，支持 `--sparknest-map-control-*` 变量覆盖） |
| `tools` | 纯函数集 | `transform`、`wgs84ToGcj02`、`gcj02ToWgs84`、`gcj02ToBd09`、`bd09ToGcj02`、`computeDistanceMeters`、`offsetLngLatMeters`、`createAdcodeResolver` |
| `DEFAULT_VENDOR_CRS` / `NATIVE_VENDOR_CRS` | 常量 | 五大厂商默认对外坐标系与底层原生坐标系映射表 |
| `MapError` / `MapConfigError` / `MapLoadError` / `MapLoadTimeoutError` / `MapNotInitializedError` / `MapLocateError` | 错误类 | 统一可捕获异常继承体系 |

## 2. `MapContext` 实例成员

```ts
const {
  vendor,              // 'amap' | 'qqmap' | 'qqmapgl' | 'google' | 'bmapgl'
  coordinateType,      // 'wgs84' | 'gcj02' | 'bd09'
  Map,                 // new (adapter: IMapAdapter) => IMap
  LngLat,              // new (lng: number, lat: number) => ILngLat
  Bounds,              // new (sw: ILngLat, ne: ILngLat) => IBounds
  Pixel,               // new (x: number, y: number) => IPixel
  Size,                // new (width: number, height: number) => ISize
  Offset,              // new (width: number, height: number) => IOffset
  Marker,              // new (adapter: IMarkerAdapter) => IMarker
  InfoWindow,          // new (adapter: IInfoWindowAdapter) => IInfoWindow
  Polyline,            // new (adapter: IPolylineAdapter) => IPolyline
  Polygon,             // new (adapter: IPolygonAdapter) => IPolygon（四端全量支持，含 fillColor/fillOpacity）
  createSearchService, // (options?: SearchServiceOptions) => ISearchService
  tools,               // 坐标转换、球面测距与 createAdcodeResolver 工具集
} = await createMapContext(config)
```

## 3. `IMap` 标准方法

| 方法签名 | 返回值 | 说明 |
| --- | --- | --- |
| `setCenter(center: ILngLat)` / `getCenter()` | `void` / `ILngLat` | 设置或获取地图中心点（自动遵循 `coordinateType`） |
| `setZoom(level: number)` / `getZoom()` | `void` / `number` | 设置或获取缩放级别 |
| `setBounds(bounds: IBounds)` / `getBounds()` | `void` / `IBounds` | 视野自适应矩形范围 / 获取当前可视范围 |
| `getBoundsFromPoints(points: Array<[number, number]>)` | `{ northEast: ILngLat, southWest: ILngLat }` | 计算点集的最小外接东北/西南角坐标 |
| `getDistance(lngLat1: ILngLat, lngLat2: ILngLat)` | `number` | 计算两点地表球面距离（单位：米） |
| `fromLngLatToPixel(lngLat: ILngLat)` | `IPixel` | 经纬度转容器像素坐标（标准命名） |
| `fromPixelToLngLat(pixel: IPixel)` | `ILngLat` | 容器像素坐标转经纬度（标准命名） |
| `setControls(controls)` / `getControls()` | `void` / `MapControlsConfig` | 动态更新或读取统一自研地图控件配置（默认开启 `locate` + `zoom`，可选 `scale` / `fullscreen`） |
| `locate(options?)` | `Promise<MapLocateEvent>` | 编程式触发浏览器定位、自动坐标转换并将地图中心移至当前定位点 |
| `setFullscreen(fullscreen)` / `isFullscreen()` | `Promise<void>` / `boolean` | 切换或查询地图容器全屏状态（优先原生 Fullscreen API，受限环境自动降级视口铺满） |
| `getContainer()` | `HTMLElement` | 获取挂载地图的宿主 DOM 容器 |
| `geocoder(lngLat: ILngLat, options?)` | `Promise<IGeocoder>` | 对指定坐标执行内置逆地理解析 |
| `on(event, callback, context?)` / `off(event, callback, context?)` | `void` | 绑定或精确解绑地图标准驼峰事件（`click`、`moveEnd`、`zoomEnd`、`tilesLoaded`、`locate`、`locateError`、`fullscreenChange`） |
| `clearMap()` / `clearInfoWindow()` / `destroy()` | `void` | 清空覆盖物 / 关闭弹窗 / 销毁地图实例与监听 |

## 4. `ILngLat` 与 `IBounds`

- **`ILngLat`**：`getLng(): number`、`getLat(): number`、`offset(eastMeters: number, northMeters: number): ILngLat`、`distance(other: ILngLat | ILngLat[]): number`、`equals(other: ILngLat): boolean`、`toString(): string`、`getOrg(): any`。
- **`IBounds`**：`contains(pt: ILngLat): boolean`、`extend(pt: ILngLat): IBounds`、`equals(other: IBounds): boolean`、`getCenter(): ILngLat`、`getSouthWest(): ILngLat`、`getNorthEast(): ILngLat`。

## 5. `IGeocoder` 与 `AdcodeResolver`

```ts
export interface IGeocoder {
  name: string         // 优先 POI / AOI 地标名，无 POI 时回退街道门牌或地址
  address: string      // 规范化详细地址（直辖市无重复前缀）
  province: string     // 省级行政区名
  city: string         // 城市名（直辖市回填市名，省直辖县回填县级市名）
  adcode: string       // 原生返回或经外部注入的 adcodeResolver / handler 补齐；未配置时为 ''
  country: string      // 国家名称（如 '中国'、'Japan'）
  countryCode?: string // ISO-3166-1 alpha-2 国家码（如 'CN'、'JP'、'US'）
  longitude: number    // 调用方原始经度
  latitude: number     // 调用方原始纬度
}

export interface MapRegionOption {
  value?: string | number
  label?: string
  children?: readonly MapRegionOption[]
}
```
