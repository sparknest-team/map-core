import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getChinaAreaOptions } from '@sparknest/area-data'
import * as mapCore from '@sparknest/map-core'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const PKG_ROOT = resolve(__dirname, '..')
const PACKED_ASSETS_PATH = join(PKG_ROOT, 'dist/assets.json')
const REPO_ROOT = resolve(PKG_ROOT, '../..')
const DOCS_DIR = join(REPO_ROOT, 'playground/src/docs')
const DEMOS_DIR = join(REPO_ROOT, 'playground/src/demos')

const DOC_ORDER = [
  'quickstart',
  'coordinates',
  'geocoder',
  'multi-vendor',
  'events-and-security',
  'api-reference',
  'mcp',
]

function loadRawAssets() {
  if (existsSync(DOCS_DIR) && existsSync(DEMOS_DIR)) {
    const docs = {}
    for (const file of readdirSync(DOCS_DIR).filter((f) => f.endsWith('.md'))) {
      docs[basename(file, '.md')] = readFileSync(join(DOCS_DIR, file), 'utf8')
    }
    const demos = {}
    for (const file of readdirSync(DEMOS_DIR).filter((f) => f.endsWith('.ts') && f !== 'types.ts')) {
      demos[file] = readFileSync(join(DEMOS_DIR, file), 'utf8')
    }
    return { docs, demos }
  }
  if (existsSync(PACKED_ASSETS_PATH)) {
    return JSON.parse(readFileSync(PACKED_ASSETS_PATH, 'utf8'))
  }
  throw new Error(
    '[map-core-mcp] documentation assets not found; run `pnpm --filter @sparknest/map-core-mcp build` first',
  )
}

function createTreeLookup(tree) {
  if (typeof mapCore.createAdcodeResolver === 'function') {
    return mapCore.createAdcodeResolver(tree)
  }
  const stripP = (s) =>
    s.trim().replace(/(?:维吾尔自治区|回族自治区|壮族自治区|自治区|特别行政区|省|市)$/u, '')
  const stripC = (s) => s.trim().replace(/(?:自治州|地区|特别行政区|盟|市|林区|县)$/u, '')
  const stripD = (s) =>
    s.trim().length <= 2
      ? s.trim()
      : s.trim().replace(/(?:自治县|自治旗|特区|林区|新区|矿区|市|区|县|旗)$/u, '')

  return ({ province = '', city = '', district = '', address = '' }) => {
    const pNorm = province ? stripP(province) : ''
    const cNorm = city ? stripC(city) : ''
    let prov = pNorm
      ? tree.find((p) => p.label === province || stripP(p.label) === pNorm)
      : undefined
    if (!prov && cNorm) prov = tree.find((p) => stripP(p.label) === cNorm)
    if (!prov && address) prov = tree.find((p) => address.startsWith(p.label) || address.startsWith(stripP(p.label)))
    const candidates = prov ? [prov] : tree
    for (const target of [district, city].filter(Boolean)) {
      const tNorm = stripD(target)
      for (const p of candidates) {
        for (const l2 of p.children ?? []) {
          if (l2.children?.length) {
            const hit =
              l2.children.find((l3) => l3.label === target) ??
              l2.children.find((l3) => stripD(l3.label) === tNorm)
            if (hit) return hit.value
          } else if (l2.label === target || stripD(l2.label) === tNorm) {
            return l2.value
          }
        }
      }
    }
    return prov?.value ?? ''
  }
}

function extractHeadings(markdown) {
  const headings = []
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^(#{1,3})\s+(.+)$/.exec(line.trim())
    if (match) {
      headings.push({ level: match[1].length, text: match[2].trim() })
    }
  }
  return headings
}

function parseDemoMeta(fileName, content) {
  const idMatch = /id:\s*'([^']+)'/.exec(content)
  const titleMatch = /title:\s*'([^']+)'/.exec(content)
  const subMatch = /subtitle:\s*'([^']+)'/.exec(content)
  const tagsMatch = /tags:\s*\[([^\]]*)\]/.exec(content)
  const tags = tagsMatch
    ? Array.from(tagsMatch[1].matchAll(/'([^']+)'/g), (m) => m[1])
    : []
  const fallbackId = basename(fileName, '.ts')
  return {
    id: idMatch?.[1] ?? fallbackId,
    title: titleMatch?.[1] ?? fallbackId,
    subtitle: subMatch?.[1] ?? '',
    tags,
    fileName,
    sourceCode: content,
  }
}

