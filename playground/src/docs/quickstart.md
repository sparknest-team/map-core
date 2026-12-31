# 快速上手

`@sparknest/map-core` 是面向 **高德 (AMap v2.0)**、**腾讯 2D (QQMap v2.exp)**、**腾讯 WebGL (`qqmapgl` / `TMap` v1.exp)**、**Google Maps** 与 **百度地图 WebGL (BMapGL)** 的统一 TypeScript 地图内核 SDK。

## 核心特性

- **解构式 `MapContext`**：无需顶层直接导入厂商类，通过 `await createMapContext(config)` 获取与当前厂商绑定的强类型工厂集合，支持多厂商同页并存。
- **零外部 CSS 引入、零运行时外部依赖**：内置腾讯自定义 `InfoWindow` 等浮层样式在运行时按需单次注入 `<head>`（支持 CSP `nonce`），主包不捆绑任何静态区划字典。
- **全厂商坐标系自由指定**：支持 `coordinateType: 'wgs84' | 'gcj02' | 'bd09'`。Google 默认输出原始 `wgs84`（海外零偏移），高德 / 腾讯 / 百度默认输出 `gcj02`，同时支持在高德 / 腾讯上显式指定 `bd09` 或在百度上直出原始 `bd09`。
- **双层逆地理 + 可插拔 `adcodeResolver`**：默认直接复用已加载的厂商 JSAPI 客户端 `Geocoder`；生产高可靠场景推荐通过 `geocoder.handler` 对接服务端 GIS 接口；需要前端补齐腾讯 V2 / 百度缺失的 6 位 `adcode` 时，可通过 `createAdcodeResolver` 注入业务省市区级联树或独立兜底包 `@sparknest/area-data`。
- **零硬编码密钥**：所有 Key、安全密钥与网关均由宿主显式注入。

## 安装

```bash
pnpm add @sparknest/map-core

# 可选：若需前端离线省市区树兜底（同时兼容 Cedar / Maple 的 Cascader 组件）
pnpm add @sparknest/area-data
```

## 30 秒最小示例

```ts
import { createMapContext } from '@sparknest/map-core'

// 1. 按需加载指定厂商 JSAPI 并解构强类型工厂（无需引入任何 CSS 文件）
const { Map, LngLat, Marker, InfoWindow, createSearchService } = await createMapContext({
  vendor: 'amap',
  apiKey: import.meta.env.VITE_MAP_AMAP_KEY,
  securityJsCode: import.meta.env.VITE_MAP_AMAP_SECURITY_JS_CODE,
})

// 2. 挂载地图与覆盖物
const center = new LngLat(116.397428, 39.90923)
const map = new Map({
  container: document.getElementById('map')!,
  center,
  zoom: 15,
})

new Marker({ map, position: center })
const info = new InfoWindow({
  map,
  position: center,
  content: '<div>北京天安门</div>',
})
info.open()

// 3. 逆地理解析（默认复用内置 JSAPI Geocoder）
const search = createSearchService({ map })
const place = await search.geocoder(center.getLng(), center.getLat())
console.log(place.name, place.city, place.adcode)
```

## 五大厂商引擎初始化参数速览

| 配置项 | 类型 | 适用厂商 | 说明 |
| --- | --- | --- | --- |
| `vendor` | `'amap' \| 'qqmap' \| 'qqmapgl' \| 'google' \| 'bmapgl'` | 全部 | 必填，目标地图厂商标识（`qqmap` 为轻量 2D，`qqmapgl` 为 WebGL 3D `TMap`） |
| `apiKey` | `string` | 全部 | 必填，厂商浏览器端 JSAPI 访问密钥 |
| `coordinateType` | `'wgs84' \| 'gcj02' \| 'bd09'` | 全部 | 可选；`google` 默认 `'wgs84'`，其余默认 `'gcj02'` |
| `geocoder` | `GeocoderOptions \| GeocoderHandler` | 全部 | 可选；生产环境推荐传入 `handler` 对接服务端 GIS 接口 |
| `adcodeResolver` | `AdcodeResolver` | 全部 | 可选；外部注入 6 位 `adcode` 补齐函数（配合 `createAdcodeResolver`） |
| `securityJsCode` | `string` | `amap` | 高德 JSAPI v2 安全密钥（开发环境直传；生产建议服务端代理） |
| `plugins` | `string[]` | `amap` / `qqmap` / `qqmapgl` / `google` | 附加扩展插件 / `libraries`，**与内置默认插件自动并集去重**（不会覆盖内置逆地理与搜索） |
| `language` / `region` | `string` | `google` | Google 地图与逆地理语言（如 `'zh-CN'`）及区域偏置 |
| `loader.nonce` | `string` | 全部 | CSP `<script nonce>` 与自动注入 `<style nonce>` 透传 |

> **腾讯 2D (`qqmap`) 与腾讯 GL (`qqmapgl`) 权限差异特别说明**：
> - `qqmap`（2D V2）：仅需在腾讯位置服务控制台勾选 `JavaScriptAPI` 即可使用内置搜索与逆地理（不返回 6 位 `adcode`）。
> - `qqmapgl`（WebGL `TMap`）：内部对单点 `Marker` 采用 `Map` 级共享 `TMap.MultiMarker` 合批管理，且 `TMap.service.Suggestion` / `TMap.service.Geocoder` 原生直出实时 6 位 `adcode`。由于 `TMap.service.*` 在底层跨域调用腾讯 WebService 接口，若使用其内置客户端检索/逆地理，需在腾讯控制台为同一个 Key 额外勾选 **「WebServiceAPI（域名白名单）」**，或直接传入企业自有 GIS 接口替换（底图与覆盖物渲染不受影响）。
