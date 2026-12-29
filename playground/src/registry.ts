import quickstartMd from './docs/quickstart.md?raw'
import coordinatesMd from './docs/coordinates.md?raw'
import geocoderMd from './docs/geocoder.md?raw'
import multiVendorMd from './docs/multi-vendor.md?raw'
import eventsSecurityMd from './docs/events-and-security.md?raw'
import apiReferenceMd from './docs/api-reference.md?raw'
import mcpMd from './docs/mcp.md?raw'

import { basicMapDemo } from './demos/basic-map'
import basicMapRaw from './demos/basic-map.ts?raw'
import { reverseGeocoderDemo } from './demos/reverse-geocoder'
import reverseGeocoderRaw from './demos/reverse-geocoder.ts?raw'
import { searchSuggestDemo } from './demos/search-suggest'
import searchSuggestRaw from './demos/search-suggest.ts?raw'
import { overlaysGeometryDemo } from './demos/overlays-geometry'
import overlaysGeometryRaw from './demos/overlays-geometry.ts?raw'
import { coordinateModesDemo } from './demos/coordinate-modes'
import coordinateModesRaw from './demos/coordinate-modes.ts?raw'
import { multiVendorDemo } from './demos/multi-vendor'
import multiVendorRaw from './demos/multi-vendor.ts?raw'
import type { DemoDefinition } from './demos/types'

export interface DocEntry {
  slug: string
  title: string
  badge?: string
  markdown: string
}

export interface DemoEntry {
  definition: DemoDefinition
  sourceCode: string
  fileName: string
}

export const DOC_ENTRIES: DocEntry[] = [
  { slug: 'quickstart', title: '快速上手', badge: 'Guide', markdown: quickstartMd },
  { slug: 'coordinates', title: '坐标系与四端转换', badge: 'CRS', markdown: coordinatesMd },
  { slug: 'geocoder', title: '逆地理解析与 adcode', badge: 'Core', markdown: geocoderMd },
  { slug: 'multi-vendor', title: '多厂商并存与状态机', markdown: multiVendorMd },
  { slug: 'events-and-security', title: '事件桥与安全规范', markdown: eventsSecurityMd },
  { slug: 'api-reference', title: '标准 API 手册', badge: 'API', markdown: apiReferenceMd },
  { slug: 'mcp', title: 'MCP 服务接入', badge: 'AI', markdown: mcpMd },
]

export const DEMO_ENTRIES: DemoEntry[] = [
  { definition: basicMapDemo, sourceCode: basicMapRaw, fileName: 'basic-map.ts' },
  { definition: reverseGeocoderDemo, sourceCode: reverseGeocoderRaw, fileName: 'reverse-geocoder.ts' },
  { definition: searchSuggestDemo, sourceCode: searchSuggestRaw, fileName: 'search-suggest.ts' },
  { definition: overlaysGeometryDemo, sourceCode: overlaysGeometryRaw, fileName: 'overlays-geometry.ts' },
  { definition: coordinateModesDemo, sourceCode: coordinateModesRaw, fileName: 'coordinate-modes.ts' },
  { definition: multiVendorDemo, sourceCode: multiVendorRaw, fileName: 'multi-vendor.ts' },
]
