# Google Chrome 验收

本流程以本机安装的 Google Chrome 为目标，使用 Playwright 的 `channel: 'chrome'`，不以默认 Chromium 的结果代替。每项浏览器用例的报告附带实际浏览器版本。测试工具没有改动 Cherry 源码。

## 全量交互

在仓库根目录执行，需要先安装 Google Chrome 和仓库依赖：

```sh
vp run -F @cherry-markdown/milkdown build:test
MILKDOWN_E2E_DEMO_PREBUILT=1 vp run -F @cherry-markdown/milkdown test:e2e:chrome --workers=1 --retries=0 --reporter=html,line
```

结果位于 `packages/milkdown/playwright-report/index.html`。要求无失败、无重试；公共 fixture 同时检查未捕获异常、console error 和遗留的渲染错误。剪贴板是系统共享资源，验收采用单 worker，执行期间不要同时操作其他复制粘贴任务。

CI 保留一次重试用于收集诊断，同时启用 `failOnFlakyTests`。只在重试后通过的用例仍使检查失败。

覆盖：选区、Bubble、链接、行内代码、高亮及颜色覆盖、撤销重做、输入法协议事件、真实剪贴板、表格编辑、源码编辑、图表数据变换与重绘、CSS 变量和 `::part`、Cherry 同页样式隔离、长文档、图片与公式、错误恢复和销毁。

新增压力用例连续执行 60 次外部文档更新和 12 次主题切换，同时触发重绘；检查最新数据、原始 Markdown、图表数量及后续真实键盘编辑。另检查有未完成渲染时的重复销毁及销毁后的全局事件。这些有限次回归不能证明长时间运行没有内存增长。

长文档用例在 300 节正文、6 个表格图表和 6 个 Mermaid 全部就绪后记录渲染及编辑耗时，并采样 Chromium 的堆内存和 DOM 指标。Mermaid 按视口延迟渲染，测量包括逐张滚动并等待图表就绪的时间。结果附在 `long-document-baseline`，同时写入 CI 日志；用于同条件对比，不以一次堆快照证明不存在内存泄漏。

升级 Cherry 时运行完整 Chrome 测试并在实际消费项目核验所用 Cherry 版本；图表内部方法的适配集中在 `src/cherry/echarts.ts`，不向其他模块扩散，也不修改 Cherry 源码。

## 可见 Chrome 与重复验证

同样使用上述预构建流程，增加 `--headed` 可打开可见 Chrome。以下命令复用刚刚生成的演示产物：

```sh
MILKDOWN_E2E_DEMO_PREBUILT=1 vp run -F @cherry-markdown/milkdown test:e2e:chrome bubble-actions.spec.ts shadow-host.spec.ts echarts-transform.spec.ts chrome-resilience.spec.ts --headed --workers=1 --retries=0 --repeat-each=3
```

人工页面操作应核对：拖选后的按钮位置、点开链接表单后的焦点、保存后的地址、高亮显示，以及撤销后的选区和格式状态。真实操作系统输入法候选框需要单独操作；CDP 的组合输入覆盖不等于人工候选词验收。

## 逐模块操作记录与 GIF

完整手册保留在同一文档中，为每个功能逐项记录悬停、移出、聚焦、失焦、选区、新建、修改、删除、撤销、重做、Markdown 保存、重新载入和布局变化；再补充该功能特有的操作。每项记录实际断言、失败原因和对应帧，所有适用操作通过后才将该功能标记为通过。全量自动化回归通过不能替代未执行的模块验收。

原生布局还需覆盖有先后关系的操作：选中整个区块、重载、切换选项卡，再拖选预览文字并执行真实复制和剪切。剪贴板应包含选中的文字，只读预览与 Markdown 应保持不变。源码编辑需连续打开、修改和关闭多次，再逐次撤销，确认不会一次撤回之前的编辑会话。

录制检查点使用 `page.screenshot({ caret: 'initial' })`。Playwright 默认隐藏光标会临时修改所有可编辑元素的行内样式，干扰正在验证的选区和滚动；保留光标可避免这种录制副作用。每个功能保留原速连续录像生成的 GIF，并另存操作检查点 GIF 与原始 WebM。记录实际产品构建指纹、测试入口和 Chrome 版本，核对文件哈希并解码全部 GIF 帧；更换产品构建后需复测。检查点 GIF 用于核对操作结果，连续 GIF 用于回看操作过程；动画流畅度仍按上述性能采样单独记录。

## 日常 PR 与发布接口检查

`test:e2e --grep @smoke` 复用带 `@smoke` 标签的关键交互；仅修改 Milkdown 示例时运行这组用例。编辑器源码、共享运行时、样式、测试或构建配置变更执行全量。完整用例继续保留，不复制成另一套测试。

```sh
vp run -F @cherry-markdown/milkdown build:test
vp run -F @cherry-markdown/milkdown test:prepared
MILKDOWN_E2E_DEMO_PREBUILT=1 vp run -F @cherry-markdown/milkdown test:e2e:chrome --grep @smoke
```

`test/public-api.spec.ts` 直接通过包名导入编辑器和图表入口，验证创建、配置和销毁。类型检查使用这两个入口的声明。`test/package-contract.spec.ts` 在同一轮单测中通过 `npm pack --dry-run` 检查打包清单。恢复发版时，仍需按[发布说明](./RELEASING.md)在干净项目中验证实际安装。

## 动态布局回归

`e2e/layout-stability.spec.ts` 检查 400ms 容器宽度动画与祖先平移/缩放后的文本 Bubble 定位、`::part` 和 CSS 变量、格式及撤销；链接和图片表单检查未保存值、焦点、视口范围和取消后的 Markdown。固定600px正文内，上方内容展开120px而外框不变时，文本Bubble、链接与图片表单仍需跟随锚点，工具条宽度覆盖后需重新居中，并保留表单值、焦点与Markdown。共享浮层的隐藏停帧、活动锚点和控件尺寸变化检测、最后订阅者清理、实例隔离，以及图表连续 ResizeObserver 通知的合并、导出后新实例和待执行任务取消，由对应单元测试覆盖。

人工复验可在正式入口构建的演示页面中重复侧栏展开、上方内容展开和祖先 transform，分别保留文本选区、链接表单和图片表单。检查浮层与内容锚点、菜单点击、保存/取消/撤销、两种图表宽度收敛、高亮样式、主题切换及外部样式隔离。图表在宽度停止变化 100ms 后收敛，不在每个动画帧同步重绘。

流畅度采样应分开记录空闲、普通正文、含图表的布局动画和主题重绘。逐帧读取几何会增加测量开销；帧间隔 P95、最大间隔及 long task 需保留原始记录并在相同设备与负载下比较，不能将一次布局修复或单元测试通过等同于所有重绘均无卡顿。

## 判定范围

将 Chrome 的版本、操作系统、提交、失败与跳过项一起记录。全量用例和重复用例通过后，可以确认这些已覆盖的 Chrome 场景通过验收。其他操作系统、旧 Chrome、浏览器扩展干扰、真实输入法候选及长期业务负载需要按实际支持范围补验，不从当前结果推断。
