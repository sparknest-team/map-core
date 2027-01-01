# @sparknest/map-core-mcp

## 1.3.1

### Patch Changes

- Updated dependencies [[`2092902`](https://github.com/sparknest-team/map-core/commit/2092902e44987b27d04e094b86ffd6a9dccc6bfa)]:
  - @sparknest/map-core@1.3.1

## 1.3.0

### Minor Changes

- Sync all documentation guides, 6 runnable TypeScript scenario demos, and coordinate conversion helper (`transformTuple`) to `@sparknest/map-core` v1.3.0.

## 1.2.2

### Patch Changes

- Sync bundled MCP catalog with `@sparknest/map-core@1.2.2`.
- Updated dependencies []:
  - @sparknest/map-core@1.2.2

## 1.2.1

### Patch Changes

- Sync bundled MCP catalog with `@sparknest/map-core@1.2.1`.
- Updated dependencies []:
  - @sparknest/map-core@1.2.1

## 1.2.0

### Minor Changes

- Sync docs, demos, and bundled MCP catalog with `@sparknest/map-core@1.2.0` (unified Glass Pill map controls, `ensureMapCoreStyle`, and standardized `camelCase` map/marker events).
- Updated dependencies []:
  - @sparknest/map-core@1.2.0

## 1.1.0

### Minor Changes

- Sync docs, demos, and bundled MCP catalog with `@sparknest/map-core@1.1.0` (`qqmapgl` WebGL adapter, `WebServiceAPI` notes, and additive `plugins` union).
- Updated dependencies []:
  - @sparknest/map-core@1.1.0

## 1.0.1

### Patch Changes

- Sync docs, demos, and bundled MCP catalog with `@sparknest/map-core@1.0.1` (`MapCoreConfig.apiKey`).
- Updated dependencies []:
  - @sparknest/map-core@1.0.1

## 1.0.0

### Major Changes

- Release 1.0.0 stable across `@sparknest/map-core`, `@sparknest/area-data`, and `@sparknest/map-core-mcp`.

### Patch Changes

- Updated dependencies []:
  - @sparknest/map-core@1.0.0
  - @sparknest/area-data@1.0.0

## 0.1.1

### Patch Changes

- [#4](https://github.com/sparknest-team/map-core/pull/4) [`9a1a6ce`](https://github.com/sparknest-team/map-core/commit/9a1a6cec4db27cad6cdb0a55219304edb38e90b9) Thanks [@sparknest-team](https://github.com/sparknest-team)! - feat: upgrade v0.2 architecture, 4-vendor coordinateType, pluggable adcodeResolver, Vite docs site, and MCP server
  
  - **Zero external CSS**: Auto-inject Tencent custom `InfoWindow` styles at runtime via `ensureInfoWindowStyle(nonce?)` and remove `./style` CSS export.
  - **Strict standard APIs**: Remove legacy `formLngLatToPixel` typo alias in favor of `fromLngLatToPixel` / `fromPixelToLngLat`; add generic typing to `MapEventBridge` and `fillColor` / `fillOpacity` to `IPolygonAdapter`.
  - **Universal 4-vendor `coordinateType`**: Support `'wgs84' | 'gcj02' | 'bd09'` across `amap`, `qqmap`, `google` (defaults to raw `'wgs84'`), and `bmapgl` (defaults to `'gcj02'`).
  - **Two-tier Geocoder & pluggable `adcodeResolver`**: Remove `src/request/` in favor of `geocoder.handler` + built-in client JSAPI `Geocoder` + `createAdcodeResolver(options, { fieldNames })` compatible with `@sparknest/area-data` and SparkNest `Cascader` trees.
  - **Standalone `@sparknest/area-data` & `@sparknest/map-core-mcp`**: Add `{ value, label, children }` China division fallback package and self-contained MCP server (`npx -y @sparknest/map-core-mcp`), plus `oxlint` and pure-TypeScript Vite docs & multi-scenario demo site.
- Updated dependencies [[`9a1a6ce`](https://github.com/sparknest-team/map-core/commit/9a1a6cec4db27cad6cdb0a55219304edb38e90b9)]:
  - @sparknest/map-core@0.2.0
  - @sparknest/area-data@0.1.1
