import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { createMapCoreMcpServer } from '../src/server.mjs'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

test('@sparknest/map-core-mcp bundles self-contained assets and exposes all 7 MCP tools', async () => {
  assert.equal(
    existsSync(resolve(__dirname, '../dist/assets.json')),
    true,
    'dist/assets.json must be built for standalone npx execution',
  )

  const { server } = createMapCoreMcpServer()
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'test-client', version: '1.0.0' })

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])

  try {
    const toolsRes = await client.listTools()
    const names = toolsRes.tools.map((t) => t.name).sort()
    assert.deepEqual(names, [
      'convert_coordinates',
      'get_demo',
      'get_doc',
      'list_demos',
      'list_docs',
      'lookup_china_adcode',
      'search_docs',
    ])

    const docsRes = await client.callTool({ name: 'list_docs', arguments: {} })
    const docsPayload = JSON.parse(docsRes.content[0].text)
    assert.equal(docsPayload.package, '@sparknest/map-core')
    assert.ok(docsPayload.docs.some((d) => d.slug === 'quickstart'))
    assert.ok(docsPayload.docs.some((d) => d.slug === 'geocoder'))

    const geoDoc = await client.callTool({
      name: 'get_doc',
      arguments: { slug: 'geocoder' },
    })
    assert.match(geoDoc.content[0].text, /adcodeResolver/)

    const demosRes = await client.callTool({ name: 'list_demos', arguments: {} })
    const demos = JSON.parse(demosRes.content[0].text)
    assert.equal(demos.length, 6)

    const demoSource = await client.callTool({
      name: 'get_demo',
      arguments: { id: 'coordinate-modes' },
    })
    assert.match(demoSource.content[0].text, /DEFAULT_VENDOR_CRS/)

    const searchRes = await client.callTool({
      name: 'search_docs',
      arguments: { query: 'createAdcodeResolver', limit: 5 },
    })
    const hits = JSON.parse(searchRes.content[0].text)
    assert.ok(hits.length >= 1)

    const adcodeRes = await client.callTool({
      name: 'lookup_china_adcode',
      arguments: { province: '河南省', district: '济源市' },
    })
    assert.equal(JSON.parse(adcodeRes.content[0].text).adcode, '419001')

    const crsRes = await client.callTool({
      name: 'convert_coordinates',
      arguments: { lng: 116.404, lat: 39.915, from: 'bd09', to: 'gcj02' },
    })
    const crsJson = JSON.parse(crsRes.content[0].text)
    assert.ok(crsJson.output[0] < 116.404)
  } finally {
    await client.close()
    await server.close()
  }
})
