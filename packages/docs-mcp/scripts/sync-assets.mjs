import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = fileURLToPath(new URL('.', import.meta.url))
const PKG_ROOT = resolve(__dirname, '..')
const REPO_ROOT = resolve(PKG_ROOT, '../..')
const DOCS_DIR = join(REPO_ROOT, 'playground/src/docs')
const DEMOS_DIR = join(REPO_ROOT, 'playground/src/demos')
const OUT_DIR = join(PKG_ROOT, 'dist')

const docs = {}
for (const file of readdirSync(DOCS_DIR).filter((f) => f.endsWith('.md')).sort()) {
  docs[basename(file, '.md')] = readFileSync(join(DOCS_DIR, file), 'utf8')
}

const demos = {}
for (const file of readdirSync(DEMOS_DIR)
  .filter((f) => f.endsWith('.ts') && f !== 'types.ts')
  .sort()) {
  demos[file] = readFileSync(join(DEMOS_DIR, file), 'utf8')
}

mkdirSync(OUT_DIR, { recursive: true })
const outFile = join(OUT_DIR, 'assets.json')
writeFileSync(outFile, JSON.stringify({ docs, demos }, null, 2))
console.log(
  `Synced ${Object.keys(docs).length} docs and ${Object.keys(demos).length} demos into ${outFile}`,
)
