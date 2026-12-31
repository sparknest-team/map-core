# @sparknest/map-core

## 1.2.2

### Patch Changes

- Use settled native events for `moveEnd` (`amap` `moveend`, `qqmap` / `google` `idle` with center deduplication) and debounce WebGL `qqmapgl` `zoomEnd` (`zoom_changed`, 80ms) to eliminate mid-drag and animation event storms.
- Disable animations and lock center across `setZoom` / `setCenter` (`amap`, `bmapgl`, `qqmap`, `qqmapgl`, `google`), plus add a one-shot post-`zoomEnd` center anchor in `MapControlsManager`.
- Fix `google/Map` `moveEnd` comparison bug where `getCenter()` mutated cached `this.center` before equality check.

## 1.2.1

### Patch Changes

- Lock map center coordinates during zoom control `+` / `−` actions and `setZoom` calls (`qqmapgl` & `amap`), and isolate full pointer/mouse/touch event propagation on control surfaces so hovering or clicking controls never shifts the map focal point.

## 1.2.0

### Minor Changes

- Unconditionally disable all native vendor UI controls across `amap`, `qqmap`, `qqmapgl`, `google`, and `bmapgl` (including removing `'ToolBar'` from `DEFAULT_AMAP_PLUGINS`, legacy `IMapAdapter` control fields, and `IMap.addControl`).
- Implement unified self-rendered Glass Pill map controls inside `@sparknest/map-core` (`controls?: boolean | MapControlsConfig`, `map.setControls`, `map.getControls`, `map.locate`, `map.setFullscreen`, `map.isFullscreen`):
  - Default enabled: `locate` (browser geolocation with automatic WGS-84 to `coordinateType` conversion and `MapLocateError` callbacks/events) and `zoom` (`bottom-right`); optional `scale` (`bottom-left`) and `fullscreen` (`top-right` with CSS viewport fallback).
  - Auto-inject styles via `ensureMapCoreStyle(nonce?)` with Light / Dark skins that automatically inherit Cedar (`--c-sys-*`) and Maple (`--mp-sys-*`) theme tokens across all built-in and `fromSeed` presets, plus `--sparknest-map-control-*` CSS custom properties.
- Standardize all `IMap` and `IMarker` event names to strict `camelCase` (`click`, `moveEnd`, `zoomEnd`, `tilesLoaded`, `locate`, `locateError`, `fullscreenChange`, `moving`).

## 1.1.0

### Minor Changes

- Add `qqmapgl` (Tencent Map JavaScript API GL / `TMap`) vendor adapter alongside lightweight 2D `qqmap`:
  - Map-scoped unified `TMap.MultiMarker` layer pooling (deduplicated `MarkerStyle`s and per-geometry event routing) plus `TMap.DOMOverlay` custom HTML markers, `MultiPolyline`, `MultiPolygon`, and `InfoWindow`.
  - Built-in `TMap.service.Suggestion` & `TMap.service.Geocoder` with native real-time 6-digit `adcode` output and actionable `WebServiceAPI` domain whitelist diagnostics.
- Upgrade `config.plugins` to additive union semantics across `amap` (`plugin=`, with runtime incremental `AMap.plugin` loading when already initialized), `qqmap` (`libraries=`), `qqmapgl` (`libraries=`), and `google` (`libraries=`) without overwriting built-in geocoder/search defaults.
- Harden SDK loader readiness and retry recovery: wait for vendor global callbacks / script `load` completion before resolving sub-libraries, clean up failed or timed-out `<script>` tags on retry, and seamlessly fall back to 2D `qq.maps.Geocoder` when `TMap.service.Geocoder` lacks `WebServiceAPI` domain whitelist permissions.

## 1.0.1

### Patch Changes

- Rename `MapCoreConfig.key` to `MapCoreConfig.apiKey` (`apiKey + securityJsCode`) to align with Vue/React UI component props and avoid framework reserved `key` collisions.

## 1.0.0

### Major Changes

- Release 1.0.0 stable across `@sparknest/map-core`, `@sparknest/area-data`, and `@sparknest/map-core-mcp`.

## 0.2.0

### Minor Changes

- [#4](https://github.com/sparknest-team/map-core/pull/4) [`9a1a6ce`](https://github.com/sparknest-team/map-core/commit/9a1a6cec4db27cad6cdb0a55219304edb38e90b9) Thanks [@sparknest-team](https://github.com/sparknest-team)! - feat: upgrade v0.2 architecture, 4-vendor coordinateType, pluggable adcodeResolver, Vite docs site, and MCP server
  
  - **Zero external CSS**: Auto-inject Tencent custom `InfoWindow` styles at runtime via `ensureInfoWindowStyle(nonce?)` and remove `./style` CSS export.
  - **Strict standard APIs**: Remove legacy `formLngLatToPixel` typo alias in favor of `fromLngLatToPixel` / `fromPixelToLngLat`; add generic typing to `MapEventBridge` and `fillColor` / `fillOpacity` to `IPolygonAdapter`.
  - **Universal 4-vendor `coordinateType`**: Support `'wgs84' | 'gcj02' | 'bd09'` across `amap`, `qqmap`, `google` (defaults to raw `'wgs84'`), and `bmapgl` (defaults to `'gcj02'`).
  - **Two-tier Geocoder & pluggable `adcodeResolver`**: Remove `src/request/` in favor of `geocoder.handler` + built-in client JSAPI `Geocoder` + `createAdcodeResolver(options, { fieldNames })` compatible with `@sparknest/area-data` and SparkNest `Cascader` trees.
  - **Standalone `@sparknest/area-data` & `@sparknest/map-core-mcp`**: Add `{ value, label, children }` China division fallback package and self-contained MCP server (`npx -y @sparknest/map-core-mcp`), plus `oxlint` and pure-TypeScript Vite docs & multi-scenario demo site.

## 0.1.1

### Patch Changes

- [#1](https://github.com/sparknest-team/map-core/pull/1) [`64c636d`](https://github.com/sparknest-team/map-core/commit/64c636d7720765a7e2828f6e8d2e85a14ef77805) Thanks [@sparknest-team](https://github.com/sparknest-team)! - chore: enable automated Changesets and GitHub OIDC npm publishing pipeline
