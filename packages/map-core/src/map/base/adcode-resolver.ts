/**
 * 可插拔行政区划代码（adcode）解析器工厂与按厂商注册边界。
 *
 * `@sparknest/map-core` 主包不内置任何静态行政区划字典（避免随民政部动态区划调整而失真或增大主包体积）。
 * 使用方按可靠性从高到低可选择：
 *   1. 首选：通过 `geocoder.handler` 对接企业服务端 GIS 接口，实时获取权威 `adcode`；
 *   2. 外部注入业务省市区级联树：将传给组件库 `Cascader` / `Picker` 的 `{ value, label, children }` 数据源
 *      传入 `createAdcodeResolver(regionTree, { fieldNames })`；
 *   3. 静态快照兜底：显式安装并引入 `@sparknest/area-data` 的 `getChinaAreaOptions()` 注入（不保证实时更新）。
 */
import type { VendorId } from '../../types'

export interface MapRegionOption {
  value?: string | number
  label?: string
  children?: readonly MapRegionOption[]
}

export interface MapRegionFieldNames {
  /** 编码字段名，默认 `'value'` */
  value?: string
  /** 名称字段名，默认 `'label'` */
  label?: string
  /** 子节点数组字段名，默认 `'children'` */
  children?: string
}

export interface AdcodeResolveContext {
  province: string
  city: string
  district: string
  address: string
  lng: number
  lat: number
  vendor: VendorId
}

export type AdcodeResolver = (
  context: AdcodeResolveContext,
) => string | undefined | Promise<string | undefined>

const activeVendorResolvers = new Map<VendorId, AdcodeResolver>()

export function setVendorAdcodeResolver(vendor: VendorId, resolver?: AdcodeResolver): void {
  if (resolver) {
    activeVendorResolvers.set(vendor, resolver)
  } else {
    activeVendorResolvers.delete(vendor)
  }
}

export function getVendorAdcodeResolver(vendor: VendorId): AdcodeResolver | undefined {
  return activeVendorResolvers.get(vendor)
}

export function resetVendorAdcodeResolvers(vendor?: VendorId): void {
  if (vendor) {
    activeVendorResolvers.delete(vendor)
    return
  }
  activeVendorResolvers.clear()
}

function stripProvSuffix(s: string): string {
  return s
    .trim()
    .replace(/(?:维吾尔自治区|回族自治区|壮族自治区|自治区|特别行政区|省|市)$/u, '')
}

function stripCitySuffix(s: string): string {
  return s
    .trim()
    .replace(/(?:自治州|地区|特别行政区|盟|市|林区|县)$/u, '')
}

function stripCountySuffix(s: string): string {
  const t = s.trim()
  if (t.length <= 2) return t
  return t.replace(/(?:自治县|自治旗|特区|林区|新区|矿区|市|区|县|旗)$/u, '')
}

interface IndexedNode {
  code: string
  name: string
  normCity: string
  normCounty: string
  children: IndexedNode[]
}

interface IndexedProvince {
  code: string
  name: string
  normProv: string
  cities: IndexedNode[]
  allLeaves: Array<{ code: string; name: string; normCounty: string; cityCode?: string }>
}

/**
 * 从标准 `{ value, label, children }` 省市区级联树（与 SparkNest `Cascader` / `@sparknest/area-data` 同构）
 * 创建内存级 `AdcodeResolver`。支持通过 `fieldNames` 映射业务自定义字段（如 `{ value: 'code', label: 'name' }`）。
 */
