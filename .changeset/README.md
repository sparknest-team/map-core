# Changesets

在提交功能或修复 MR 时，在根目录执行：

```bash
pnpm changeset
```

选择 `@sparknest/map-core` 与语义化版本级别（`patch` / `minor` / `major`）并填写变更说明，将生成的 `.changeset/*.md` 一并提交到 MR。

- MR 合入 `main` 后，`release.yml` 会自动创建/更新版本变更 PR（`chore(release): version packages and update changelogs`）；
- 版本 PR 合入 `main`（或直接在 MR 中升级 `packages/map-core/package.json` 版本号并合入 `main`）后，`publish.yml` 会自动构建、发布到 npm、推送 Git Tag 并创建 GitHub Release。
