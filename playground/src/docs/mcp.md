# MCP 服务接入

仓库提供了独立发布的 Model Context Protocol 服务包 `@sparknest/map-core-mcp`（位于 `packages/docs-mcp`）。

- **零域名与服务器成本**：直接随 Changesets 自动发布到 npm，外部开发者通过 `npx -y @sparknest/map-core-mcp` 一行即可启动，主包 `@sparknest/map-core` 保持 100% 零运行时依赖。
- **运行环境要求**：开发者本机安装 Node.js `>=20.0.0`（仓库 `.nvmrc` 与 CI 固定构建基准版本为 `26.13.1`）。业务线上浏览器产物**无需安装**此包。

## 客户端 `mcpServers` 配置（推荐 npm `npx` 方式）

在 Cursor（`.cursor/mcp.json`）、Claude Desktop、Windsurf 或 Antigravity 的 MCP 配置文件中添加：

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

若在本仓库本地调试未发布改动，也可直接指向本地入口：

```json
{
  "mcpServers": {
    "sparknest-map-core-local": {
      "command": "node",
      "args": ["/path/to/map-core/packages/docs-mcp/src/cli.mjs"]
    }
  }
}
```

## 提供的 MCP Tools 清单

| Tool 名称 | 参数 | 功能说明 |
| --- | --- | --- |
| `list_docs` | 无 | 列出 `@sparknest/map-core` 全部指南与 API 文档目录与章节标题 |
| `get_doc` | `{ slug: string }` | 读取指定专题文档的完整 Markdown 内容（如 `quickstart`、`coordinates`、`geocoder`、`api-reference`） |
| `search_docs` | `{ query: string, limit?: number }` | 在所有指南文档与 TypeScript 场景示例源码中进行关键词全文检索 |
| `list_demos` | 无 | 列出全部独立可运行的 TypeScript 场景示例（ID、标题、适用特性标签） |
| `get_demo` | `{ id: string }` | 获取指定场景示例的完整 TypeScript 源码（与文档站实时运行源码 100% 同源） |
| `lookup_china_adcode` | `{ province?, city?, district?, address? }` | 基于 `@sparknest/area-data` 静态兜底快照查询中国省市区 6 位 `adcode` |
| `convert_coordinates` | `{ lng: number, lat: number, from: 'wgs84' \| 'gcj02' \| 'bd09', to: 'wgs84' \| 'gcj02' \| 'bd09' }` | 调用 `tools.transform` 精确执行 `WGS-84 / GCJ-02 / BD-09` 坐标互转 |
