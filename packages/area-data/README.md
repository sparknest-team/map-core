# @sparknest/area-data

面向 SparkNest 组件体系（`@cedar-design/ui-*`、`@maple-design/ui-*` 的 `Cascader` / `Picker`）与 `@sparknest/map-core` 行政区划码兜底解析的中国省 / 市 / 区县标准 `{ value, label, children }` 树形数据包（GB/T 2260 快照，零运行时依赖）。

> **时效性声明**：本包提供的是静态行政区划快照，适用于前端级联选择器默认展示、原型开发或客户端 JSAPI 逆地理（如腾讯 V2 / 百度 WebGL）缺失 6 位 `adcode` 时的离线兜底，**不保证与国家民政部动态区划调整的实时同步**。对于对行政区划时效性要求严格的生产业务，建议从企业后端字典/GIS 服务动态拉取相同 `{ value, label, children }` 格式的数据源。

## 安装

```bash
pnpm add @sparknest/area-data
```

## 1. 配合 SparkNest 组件库 `Cascader` / `Picker` 使用

```ts
import { getChinaAreaOptions } from '@sparknest/area-data'

// 标准三层 { value: '310000', label: '上海市', children: [...] } 结构，首次调用时惰性展开并缓存
const regionOptions = getChinaAreaOptions()
```

## 2. 注入 `@sparknest/map-core` 作为离线 `adcode` 兜底

```ts
import { createMapContext, createAdcodeResolver } from '@sparknest/map-core'
import { getChinaAreaOptions } from '@sparknest/area-data'

const ctx = await createMapContext({
  vendor: 'qqmap',
  apiKey: QQ_KEY,
  adcodeResolver: createAdcodeResolver(getChinaAreaOptions()),
})
```

## 导出 API

- `getChinaAreaOptions(): AreaOption[]`：返回缓存的全国省/市/区县树形选项数组（`{ value, label, children }`）。
- `chinaAreaOptions: AreaOption[]`：开箱即用的全国省/市/区县树形选项数组。
- `findAreaByCode(code: string): AreaOption | undefined`：按 6 位行政区划代码精确检索节点。
- `AreaOption`：`{ value: string; label: string; children?: AreaOption[] }`。

## License

MIT
