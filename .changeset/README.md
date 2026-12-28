# Changesets

本仓库使用 [Changesets](https://github.com/changesets/changesets) 管理各包的版本和发布日志。创建变更说明时，请遵循仓库统一的 [Changeset 写法](../CONTRIBUTING.md#changeset-写法)，其中包含多项变更的二级列表示例。

## 发布日志分类

Changeset 描述首行使用类型前缀，插件会在 `Major Changes`、`Minor Changes`、`Patch Changes` 标题下按类型分组。

| 前缀                              | 日志分组      |
| --------------------------------- | ------------- |
| `feat!:`、`fix!:` 等带 `!` 的类型 | 💥 破坏性变更 |
| `deprecate:`                      | 📣 废弃通知   |
| `feat:`                           | ✨ 新功能     |
| `fix:`、`bug:`                    | 🐛 Bug 修复   |
| `perf:`                           | ⚡ 性能优化   |
| `chore(deps):`                    | 📦 依赖更新   |
| 其他前缀或无前缀                  | 🛠️ 其他变更   |

支持 `feat(editor):`、`fix(parser):` 等 scope。当前 `0.x` 版本需要不兼容调整时，可选择 `minor` 升版并在描述中使用 `feat!:` 或 `fix!:`。废弃通知应说明替代方式，并在确定移除版本后注明计划。

```markdown
---
'cherry-markdown': patch
---

fix(editor): 修复选区恢复后的光标定位。
```

提交改动时运行 `pnpm changeset`。根脚本通过 `pnpm dlx` 调用固定版本的 Changesets CLI，首次使用或缓存未命中时需要访问 npm registry。Release 工作流通过现有的 `pnpm changeset-version` 执行标准 `changeset version`，生成分组日志。


## 内部依赖联动发布

配置 `updateInternalDependents: "always"` 后，内部依赖更新时，依赖方即使仍满足原有版本范围，也会自动加入发布计划并至少升一个 `patch`，保留各包独立版本号和已有的更高升版声明

Client 和 VSCode 插件均在 `dependencies` 中声明 `cherry-markdown`，核心更新会使两者重新打包发布；相关 CHANGELOG 由日志插件生成依赖更新条目，不复制核心包的全部修复描述

该配置对整个仓库生效，包括 Milkdown 等符合规则的内部依赖方；仅在 `devDependencies` 中声明的依赖不会触发依赖方升版

Release 工作流继续调用 `pnpm changeset-version`，直接执行标准 `changeset version`，不需要自定义升版脚本
