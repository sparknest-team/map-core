#!/usr/bin/env node
/**
 * 一次性脱敏转换脚本：将拷贝自内部包的厂商适配层源码做机械替换。
 * - MapService 静态引用 → getVendorNamespace(vendor) 注册表注入
 * - oss-map-wrapper → sparknest-map-wrapper
 * - NioInfoWindow → OverlayInfoWindow
 * 转换完成后本脚本不再需要参与构建。
 */
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = new URL('../packages/map-core/src/map', import.meta.url).pathname
const VENDOR_STATIC_MAP = {
  amap: [
    ['MapService.mVendorAMap', "getVendorNamespace('amap')"],
  ],
  qqmap: [
    ['MapService.mVendorQQ', "getVendorNamespace('qqmap')"],
  ],
  google: [
    ['MapService.mVendorGoogle', "getVendorNamespace('google')"],
  ],
  bmapgl: [
    ['MapService.mVendorBMapGL', "getVendorNamespace('bmapgl')"],
  ],
}
const MAP_SERVICE_IMPORT = /import \{ ?MapService ?\} from '\.\.\/MapService'\n/

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return walk(full)
    return full.endsWith('.ts') ? [full] : []
  })
}

let changed = 0
for (const vendor of Object.keys(VENDOR_STATIC_MAP)) {
  const vendorDir = join(ROOT, vendor)
  for (const file of walk(vendorDir)) {
    let src = readFileSync(file, 'utf8')
    const before = src
    const usesGetBounds = src.includes('MapService.getBoundsFromPoints')

    if (MAP_SERVICE_IMPORT.test(src)) {
      src = src.replace(
        MAP_SERVICE_IMPORT,
        "import { getVendorNamespace } from '../vendor-ns'\n",
      )
    } else if (src.includes('MapService')) {
      throw new Error(`unexpected MapService import shape in ${relative(ROOT, file)}`)
    }
    for (const [from, to] of VENDOR_STATIC_MAP[vendor]) {
      src = src.split(from).join(to)
    }
    if (usesGetBounds) {
      src = src
        .replace(
          "import { getVendorNamespace } from '../vendor-ns'\n",
          "import { getVendorNamespace } from '../vendor-ns'\nimport { getBoundsFromPoints } from '../base/bounds'\n",
        )
        .split('MapService.getBoundsFromPoints(')
        .join(`getBoundsFromPoints('${vendor}', `)
    }
    src = src.split('oss-map-wrapper').join('sparknest-map-wrapper')
    src = src.split('NioInfoWindow').join('OverlayInfoWindow')

    if (src !== before) {
      writeFileSync(file, src)
      changed++
      console.log('transformed:', relative(ROOT, file))
    }
  }
}
console.log(`\n${changed} files transformed.`)
const residual = walk(ROOT).filter((f) => readFileSync(f, 'utf8').includes('MapService'))
if (residual.length) {
  console.error('RESIDUAL MapService refs:', residual.map((f) => relative(ROOT, f)))
  process.exit(1)
}
console.log('no residual MapService references.')
