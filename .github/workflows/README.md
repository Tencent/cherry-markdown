# Cherry Markdown 工作流导航

三个产品独立构建。每个构建结束时，GitHub 都会单独触发一次发布工作流，只处理该次运行的产物。

```mermaid
flowchart TD
  PR[Pull request] --> Checks[代码检查、测试、包体积]
  PR --> P[Playground]
  PR -->|路径匹配| C[Client]
  PR -->|路径匹配| V[VSCode Plugin]
  P -->|workflow_run| D[PR Preview Deploy]
  C -->|workflow_run| D
  V -->|workflow_run| D
  D -->|Playground| S[Surge 和预览评论]
  D -->|Client| A[客户端下载评论]
  D -->|VSCode Plugin| B[VSIX 下载评论]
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
| [`pr-preview-build.yml`](./pr-preview-build.yml) | [`reusable-playground-build.yml`](./reusable-playground-build.yml) | PR 打开、推送新提交或重新打开时。 |
| [`pr-preview-client.yml`](./pr-preview-client.yml) | [`reusable-client-build.yml`](./reusable-client-build.yml) | 同上，且涉及核心包、Client、Client 入口或对应构建工作流。 |
| [`pr-preview-vscode.yml`](./pr-preview-vscode.yml) | [`reusable-vscode-plugin.yml`](./reusable-vscode-plugin.yml) | 与 Playground 的事件相同，且涉及核心包、插件、插件入口或对应构建工作流。 |

- Playground 构建自行上传 PR 编号，Client 和 VSCode Plugin 分别调用 [`reusable-preview-pr-id.yml`](./reusable-preview-pr-id.yml) 上传。每条运行有独立的产物和运行 ID。
- [`pr-preview-deploy.yml`](./pr-preview-deploy.yml) 根据触发来源选择对应任务。修改构建工作流名称时，同步检查监听列表和任务条件。该发布工作流取自默认分支。
- Playground 按 PR 串行部署，先核对 PR 是否仍打开且 SHA 匹配。预览目录与 Surge CLI 隔离，部署成功后更新含提交链接的评论。
- 排查预览延迟时，依次检查构建完成时间、发布工作流关联的运行 ID、部署步骤结果和评论 SHA。客户端仍在构建不应阻塞 Playground。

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
