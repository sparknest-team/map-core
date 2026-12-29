import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { createMapCoreCatalog } from './catalog.mjs'

export function createMapCoreMcpServer() {
  const catalog = createMapCoreCatalog()
  const server = new McpServer({
    name: '@sparknest/map-core-mcp',
    version: catalog.version,
  })

  const text = (value) => ({ type: 'text', text: value })

  server.registerTool(
    'list_docs',
    {
      description:
        'List all @sparknest/map-core documentation guides, API manuals, slugs, and section headings.',
      inputSchema: {},
    },
    () => ({
      content: [
        text(
          JSON.stringify(
            {
              package: catalog.packageName,
              version: catalog.version,
              docs: catalog.listDocs(),
            },
            null,
            2,
          ),
        ),
      ],
    }),
  )

  server.registerTool(
    'get_doc',
    {
      description:
        'Read the full Markdown documentation of a @sparknest/map-core topic by slug (e.g. quickstart, coordinates, geocoder, multi-vendor, events-and-security, api-reference, mcp).',
      inputSchema: {
        slug: z.string().min(1).describe('Doc slug from list_docs'),
      },
    },
    ({ slug }) => {
      const doc = catalog.getDoc(slug)
      return { content: [text(doc.markdown)] }
    },
  )

  server.registerTool(
    'search_docs',
    {
      description:
        'Full-text keyword search across all @sparknest/map-core Markdown guides, API docs, and standalone TypeScript demo sources.',
      inputSchema: {
        query: z.string().default('').describe('Keyword to search (e.g. adcode, coordinateType, InfoWindow)'),
        limit: z.number().int().min(1).max(20).optional().default(8),
      },
    },
    ({ query, limit }) => ({
      content: [text(JSON.stringify(catalog.search(query, limit), null, 2))],
    }),
  )

  server.registerTool(
    'list_demos',
    {
      description:
        'List all standalone, runnable TypeScript scenario demos for @sparknest/map-core.',
      inputSchema: {},
    },
    () => ({
      content: [text(JSON.stringify(catalog.listDemos(), null, 2))],
    }),
  )

  server.registerTool(
    'get_demo',
    {
      description:
        'Get the exact standalone TypeScript source code of a @sparknest/map-core demo by id (e.g. basic-map, reverse-geocoder, search-suggest, overlays-geometry, coordinate-modes, multi-vendor).',
      inputSchema: {
        id: z.string().min(1).describe('Demo id from list_demos'),
      },
    },
    ({ id }) => {
      const demo = catalog.getDemo(id)
      return {
        content: [
          text(`// ${demo.fileName} — ${demo.title}: ${demo.subtitle}\n${demo.sourceCode}`),
        ],
      }
    },
  )

  server.registerTool(
    'lookup_china_adcode',
    {
      description:
        'Offline lookup of China 6-digit GB/T 2260 administrative division code (adcode) from province / city / district / address.',
      inputSchema: {
        province: z.string().optional().describe('Province or municipality name, e.g. 上海市, 河南省'),
        city: z.string().optional().describe('City name, e.g. 上海市, 仙桃市'),
        district: z.string().optional().describe('District or county name, e.g. 黄浦区, 济源市'),
        address: z.string().optional().describe('Optional full Chinese address string'),
      },
    },
    (query) => {
      const adcode = catalog.lookupChinaAdcode(query)
      return {
        content: [text(JSON.stringify({ query, adcode }, null, 2))],
      }
    },
  )

  server.registerTool(
    'convert_coordinates',
    {
      description:
        'Convert geographic coordinates between wgs84, gcj02, and bd09 using @sparknest/map-core tools.transform.',
      inputSchema: {
        lng: z.number().describe('Longitude'),
        lat: z.number().describe('Latitude'),
        from: z.enum(['wgs84', 'gcj02', 'bd09']).describe('Source coordinate system'),
        to: z.enum(['wgs84', 'gcj02', 'bd09']).describe('Target coordinate system'),
      },
    },
    ({ lng, lat, from, to }) => {
      const [outLng, outLat] = catalog.convertCoordinates(lng, lat, from, to)
      return {
        content: [
          text(
            JSON.stringify(
              { input: [lng, lat], from, to, output: [outLng, outLat] },
              null,
              2,
            ),
          ),
        ],
      }
    },
  )

  return { server, catalog }
}
