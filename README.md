# map-core

`@sparknest` scope 下地图核心 SDK 与配套数据包、MCP 服务的 monorepo。

## 包结构

```text
packages/
  map-core/        # @sparknest/map-core：多厂商地图核心 SDK（零运行时依赖、零外部 CSS、零内置静态字典）
  area-data/       # @sparknest/area-data：中国省/市/区县标准 { value, label, children } 树形兜底包（兼容 SparkNest Cascader 与 map-core）
  docs-mcp/        # @sparknest/map-core-mcp：独立 MCP 服务（npx -y @sparknest/map-core-mcp，要求 Node >=20.0.0）
playground/        # 纯 TypeScript + Vite 在线文档与 6 大多场景交互式实测站（private）
```

## 工具链与运行环境

- Node 基准版本：`.nvmrc` 与 GitHub Actions CI 锁定 `26.13.1`（发布包兼容 `>=20.0.0`）
- 包管理：`pnpm@10.23.0`
- 质量门禁：`oxlint` + `typescript` + `vitest` + `tsup` + `vite`
- 自动发版：`changesets` + GitHub Actions OIDC Trusted Publishing

## 本地开发与调试

```bash
pnpm install
pnpm quality    # 一键校验 lint + typecheck + build:lib + 全包单测 + build:doc
pnpm dev        # 启动本地 Vite 文档与多场景实测站（http://localhost:5179）
pnpm mcp        # 本地启动 MCP 服务
```