export function createMapCoreCatalog() {
  const raw = loadRawAssets()
  const fallbackAdcodeResolver = createTreeLookup(getChinaAreaOptions())

  const docsMap = new Map()
  for (const [slug, markdown] of Object.entries(raw.docs)) {
    const headings = extractHeadings(markdown)
    const title = headings.find((h) => h.level === 1)?.text ?? slug
    docsMap.set(slug, {
      slug,
      title,
      headings: headings.filter((h) => h.level <= 2).map((h) => h.text),
      markdown,
    })
  }

  const orderedDocs = [
    ...DOC_ORDER.filter((s) => docsMap.has(s)).map((s) => docsMap.get(s)),
    ...Array.from(docsMap.values()).filter((d) => !DOC_ORDER.includes(d.slug)),
  ]

  const demos = Object.entries(raw.demos).map(([fileName, content]) =>
    parseDemoMeta(fileName, content),
  )
  const demosMap = new Map(demos.map((d) => [d.id, d]))

  return {
    packageName: '@sparknest/map-core',
    version: mapCore.VERSION ?? '1.2.1',
    listDocs() {
      return orderedDocs.map(({ slug, title, headings }) => ({ slug, title, headings }))
    },
    getDoc(slug) {
      const doc = docsMap.get(slug)
      if (!doc) {
        throw new Error(
          `Unknown doc slug "${slug}". Available slugs: ${orderedDocs.map((d) => d.slug).join(', ')}`,
        )
      }
      return doc
    },
    listDemos() {
      return demos.map(({ id, title, subtitle, tags, fileName }) => ({
        id,
        title,
        subtitle,
        tags,
        fileName,
      }))
    },
    getDemo(id) {
      const demo = demosMap.get(id)
      if (!demo) {
        throw new Error(
          `Unknown demo id "${id}". Available demos: ${demos.map((d) => d.id).join(', ')}`,
        )
      }
      return demo
    },
    search(query, limit = 8) {
      const q = String(query ?? '').trim().toLowerCase()
      if (!q) {
        return {
          docs: this.listDocs(),
          demos: this.listDemos(),
        }
      }
      const hits = []
      for (const doc of orderedDocs) {
        const lines = doc.markdown.split(/\r?\n/)
        const matchedLines = []
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(q)) {
            matchedLines.push(`L${i + 1}: ${lines[i].trim()}`)
            if (matchedLines.length >= 4) break
          }
        }
        if (doc.title.toLowerCase().includes(q) || matchedLines.length > 0) {
          hits.push({
            kind: 'doc',
            id: doc.slug,
            title: doc.title,
            excerpts: matchedLines,
          })
        }
      }
      for (const demo of demos) {
        const lines = demo.sourceCode.split(/\r?\n/)
        const matchedLines = []
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].toLowerCase().includes(q)) {
            matchedLines.push(`L${i + 1}: ${lines[i].trim()}`)
            if (matchedLines.length >= 4) break
          }
        }
        if (
          demo.title.toLowerCase().includes(q) ||
          demo.subtitle.toLowerCase().includes(q) ||
          matchedLines.length > 0
        ) {
          hits.push({
            kind: 'demo',
            id: demo.id,
            title: demo.title,
            excerpts: matchedLines,
          })
        }
      }
      return hits.slice(0, Math.max(1, Math.min(20, limit)))
    },
    lookupChinaAdcode(query) {
      return (
        fallbackAdcodeResolver({
          province: query.province ?? '',
          city: query.city ?? '',
          district: query.district ?? '',
          address: query.address ?? '',
          lng: 0,
          lat: 0,
          vendor: 'amap',
        }) ?? ''
      )
    },
    convertCoordinates(lng, lat, from, to) {
      return mapCore.tools.transform(lng, lat, from, to)
    },
  }
}
