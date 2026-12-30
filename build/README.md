# 仓库公共构建配置

此目录维护与具体 package 无关的构建基础设施，不依赖任何包的业务源码或 Prism 语言配置。

`library.mjs` 提供 `createLibraryBuild(output, overrides)`，由 Cherry 主包、附加插件和小程序的构建脚本共同调用。它只约定库入口与格式、固定产物文件名、单文件输出、基础编译目标及压缩默认值，并保留同目录多次构建的已有产物；包内覆盖配置通过 Vite 的 `mergeConfig` 合并。

各包继续维护入口矩阵、外部依赖、别名、UMD 全局名称、版本注入及兼容配置。主包使用 Oxc 压缩，由 SWC 统一完成 UMD 的 ES5 转换，附加插件保留各自的 UMD 全局名称，小程序保留 Sanitizer 替换。VS Code Node 扩展/Webview、客户端和演示应用的构建模式不同，继续使用各自配置。

`test.mjs` 提供三个包共用的浏览器单元测试默认项：jsdom、全局测试 API，以及启用覆盖率的包共用的报告格式。测试范围、setup、全局变量清理、覆盖率文件与阈值仍由各包明确配置；VS Code 的 Node 测试保持独立。

`packages/` 的通用 Vite、Vite+、Vitest 与 coverage 工具只在根目录声明，各包从 workspace 根目录解析。包专属插件、运行时依赖及发布的 peerDependencies 保留在所属包。本轮收尾不调整 `examples/` 的配置或依赖声明，因此示例现有的工具链声明仍保留，并由根 overrides 约束版本。

Cherry 专属的 Prism 语言清单与兼容转换仍由 [`packages/cherry-markdown/build/`](../packages/cherry-markdown/build/README.md) 维护，Milkdown 仅复用这些转换，不使用库构建工厂。

## 工作区构建

根目录运行 `pnpm build`，pnpm 按工作区依赖顺序执行各包的 `build`，最多同时构建三个包。新增工作区时在消费方声明包依赖，无需再维护根目录的命令顺序。单独构建某个包及其依赖可用 `pnpm --filter cherry-markdown-vscode-plugin... run build`。

主包每次完整构建先清理 `dist`，再由 Vite+ 恢复命中缓存的任务产物。按目标构建使用独立的 `build:js` 命令，不清理或覆盖未选中的文件。详见[主包构建说明](../packages/cherry-markdown/build/README.md)。

Milkdown 的私有引擎由 Cherry 的 `src/index.milkdown.js` 提供。单独构建时，先运行 `pnpm --filter @cherry-markdown/milkdown build:cherry-runtime` 准备样式和引擎产物，再运行 `pnpm --filter @cherry-markdown/milkdown build`。安装依赖时仅生成 Cherry 图标字体。

客户端、React 示例和 VS Code 扩展的 `build` 先清理对应输出目录，再运行可缓存的 `build:app`。日常和发布都使用 `build`，避免旧的带哈希文件名的资源进入新包。React 的 `tsc -b` 继续使用 TypeScript 增量状态。VSIX 预发布和集成测试复用同一构建命令。

## 工具链版本与升级

根 `package.json` 中的精确 `vite-plus` 版本是工具链版本来源。`vite` 通过 npm alias 指向同版本的 `@voidzero-dev/vite-plus-core`，pnpm `overrides` 统一工作区中的 Vite 与 Vitest；coverage provider 与 Vite+ 内置 Vitest 保持同版本。`vp run check:toolchain` 会检查清单、已安装的实现及测试 runner 是否一致。

`.node-version` 固定开发和发布使用的 Node 版本；CI 另验证 Node 22 的工具链最低支持版本及最新 LTS。各工作流由固定版本的 `setup-vp` 读取根清单并管理 Node、包管理器和缓存，不再重复执行 `setup-node`。包对消费者公开的 `engines.node` 保持各包自己的兼容约定。

升级时从仓库根目录执行目标版本的迁移器，保留原清单、锁文件和依赖供它识别旧版本。以下命令中的 `1.4.0` 应替换为要升级的具体版本：

```sh
npx --yes --package=vite-plus@1.4.0 vp help migrate
npx --yes --package=vite-plus@1.4.0 vp migrate --no-interactive
vp run check:toolchain
vp run lint
vp run typecheck
vp run build
vp run test
vp run -F cherry-markdown test:artifacts
```

同时检查每个 workspace 的声明、pnpm overrides、锁文件、测试 API 迁移报告和工作流变动，保留经过审查的 setup action 固定提交。已有项目无需通过 `--full` 重建 hooks、编辑器或代码规范。升级后还需验证浏览器交互、跨浏览器行为和独立打包消费，不能仅凭版本号或单元测试认定兼容。

Vite+ 1.4.0 对齐 Vite 8.3.5、Vitest/coverage 5.0.5。此轮迁移中，旧版 `clearMocks: false` 兼容项经测试验证后移除；没有 inline test projects，因此无需引入共享 server 的兼容开关。构建配置使用 `rolldownOptions` 与 `codeSplitting`，不再使用弃用的 Rollup 配置名称和分包选项。

## pnpm 工作区与发布构建

`pnpm-workspace.yaml` 定义包范围和版本覆盖。通过 `linkWorkspacePackages` 将内部依赖链接到本地包，发布清单仍保留 npm 可识别的版本范围。使用 `nodeLinker: isolated`。子包应直接声明使用的依赖，Vite+、TypeScript 等全仓共享工具由根目录管理。使用 `pnpm --filter <包名> exec <工具>` 调用子包 CLI。关闭自动安装 peer 依赖，防止插件额外引入另一份 Vite。新增插件需要的 peer 依赖应在对应工作区中显式声明。

使用 `pnpm install --frozen-lockfile` 验证全新安装，随后运行 `pnpm run check:toolchain` 和 `pnpm run build`。不同包管理器的依赖安装位置可能改变 source map 中的路径。对比时应分别检查源文件内容和位置映射。

主包保留 Vite 的 Library Mode，由 Rolldown 调用 Oxc 压缩，并通过 Vite 插件处理 Prism、UMD 和 source map。具体入口与验证方法见[主包构建说明](../packages/cherry-markdown/build/README.md)。
