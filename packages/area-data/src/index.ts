import { RAW_CHINA_DIVISIONS } from './raw-divisions'

/**
 * 与 SparkNest 四端组件库（Cedar / Maple 的 Cascader、Picker）一致的标准级联节点结构。
 */
export interface AreaOption {
  /** 6 位标准行政区划代码（GB/T 2260），如 '310000' / '310100' / '310101' */
  value: string
  /** 行政区划中文名称，如 '上海市' / '黄浦区' */
  label: string
  /** 下级行政区列表（叶子节点无此字段） */
  children?: AreaOption[]
}

export const AREA_DATA_SNAPSHOT = 'GB/T-2260' as const

let cachedTree: AreaOption[] | undefined
let cachedCodeIndex: Map<string, AreaOption> | undefined

function buildAreaTree(): { tree: AreaOption[]; byCode: Map<string, AreaOption> } {
  if (cachedTree && cachedCodeIndex) {
    return { tree: cachedTree, byCode: cachedCodeIndex }
  }

  const byCode = new Map<string, AreaOption>()
  const tree: AreaOption[] = RAW_CHINA_DIVISIONS.split('\n').map((line) => {
    const [provPart, citiesPart = '', countiesPart = ''] = line.split('|')
    const pp = provPart.slice(0, 2)
    const provCode = `${pp}0000`
    const provLabel = provPart.slice(2)

    const cityItems = citiesPart
      ? citiesPart.split(',').map((item) => ({
          code: pp + item.slice(0, 4),
          cc: item.slice(0, 2),
          dd: item.slice(2, 4),
          label: item.slice(4),
        }))
      : []

    const countyItems = countiesPart
      ? countiesPart.split(',').map((item) => ({
          code: pp + item.slice(0, 4),
          cc: item.slice(0, 2),
          label: item.slice(4),
        }))
      : []

    // 按前 4 位 (PP+CC) 聚合标准地级节点（仅 DD === '00' 视为标准地级容器；DD !== '00' 为省直辖县/特区）
    const cityMap = new Map<string, AreaOption>()
    const provChildren: AreaOption[] = []

    for (const c of cityItems) {
      if (c.dd === '00') {
        const node: AreaOption = { value: c.code, label: c.label }
        cityMap.set(c.cc, node)
        byCode.set(c.code, node)
        provChildren.push(node)
      }
    }

    const seenCountyCodes = new Set<string>()
    for (const ct of countyItems) {
      seenCountyCodes.add(ct.code)
      const leaf: AreaOption = { value: ct.code, label: ct.label }
      byCode.set(ct.code, leaf)
      const parentCity = cityMap.get(ct.cc)
      if (parentCity) {
        if (!parentCity.children) parentCity.children = []
        parentCity.children.push(leaf)
      } else {
        // 如重庆县 (5002xx) 若存在唯一主城分组或省直辖县级市 (4190xx / 4290xx / 4690xx / 6590xx)，直接挂在省级节点下
        provChildren.push(leaf)
      }
    }

    // 补充仅出现在 cityItems 且未出现在 countyItems 的特殊非 00 节点（如港澳或特殊直辖区）
    for (const c of cityItems) {
      if (c.dd !== '00' && !seenCountyCodes.has(c.code)) {
        const leaf: AreaOption = { value: c.code, label: c.label }
        byCode.set(c.code, leaf)
        provChildren.push(leaf)
      }
    }

    const provNode: AreaOption =
      provChildren.length > 0
        ? { value: provCode, label: provLabel, children: provChildren }
        : { value: provCode, label: provLabel }
    byCode.set(provCode, provNode)
    return provNode
  })

  cachedTree = tree
  cachedCodeIndex = byCode
  return { tree, byCode }
}

/**
 * 获取全国省 / 市 / 区县三级（省直辖县为二级）标准 `{ value, label, children }` 树形数组。
 * 结果在进程/页面生命周期内单次惰性构建并缓存。
 */
export function getChinaAreaOptions(): AreaOption[] {
  return buildAreaTree().tree
}

/**
 * 按 6 位行政区划代码（`adcode`）精确查找对应节点。
 */
export function findAreaByCode(code: string): AreaOption | undefined {
  return buildAreaTree().byCode.get(String(code).trim())
}

/**
 * 开箱即用的全国省市区树形选项列表（可直接传入 SparkNest `Cascader` 或 `@sparknest/map-core` 的 `createAdcodeResolver`）。
 */
export const chinaAreaOptions: AreaOption[] = getChinaAreaOptions()
