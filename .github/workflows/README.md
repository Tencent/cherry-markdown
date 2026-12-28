# Cherry Markdown 工作流导航

本目录有 **26 个工作流**。19 个由事件触发，另外 7 个通过 `workflow_call` 复用，共有 18 个 Job 调用这些复用工作流。下表按排查入口分组，同一个文件只计一次。

| 从哪里开始 | 入口数 | 去哪里看 |
| --- | ---: | --- |
| PR 检查失败，或 `main`、`dev` 推送后 CI 失败 | 6 | [代码检查与测试](#pr-检查) |
| 预览站点、安装包或 PR 评论没有更新 | 6 | [三个构建入口和三个独立下游](#产品预览) |
| 预热构建缓存、测试 npm 包、发布正式版本或同步仓库 | 7 | [包预览、发布与同步](#包预览发布与同步) |
| 查找多个入口共用的实现 | — | [复用工作流及调用次数](#复用工作流) |

## PR 检查

| 入口文件 | 范围和职责 |
| --- | --- |
| [`pr-ci.yml`](./pr-ci.yml) | PR 和推送到 main、dev 时，在 Node `22.18.0`、`24.15.0` 和 `lts/*` 上分别执行工具链检查、lint、类型检查、构建及产物测试。 |
| [`pr-test.yml`](./pr-test.yml) | 目标为 main 或 dev 且命中路径时运行单元测试与 Milkdown 浏览器测试。由 milkdown-browser-consumer 汇总两个任务的结果。 |
| [`pr-changeset-check.yml`](./pr-changeset-check.yml) | 检查 Changeset。添加或移除标签也会触发。 |
| [`pr-labeler.yml`](./pr-labeler.yml) | 根据 PR 变更路径更新标签。 |
| [`pr-spell-check.yml`](./pr-spell-check.yml) | 调用 TDesign 共享拼写检查，例外词和排除路径见 [`typos-config.toml`](./typos-config.toml)。 |
| [`pr-compressed-size.yml`](./pr-compressed-size.yml) | PR 打开或更新时比较压缩体积。 |

## 产品预览

PR 打开、更新提交或重新打开时，三个构建分别判断是否运行。**Playground 构建成功就能触发部署**，无需等待 Client、VSCode Plugin 或其他 PR 检查。

```mermaid
flowchart TD
  PR["pull_request"] --> P["pr-preview-playground.yml"]
  PR -->|路径匹配| C["pr-preview-client.yml"]
  PR -->|路径匹配| V["pr-preview-vscode.yml"]
  P -->|成功| D["pr-preview-playground-deploy.yml"]
  C -->|成功或失败| A["pr-preview-client-comment.yml"]
  V -->|成功| B["pr-preview-vscode-comment.yml"]
  D --> S["Surge 站点和预览评论"]
  A --> I["Client 下载评论"]
  B --> X["VSIX 下载评论"]
```

### 一次实际构建

[PR #2031](https://github.com/Tencent/cherry-markdown/pull/2031) 的 [`14cfc95`](https://github.com/Tencent/cherry-markdown/commit/14cfc95275c8c95033762ec1fd36089722e8387b) 在北京时间 2026-12-17 01:50:45 同时创建了三次运行，全部成功。点击产品名可查看原始记录。

| 构建 | 完成时间 | 含排队耗时 | 上传的产物 |
| --- | ---: | ---: | --- |
| [Playground](https://github.com/Tencent/cherry-markdown/actions/runs/49864231309) | 01:55:25 | 4 分 40 秒 | `playground`、`pr-id` |
| [VSCode Plugin](https://github.com/Tencent/cherry-markdown/actions/runs/49864231467) | 01:56:55 | 6 分 10 秒 | `vscode-plugin-vsix`、`pr-id` |
| [Client](https://github.com/Tencent/cherry-markdown/actions/runs/49864231517) | 02:13:35 | 22 分 50 秒 | 10 份平台产物、`pr-id` |

本次 Playground 比 Client 早 **18 分 10 秒** 完成构建。耗时按这一次运行的 `created_at` 到 `updated_at` 计算，不包含 Surge 部署和评论。样本提交中的 Playground 仍调用独立构建文件，当前版本已将相同的构建步骤移回入口。

### 构建入口

| 入口文件 | 构建方式 | 触发范围 |
| --- | --- | --- |
| [`pr-preview-playground.yml`](./pr-preview-playground.yml) | 直接构建 Cherry Markdown 和 Milkdown 示例，上传 `pr-id` 和 `playground` 两份产物。 | PR 打开、推送新提交或重新打开时。 |
| [`pr-preview-client.yml`](./pr-preview-client.yml) | [`reusable-client-build.yml`](./reusable-client-build.yml) | 涉及 `packages/cherry-markdown/**`、`packages/client/**` 或本行两个工作流文件。 |
| [`pr-preview-vscode.yml`](./pr-preview-vscode.yml) | [`reusable-vscode-plugin.yml`](./reusable-vscode-plugin.yml) | 涉及 `packages/cherry-markdown/**`、`packages/vscodePlugin/**` 或本行两个工作流文件。 |

例如只修改本 README 时，三个产品中仅触发 Playground。修改核心包时三个都触发。Client 的 5 个构建目标由 GitHub Actions 按可用 Runner 调度。macOS 和 Windows 各有 arm64、x64 两个目标，Linux 有 x64 一个目标。每个目标上传两种格式，分别为 macOS 的 DMG 和 APP、Windows 的 MSI 和 EXE、Linux 的 AppImage 和 DEB。

Client 每次运行先在 Linux 构建一次核心包，五个目标从当前运行的 `cherry-core-dist` 读取 `dist/` 和公开类型声明。该中间产物不进入下载评论或 Release。任务摘要记录环境准备、安装依赖、主包构建或下载、Tauri 构建耗时。

PR 只读复用 VP 和 Rust 缓存。预热任务按 Rust 目标三元组隔离缓存，精确命中时跳过编译，未命中时使用 `--no-bundle` 编译，不生成安装包。Client 正式发布禁用 GitHub Actions 缓存，独立安装依赖并编译 Rust。

三个构建入口的权限均为 `contents: read`，不传入部署或评论令牌。站点部署由下面的独立工作流负责。

### 部署和评论

| 发布入口 | 更新条件 |
| --- | --- |
| [`pr-preview-playground-deploy.yml`](./pr-preview-playground-deploy.yml) | Playground 构建成功后部署到 Surge。工具与站点产物分目录存放，只有发布步骤使用 Surge 令牌。部署成功后更新预览链接和提交短 SHA。 |
| [`pr-preview-client-comment.yml`](./pr-preview-client-comment.yml) | Client 使用 `fail-fast: false`。部分平台失败时保留 CI 失败状态，评论注明有任务失败，并列出本次已上传且未过期的安装包。 |
| [`pr-preview-vscode-comment.yml`](./pr-preview-vscode-comment.yml) | 仅在 VSCode Plugin 构建成功且本次存在未过期的 VSIX 时更新下载链接。 |

三个下游通过 `workflow_run` 监听各自的构建，使用默认分支上的工作流定义，不检出 PR 代码。每个产品独立维护一条带提交短 SHA 的评论。同一产品、来源仓库和分支的任务串行处理。调整构建入口名称或路径时，同步检查对应的监听列表与来源判断。

两个下载评论入口只读取本次运行的产物元数据。构建被取消或没有可用产物时保留原评论。

### PR 归属与权限

1. [`reusable-preview-verify-pr.yml`](./reusable-preview-verify-pr.yml) 优先使用 GitHub 关联的 PR 编号。关联为空时（例如 fork PR），从本次运行的 `pr-id` 产物读取候选编号。Playground 自行上传该产物，另外两个入口调用 [`reusable-preview-pr-id.yml`](./reusable-preview-pr-id.yml) 上传。
2. 只读任务查询 PR，核对打开状态、目标仓库、来源仓库、分支和提交 SHA。校验未通过时跳过发布和评论。
3. [`reusable-preview-comment.yml`](./reusable-preview-comment.yml) 单独使用机器人令牌，写入前复核 PR 状态和 SHA。只更新机器人自己发布且标记匹配的评论。

排查预览延迟时，依次检查上游运行 ID、归属校验结果、部署步骤和评论 SHA。更新默认分支的发布逻辑后，使用新构建验证完整链路。

## 包预览、发布与同步

```mermaid
flowchart LR
  PR["PR"] -->|目标为 main 或 dev| PK["pr-preview-pkg.yml"] --> T["pkg-pr-new"]
  PR -->|路径匹配| N["pr-npm-dev-preview.yml"]
  M["核心包 PR 合入 dev"] --> D["merge-dev-preview.yml"]
  N -->|dry_run = true| DEV["reusable-npm-dev-preview.yml"]
  D -->|dry_run = false| DEV
  MAIN["push main"] --> R["release.yml"]
  MAIN --> P["deploy-pages.yml"] --> G["gh-pages"]
  R -->|核心包、小程序、Milkdown| A["reusable-npm-release.yml"]
  R -->|Client| C["reusable-client-build.yml"]
  R -->|VSCode Plugin| V["reusable-vscode-plugin.yml"]
  SYNC["push 或 delete"] --> S["sync-cnb.yml"] --> CNB["CNB"]
```

PR 站点部署到 Surge。正式示例站由 [GitHub Pages](https://tencent.github.io/cherry-markdown/examples/index.html) 提供，和 `release.yml` 并行触发。发布 Client 或 VSCode 插件不会调用 Playground 构建。

| 入口文件 | 触发范围与下游 |
| --- | --- |
| [`client-cache.yml`](./client-cache.yml) | dev 上的工具链、锁文件或构建配置更新时预热 Client 缓存。Rust stable 更新或缓存过期后，可在 dev 手动运行。 |
| [`pr-preview-pkg.yml`](./pr-preview-pkg.yml) | 面向 main 或 dev 的 PR，通过 pkg-pr-new 发布核心包、小程序和 Milkdown 预览包。 |
| [`pr-npm-dev-preview.yml`](./pr-npm-dev-preview.yml) | 匹配路径的 PR 调用 [`reusable-npm-dev-preview.yml`](./reusable-npm-dev-preview.yml)，执行 npm 发布预演。 |
| [`merge-dev-preview.yml`](./merge-dev-preview.yml) | 涉及核心包的 PR 合入 dev 后调用 [`reusable-npm-dev-preview.yml`](./reusable-npm-dev-preview.yml)，发布 `@cherry-markdown/cherry-markdown-dev` 并更新安装说明。 |
| [`release.yml`](./release.yml) | 推送 main 后按 Changesets 结果分发任务。核心包、小程序、Milkdown 使用 [`reusable-npm-release.yml`](./reusable-npm-release.yml)。Client 与插件复用产品构建工作流的 release 模式。Milkdown 还等待核心包任务成功或跳过。`publishedPackages` 非空时，同步任务在 `release` Job 后将 main 同步到 dev。 |
| [`deploy-pages.yml`](./deploy-pages.yml) | 推送 main 时将构建产物、示例和 Milkdown Demo 发布到 `gh-pages` 分支。 |
| [`sync-cnb.yml`](./sync-cnb.yml) | 在上游仓库处理推送同步及分支删除。 |

## 复用工作流

调用次数按入口文件中引用本地工作流的 Job 数统计，不展开矩阵。例如 `release.yml` 分别为三个 npm 包调用同一个文件，计为 3 次。

| 文件 | 调用次数 | 调用方 | 具体职责 |
| --- | ---: | --- | --- |
| [`reusable-client-build.yml`](./reusable-client-build.yml) | 3 | `pr-preview-client.yml`、`release.yml`、`client-cache.yml` | 按平台和架构构建 Tauri 客户端。预览上传 Actions 产物，正式发布上传到 GitHub Release。 |
| [`reusable-vscode-plugin.yml`](./reusable-vscode-plugin.yml) | 2 | `pr-preview-vscode.yml`、`release.yml` | 构建、测试和打包 VSIX。预览上传插件包，正式发布到 Visual Studio Marketplace 和 Open VSX。 |
| [`reusable-npm-dev-preview.yml`](./reusable-npm-dev-preview.yml) | 2 | `pr-npm-dev-preview.yml`、`merge-dev-preview.yml` | 生成核心包的开发版本号，执行 npm 发布预演或发布开发版并评论安装说明。 |
| [`reusable-npm-release.yml`](./reusable-npm-release.yml) | 3 | `release.yml` 的核心包、小程序和 Milkdown 任务 | 按调用方传入的包名和版本构建正式包，按配置发布到 npm，并向 GitHub Release 上传打包产物。 |
| [`reusable-preview-pr-id.yml`](./reusable-preview-pr-id.yml) | 2 | `pr-preview-client.yml`、`pr-preview-vscode.yml` | 为 Client 和 VSCode Plugin 的每次构建分别上传 PR 编号，供 fork PR 回查。 |
| [`reusable-preview-verify-pr.yml`](./reusable-preview-verify-pr.yml) | 3 | Playground 部署及两个下载评论入口 | 校验来源、PR 状态和提交，向部署或评论任务输出已核实的 PR 编号。 |
| [`reusable-preview-comment.yml`](./reusable-preview-comment.yml) | 3 | Playground 部署及两个下载评论入口 | 按产品标记和机器人 ID 查找评论，内容变化时复核提交并创建或更新评论。 |

## 维护约定

- `setup-vp` 默认运行 `vp install`。普通任务直接使用默认行为，避免再加安装步骤。
- 需要先准备系统依赖（Client）或改写版本（VSCode Plugin、npm dev）时，设置 `run-install: false`，准备完成后显式安装。体积对比由比较工具分别安装当前分支和基线分支的依赖。
- 路径过滤以入口的 `on.pull_request.paths` 为准。合入 dev 的预览发布还要求仓库为 `Tencent/cherry-markdown` 且 PR 已合并，直接关闭 PR 不会发布。
