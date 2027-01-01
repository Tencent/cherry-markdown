# Milkdown 发布

**Milkdown 暂停发版。** 仓库在 [Changesets 配置](../../.changeset/config.json) 的 `ignore` 中保留了 `@cherry-markdown/milkdown`。当前的 changeset 记录待发布变更，不会触发 Milkdown 升版。恢复发布时需先单独确认移除忽略项，并核对 Cherry 精确依赖和锁文件。

恢复发版后，Milkdown 使用仓库现有的 Changesets 和 `.github/workflows/release.yml` 发布。版本以目标提交的 `packages/milkdown/package.json` 和 Changesets 版本 PR 为准；本文不维护另一份当前版本号，也不预设下一个版本。

## 发布顺序

1. 将审核后的功能 PR 合入 dev，再按仓库流程进入 main。接口删除、签名变更和其他不兼容修改应在 changeset 中说明；开发阶段不添加旧接口回退来掩盖这些变化。
2. 审核 Changesets 生成的版本 PR，确认 Milkdown 版本、Cherry 内部依赖版本和变更说明一致。不要在功能 PR 中手动消费 changeset。
3. 版本 PR 合入后，发布工作流按生成的包名和版本构建、发布 npm 包并上传对应标签的 dist zip。同批 Cherry core 发布必须先成功；Milkdown 单独发布时允许 core 任务跳过。
4. 核对 npm registry、GitHub Release 和实际安装结果。CI 成功、标签或 zip 存在，均不能单独证明 npm 发布成功。

Milkdown 发布 job 在全新 workspace 中先运行已有 `build:cherry-runtime`，生成图表 addon、CSS 和字体，再构建 Milkdown 及其包内私有引擎。跨 job 的先后顺序只保证 npm 发布顺序，不会传递本地构建目录；不能依赖前一个 job 留下 dist。

现有工作流只对历史首发版本 `0.0.1` 设置了手动 npm 发布分支，其余版本走 npm OIDC。不要把这个历史条件套用到后续版本，也不要为重构恢复兼容发布路径。若需更改发布编排，应直接修改工作流并同步本文。

## 发布前验收

在目标发布提交的干净 checkout 中，使用 `.node-version` 指定的 Node 和仓库配置的 Vite+：

```sh
vp install --frozen-lockfile
vp run -F @cherry-markdown/milkdown typecheck
vp run -F @cherry-markdown/milkdown build:test
COVERAGE_THRESHOLDS=1 vp run -F @cherry-markdown/milkdown test:prepared
MILKDOWN_E2E_DEMO_PREBUILT=1 vp run -F @cherry-markdown/milkdown test:e2e:chrome --workers=1 --retries=0
```

`test:prepared` 对已构建的包运行 `npm pack --dry-run`，核对入口、类型、私有引擎、内嵌样式和依赖声明。现有 PR CI 按变更范围选择浏览器回归，发布前运行完整 Chrome 套件。验收不新增 CI job，也不维护第二套产物测试框架。

## Cherry 主题升级

升级精确依赖时，重新构建 Cherry 和 Milkdown。正文复用 Cherry 发布的 CSS，编辑控件与图表提示只在 `styles.css` 的 `.cherry.cherry-milkdown` 根规则映射 Cherry 变量。内部 `--cherry-milkdown-*` 可随实现变化，用户覆盖范围见 [配置说明](CONFIGURATION.md)。

检查 `style-scope.spec.ts` 的变量作用域和 Chrome 的主题切换、链接表单及宿主覆盖用例。若上游更名或改变语义，同步调整映射并复查默认与深色下的焦点、状态色、表格浮层和图表。不要用旧变量或固定色值回退。

## 干净项目安装验收

构建入口测试不等于 npm 消费测试。发布前做一次本地 tarball 安装，发布后再使用 registry 中的实际版本复验：

1. 在构建完成的 `packages/milkdown` 中运行 `npm pack --dry-run --json --workspaces=false`，核对清单只包含 manifest、dist、许可证和发布文档。随后用 `npm pack --pack-destination <临时目录> --workspaces=false` 生成 tarball。
2. 在仓库外的新目录创建消费项目，通过 npm 安装该 tarball、需要验收的可选 peer。发布前同时安装同批 Cherry 构建的 tarball，确认包内 `#engine` 可以解析。Cherry 和 Kit 均由 Milkdown 管理，消费项目无需单独指定；本地未发布的双 tarball 验收不使用 registry 中的旧 Cherry 替代新构建。不要使用 workspace 链接、源码 alias、仓库 node_modules 或 Vite `dedupe` 来掩盖缺失依赖。
3. 通过 `@cherry-markdown/milkdown` 和 `@cherry-markdown/milkdown/echarts` 导入，构建并预览正式产物。确认正文样式、CSS 变量与 `::part`、选区和撤销、图片、公式以及两种 ECharts 数据覆盖均正常。确认网络请求不依赖仓库源码、测试夹具或 dev server。
4. 发布后，将 tarball 依赖替换为 registry 中的确切 Milkdown 版本，再安装、构建和冷启动。记录所用 Milkdown、Cherry 和可选 peer 版本、浏览器版本及结果。

PR 预览发布使用现有 `--previewVersion`，由 pkg.pr.new 将内部 Cherry 依赖改写为同一提交的预览地址。通过 Milkdown 预览地址安装时，应自动得到配套 Cherry 运行时；不要通过源码 alias 或忽略依赖冲突的参数替代这条真实安装路径。

本地 tarball 可以证明本次构建的打包与消费路径，不能证明尚未发布的 registry 版本或 npm 账号权限。临时消费项目和验收记录不纳入运行时包，也不加入日常 CI。

## npm 权限与 OIDC

发布维护者确认拥有 `@cherry-markdown/milkdown` 的公开发布权限，并在 npm 包设置中配置 Trusted Publisher：仓库 `Tencent/cherry-markdown`、入口工作流 `release.yml`。权限、运行环境和 provenance 配置以发布时的 npm 要求及实际工作流为准。

现有发布流程使用 GitHub-hosted runner 和 `id-token: write`，不配置 npm token 回退。不要将登录凭据、临时 token 或消费项目的 npm 配置提交到仓库。发布失败后先查询 registry，确认目标版本是否已存在，再处理失败步骤，避免重复发布。

## 发布完成确认

从正式标签读取 manifest，使用其中的版本核对以下结果：

- npm 中的包版本、内部依赖版本、可选 peer 范围、dist 信息和预期 dist-tag 正确。
- 对应 GitHub Release 的 dist zip 上传成功。
- 干净项目从 registry 安装该确切版本后，构建和 Chrome 冷启动验收通过。

公开契约仅包含根入口与可选 `./echarts` 入口的声明、文档列出的 CSS 变量与 `::part`。内部模块、DOM 类名和 Milkdown SDK 对象不属于兼容承诺；功能扩展沿用渲染器、上传回调及 `transformOption`，不新增内部对象出口。
