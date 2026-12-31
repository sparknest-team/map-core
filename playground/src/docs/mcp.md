# MCP 服务接入（`@sparknest/map-core-mcp`）

```bash
npx -y @sparknest/map-core-mcp
```

要求本机 Node.js `>=20.0.0`。提供以下工具：

- `list_docs` / `get_doc` / `search_docs`：查询 v1.3 全部指南、迁移说明与 API 手册。
- `list_demos` / `get_demo`：获取 6 大独立可运行 TypeScript 场景源码。
- `lookup_china_adcode`：离线查询中国 6 位 GB/T 2260 行政区划码。
- `convert_coordinates`：基于 `@sparknest/map-core` `transformTuple` 转换 `wgs84` / `gcj02` / `bd09`。
