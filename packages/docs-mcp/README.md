# @sparknest/map-core-mcp

`@sparknest/map-core` 官方 Model Context Protocol (MCP) 服务包。无需自备服务器或域名，直接通过 npm `npx` 启动（要求本机安装 Node.js `>=20.0.0`，仓库 CI 基准版本为 `26.13.1`）。

## 快速接入（Cursor / Claude Desktop / Windsurf / Antigravity）

```json
{
  "mcpServers": {
    "sparknest-map-core": {
      "command": "npx",
      "args": ["-y", "@sparknest/map-core-mcp"]
    }
  }
}
```

## 内置 Tools

- `list_docs` / `get_doc` / `search_docs`：查询 `@sparknest/map-core` 全部指南与标准 API 手册。
- `list_demos` / `get_demo`：获取经过 TypeScript 严格校验的 6 大完整场景示例源码。
- `convert_coordinates`：调用 `tools.transform` 精确执行 `wgs84 / gcj02 / bd09` 互转。
- `lookup_china_adcode`：基于 `@sparknest/area-data` 静态兜底快照查询中国省市区 6 位 `adcode`。

## License

MIT