export function createAdcodeResolver<T extends object = MapRegionOption>(
  options: readonly T[],
  config?: { fieldNames?: MapRegionFieldNames },
): AdcodeResolver {
  const valueKey = config?.fieldNames?.value ?? 'value'
  const labelKey = config?.fieldNames?.label ?? 'label'
  const childrenKey = config?.fieldNames?.children ?? 'children'

  let provinces: IndexedProvince[] | undefined

  const ensureIndex = (): IndexedProvince[] => {
    if (provinces) return provinces
    const readNode = (rawObj: object): IndexedNode => {
      const raw = rawObj as Record<string, unknown>
      const code = String(raw[valueKey] ?? '').trim()
      const name = String(raw[labelKey] ?? '').trim()
      const rawChildren = Array.isArray(raw[childrenKey])
        ? (raw[childrenKey] as readonly object[])
        : []
      return {
        code,
        name,
        normCity: stripCitySuffix(name),
        normCounty: stripCountySuffix(name),
        children: rawChildren.map(readNode),
      }
    }

    provinces = (options ?? []).map((rawProv) => {
      const top = readNode(rawProv)
      const allLeaves: IndexedProvince['allLeaves'] = []
      for (const level2 of top.children) {
        if (level2.children.length > 0) {
          for (const level3 of level2.children) {
            allLeaves.push({
              code: level3.code,
              name: level3.name,
              normCounty: level3.normCounty,
              cityCode: level2.code,
            })
          }
        } else {
          // 二级直挂区县/省直辖县级市（如河南省 -> 济源市 419001，或重庆市 -> 奉节县 500236）
          allLeaves.push({
            code: level2.code,
            name: level2.name,
            normCounty: level2.normCounty,
          })
        }
      }
      return {
        code: top.code,
        name: top.name,
        normProv: stripProvSuffix(top.name),
        cities: top.children,
        allLeaves,
      }
    })
    return provinces
  }

  return ({ province, city, district, address }) => {
    const pRaw = (province ?? '').trim()
    const cRaw = (city ?? '').trim()
    const dRaw = (district ?? '').trim()
    const addrRaw = (address ?? '').trim()
    if (!pRaw && !cRaw && !dRaw && !addrRaw) return ''

    const all = ensureIndex()
    const pNorm = pRaw ? stripProvSuffix(pRaw) : ''
    const cNorm = cRaw ? stripCitySuffix(cRaw) : ''

    let prov = pNorm
      ? all.find(
          (b) => b.name === pRaw || b.normProv === pNorm || pRaw.startsWith(b.normProv),
        )
      : undefined
    if (!prov && cNorm) {
      prov = all.find((b) => b.normProv === cNorm)
    }
    if (!prov && addrRaw) {
      prov = all.find((b) => addrRaw.startsWith(b.name) || addrRaw.startsWith(b.normProv))
    }

    const candidateProvs = prov ? [prov] : all
    let matchedCity: IndexedNode | undefined

    if (cRaw) {
      for (const b of candidateProvs) {
        matchedCity =
          b.cities.find((c) => c.children.length > 0 && c.name === cRaw) ??
          b.cities.find((c) => c.children.length > 0 && c.normCity && c.normCity === cNorm)
        if (matchedCity) {
          prov = b
          break
        }
      }
    }

    const targets = [dRaw, cRaw].filter(Boolean)
    for (const target of targets) {
      const tNorm = stripCountySuffix(target)
      for (const b of prov ? [prov] : candidateProvs) {
        if (matchedCity) {
          const inCity =
            b.allLeaves.find((ct) => ct.cityCode === matchedCity!.code && ct.name === target) ??
            b.allLeaves.find((ct) => ct.cityCode === matchedCity!.code && ct.normCounty === tNorm)
          if (inCity) return inCity.code
        }
        const inProv =
          b.allLeaves.find((ct) => ct.name === target) ??
          b.allLeaves.find((ct) => ct.normCounty && ct.normCounty === tNorm)
        if (inProv) return inProv.code
      }
    }

    if (addrRaw && prov) {
      const pool = matchedCity
        ? prov.allLeaves.filter((ct) => ct.cityCode === matchedCity!.code)
        : prov.allLeaves
      const hit = pool.find((ct) => ct.name.length >= 2 && addrRaw.includes(ct.name))
      if (hit) return hit.code
    }

    if (matchedCity) return matchedCity.code
    if (prov) return prov.code
    return ''
  }
}
