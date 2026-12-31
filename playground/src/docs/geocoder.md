# 逆地理解析与可插拔 `adcode`

`@sparknest/map-core` 采用职责清晰的**双层逆地理解析 + 外部可插拔 `adcodeResolver`** 架构：核心包零静态行政区划字典（不捆绑可能随民政部区划调整过时的静态大表），把实时权威性与包体积控制权完整交给业务。

## 三种接入方案（按生产可靠性从高到低推荐）

1. **方案一（企业生产首选）：通过 `geocoder.handler` 对接服务端 GIS 接口**
   由企业后端统一调用高德/腾讯/百度服务端 WebService 或自有 GIS 门址库，保证 `adcode`、街道乡镇、POI 与调用配额 100% 实时权威且不暴露服务端密钥。
2. **方案二（复用业务自有省市区树）：注入业务维护的 `{ value, label, children }` 级联数据**
   直接将业务后台传给 SparkNest 组件库（`c-cascader` / `mp-cascader`）的同一份省市区树传入 `createAdcodeResolver(regionTree, { fieldNames })`，零格式转换即可为腾讯 V2 / 百度客户端逆地理补齐 `adcode`。
3. **方案三（轻量静态兜底）：显式引入独立包 `@sparknest/area-data`**
   原型或中小型项目无需后端配合时，安装 `@sparknest/area-data` 并注入 `createAdcodeResolver(getChinaAreaOptions())` 即可获得全国 34 省 / 369 地市 / 3476 区县离线兜底（注意：静态快照不保证与民政部动态区划变更实时同步）。

## 五大引擎内置 JSAPI Geocoder 默认能力范围全表

| 维度 | 高德 `AMap.Geocoder` | 腾讯 GL `TMap.service.Geocoder` (`qqmapgl`) | 腾讯 2D `qq.maps.Geocoder` (`qqmap`) | 百度 `BMapGL.Geocoder` | Google `google.maps.Geocoder` |
| --- | --- | --- | --- | --- | --- |
| **地理覆盖范围** | 中国境内（含港澳台） | 中国境内（含港澳台） | 中国境内（含港澳台） | 中国境内（含港澳台） | **全球 200+ 国家/地区** |
| **`address` 完整地址** | 原生支持（已消除直辖市重复前缀） | 原生支持 | 原生支持 | 原生支持 | 原生支持（随 `language` 本地化） |
| **`name` 语义地标名** | `aois[0]` → `pois[0]` → 门牌 → 地址 | `recommend` → `pois[0]` → 门牌 → 地址 | `nearPois[0]` → `recommend` → 门牌 | `surroundingPois[0]` → `poi_desc` → 门牌 | `point_of_interest` → `route` → 首段 |
| **`province / city`** | 直辖市自动回填 `province`；济源/仙桃等省直辖县回填 `district` | 同左统一归一化 | 同左统一归一化 | 同左统一归一化 | `administrative_area_level_1` / `locality` |
| **6 位 `adcode`（默认无注入）** | **原生实时返回** | **原生实时返回（需勾选 Key 的 WebServiceAPI 域名白名单）** | V2 原生无（返回 `''`） | 客户端 JSAPI 原生无（返回 `''`） | 国际体系无（返回 `''`） |
| **6 位 `adcode`（注入 `adcodeResolver` 后）** | 原生优先，缺失时走 `adcodeResolver` | 原生优先，缺失时走 `adcodeResolver` | **自动按省/市/区县匹配补齐** | **自动按省/市/区县匹配补齐** | 中文境内地址自动补齐，海外保持 `''` |
| **`country / countryCode`** | `'中国'` / `'CN'` | `'中国'` / `'CN'` | `'中国'` / `'CN'` | `'中国'` / `'CN'` | 全球国家名 + **ISO-3166-1 alpha-2**（如 `'JP'`、`'US'`） |
| **无数据 / 公海表现** | 显式 `reject(MapError)` | 显式 `reject(MapError)` | 显式 `reject(MapError)` | 显式 `reject(MapError)` | `ZERO_RESULTS` 显式 `reject(MapError)` |

## 示例 1：生产首选 —— 对接服务端 GIS 接口 (`geocoder.handler`)

```ts
const search = createSearchService({
  geocoder: {
    handler: async (lng, lat, { signal }) => {
      const res = await fetch(`/api/gis/reverse-geocode?lng=${lng}&lat=${lat}`, { signal })
      const data = await res.json()
      return {
        name: data.poiName,
        address: data.formattedAddress,
        province: data.province,
        city: data.city,
        adcode: data.adcode,
        country: data.country,
        countryCode: data.countryCode,
      }
    },
  },
})
```

## 示例 2：复用业务 Cascader 省市区树或 `@sparknest/area-data` 兜底

数据格式直接对齐 SparkNest 组件库 `Cascader` 的 `{ value, label, children }`（若业务后端字段为 `{ code, name, subList }`，可通过 `fieldNames` 映射）：

```ts
import { createMapContext, createAdcodeResolver } from '@sparknest/map-core'
// 方式 A：使用业务自己从后端拉取并传给 c-cascader / mp-cascader 的实时省市区树
// const regionTree = await fetch('/api/dict/regions').then((r) => r.json())

// 方式 B：或使用独立兜底包 @sparknest/area-data（静态快照，不引不进包体积）
import { getChinaAreaOptions } from '@sparknest/area-data'

const ctx = await createMapContext({
  vendor: 'qqmap', // 或 'bmapgl'
  apiKey: QQ_KEY,
  adcodeResolver: createAdcodeResolver(getChinaAreaOptions(), {
    // 若使用自有字段名可配置：fieldNames: { value: 'code', label: 'name', children: 'subList' }
  }),
})
```
