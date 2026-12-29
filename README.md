# map-core

`@sparknest` scope 下地图核心 SDK 的 monorepo。

## 定位

- 存放从内部私有包脱敏重构而来的公有 SDK（核心包：`@sparknest/map-core`，多厂商地图适配层）。
- 与 `cedar-design-web` / `maple-design-mobile` 组件库解耦：组件库以 optional peerDependency 方式接入，本仓库可独立发布。
- 原则：代码零秘密——所有密钥、内部端点由使用方在运行时注入，包内不携带。

## 结构

```
packages/
  map-core/        # @sparknest/map-core：多厂商地图适配层（amap / qqmap / google / bmapgl）
scripts/
  desensitize-transform.mjs   # 一次性脱敏转换脚本（记录替换映射，不参与构建）
```

## 工具链

- 包管理：pnpm@10.23.0（与工作区其他仓库一致，不混用 npm/yarn）
- 版本管理：changesets
- 语言：TypeScript，零 runtime 依赖

## 使用

```bash
pnpm install
pnpm build      # 构建全部包
pnpm test       # 运行全部测试
```
