---
"@sparknest/map-core": minor
"@sparknest/area-data": patch
"@sparknest/map-core-mcp": patch
---

feat: upgrade v0.2 architecture, 4-vendor coordinateType, pluggable adcodeResolver, Vite docs site, and MCP server

- **Zero external CSS**: Auto-inject Tencent custom `InfoWindow` styles at runtime via `ensureInfoWindowStyle(nonce?)` and remove `./style` CSS export.
- **Strict standard APIs**: Remove legacy `formLngLatToPixel` typo alias in favor of `fromLngLatToPixel` / `fromPixelToLngLat`; add generic typing to `MapEventBridge` and `fillColor` / `fillOpacity` to `IPolygonAdapter`.
- **Universal 4-vendor `coordinateType`**: Support `'wgs84' | 'gcj02' | 'bd09'` across `amap`, `qqmap`, `google` (defaults to raw `'wgs84'`), and `bmapgl` (defaults to `'gcj02'`).
- **Two-tier Geocoder & pluggable `adcodeResolver`**: Remove `src/request/` in favor of `geocoder.handler` + built-in client JSAPI `Geocoder` + `createAdcodeResolver(options, { fieldNames })` compatible with `@sparknest/area-data` and SparkNest `Cascader` trees.
- **Standalone `@sparknest/area-data` & `@sparknest/map-core-mcp`**: Add `{ value, label, children }` China division fallback package and self-contained MCP server (`npx -y @sparknest/map-core-mcp`), plus `oxlint` and pure-TypeScript Vite docs & multi-scenario demo site.
