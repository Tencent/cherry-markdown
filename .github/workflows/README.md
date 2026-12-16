# Cherry Markdown 工作流导航

三个产品独立构建。Playground 完成后触发站点部署，Client 和 VSCode Plugin 各自完成后触发一次下载评论更新。

```mermaid
flowchart TD
  PR[Pull request] --> Checks[代码检查、测试、包体积]
  PR --> P["PR Preview: Playground"]
  PR -->|路径匹配| C["PR Preview: Client"]
  PR -->|路径匹配| V["PR Preview: VSCode Plugin"]
  P -->|workflow_run| D["PR Preview: Playground Deploy"]
  D --> S[Surge 和预览评论]
  C -->|workflow_run| A["PR Preview: Client Comment"]
  V -->|workflow_run| B["PR Preview: VSCode Plugin Comment"]
  PR --> PK[pkg-pr-new 预览包]
  PR -->|路径匹配| N[npm dev 试发布]
  M[合并到 dev 且涉及核心包] --> Dev[npm dev 发布]
  Main[推送 main] --> Release[Changesets 和正式发布]
  Main --> Pages[GitHub Pages]
```

## PR 检查

| 入口文件 | 范围和职责 |
| --- | --- |
| [`pr-ci.yml`](./pr-ci.yml) | PR 和推送到 main、dev 时，在 Node 版本矩阵中执行工具链检查、lint、类型检查、构建及产物测试。 |
| [`pr-test.yml`](./pr-test.yml) | 目标为 main 或 dev 且命中路径时运行单元测试与 Milkdown 浏览器测试。由 milkdown-browser-consumer 汇总两个任务的结果。 |
| [`pr-changeset-check.yml`](./pr-changeset-check.yml) | 检查 Changeset。添加或移除标签也会触发。 |
| [`pr-spell-check.yml`](./pr-spell-check.yml) | 调用外部共享拼写检查。 |
| [`pr-compressed-size.yml`](./pr-compressed-size.yml) | PR 打开或更新时比较压缩体积。 |

## 产品预览

| 入口文件 | 构建工作流 | 触发范围 |
| --- | --- | --- |
| [`pr-preview-playground.yml`](./pr-preview-playground.yml) | [`reusable-playground-build.yml`](./reusable-playground-build.yml) | PR 打开、推送新提交或重新打开时。 |
| [`pr-preview-client.yml`](./pr-preview-client.yml) | [`reusable-client-build.yml`](./reusable-client-build.yml) | 同上，且涉及核心包、Client、Client 入口或对应构建工作流。 |
| [`pr-preview-vscode.yml`](./pr-preview-vscode.yml) | [`reusable-vscode-plugin.yml`](./reusable-vscode-plugin.yml) | 与 Playground 的事件相同，且涉及核心包、插件、插件入口或对应构建工作流。 |

### 部署和评论

| 发布入口 | 更新条件 |
| --- | --- |
| [`pr-preview-playground-deploy.yml`](./pr-preview-playground-deploy.yml) | Playground 构建成功后部署到 Surge。工具与站点产物分目录存放，只有发布步骤使用 Surge 令牌。部署成功后更新预览链接和提交短 SHA。 |
| [`pr-preview-client-comment.yml`](./pr-preview-client-comment.yml) | Client 使用 `fail-fast: false`。部分平台失败时保留 CI 失败状态，评论注明有任务失败，并列出本次已上传且未过期的安装包。 |
| [`pr-preview-vscode-comment.yml`](./pr-preview-vscode-comment.yml) | 仅在 VSCode Plugin 构建成功且本次存在未过期的 VSIX 时更新下载链接。 |

三个入口分别监听默认分支上的 `workflow_run` 事件，不检出 PR 代码。同一产品、来源仓库和分支的任务串行处理。调整构建入口名称或路径时，同步检查对应的监听列表与来源判断。

两个下载评论入口只读取本次运行的产物元数据。构建被取消或没有可用产物时保留原评论。

### PR 归属与权限

1. [`reusable-preview-verify-pr.yml`](./reusable-preview-verify-pr.yml) 优先使用 GitHub 关联的 PR 编号。关联为空时（例如 fork PR），从本次运行的 `pr-id` 产物读取候选编号。Playground 自行上传该产物，另外两个入口调用 [`reusable-preview-pr-id.yml`](./reusable-preview-pr-id.yml) 上传。
2. 只读任务查询 PR，核对打开状态、目标仓库、来源仓库、分支和提交 SHA。校验未通过时跳过发布和评论。
3. [`reusable-preview-comment.yml`](./reusable-preview-comment.yml) 单独使用机器人令牌，写入前复核 PR 状态和 SHA。只更新机器人自己发布且标记匹配的评论。

排查预览延迟时，依次检查上游运行 ID、归属校验结果、部署步骤和评论 SHA。更新默认分支的发布逻辑后，使用新构建验证完整链路。

## 包预览、发布与同步

| 入口文件 | 触发范围与下游 |
| --- | --- |
| [`pr-preview-pkg.yml`](./pr-preview-pkg.yml) | 面向 main 或 dev 的 PR，通过 pkg-pr-new 发布核心包、小程序和 Milkdown 预览包。 |
| [`pr-npm-dev-preview.yml`](./pr-npm-dev-preview.yml) | 匹配路径的 PR 调用 [`reusable-npm-dev-preview.yml`](./reusable-npm-dev-preview.yml)，执行 npm 发布预演。 |
| [`merge-dev-preview.yml`](./merge-dev-preview.yml) | 涉及核心包的 PR 合入 dev 后调用 [`reusable-npm-dev-preview.yml`](./reusable-npm-dev-preview.yml)，发布 npm dev 版本并更新安装说明。 |
| [`release.yml`](./release.yml) | 推送 main 后按 Changesets 结果分发任务。核心包、小程序、Milkdown 使用 [`reusable-npm-release.yml`](./reusable-npm-release.yml)。Client 与插件复用产品构建工作流的 release 模式。另有 main 到 dev 的同步任务。 |
| [`deploy-pages.yml`](./deploy-pages.yml) | 推送 main 时独立部署 GitHub Pages。 |
| [`sync-cnb.yml`](./sync-cnb.yml) | 在上游仓库处理推送同步及分支删除。 |

## 维护约定

- `setup-vp` 默认运行 `vp install`。普通任务直接使用默认行为，避免再加安装步骤。
- 需要先准备系统依赖（Client）或改写版本（VSCode Plugin、npm dev）时，设置 `run-install: false`，准备完成后显式安装。体积对比由比较工具分别安装当前分支和基线分支的依赖。
- 路径过滤以入口的 `on.pull_request.paths` 为准。合入 dev 的预览发布还要求仓库为 `Tencent/cherry-markdown` 且 PR 已合并，直接关闭 PR 不会发布。
