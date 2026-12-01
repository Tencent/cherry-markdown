# Google Chrome 验收

本流程以本机安装的 Google Chrome 为目标，使用 Playwright 的 `channel: 'chrome'`，不以默认 Chromium 的结果代替。每项浏览器用例的报告附带实际浏览器版本。测试工具没有改动 Cherry 源码。

## 全量交互

在仓库根目录执行，需要先安装 Google Chrome 和仓库依赖：

```sh
vp run -F cherry-markdown build
MILKDOWN_E2E_PREBUILT=1 vp run -F @cherry-markdown/milkdown test:e2e:chrome --workers=1 --retries=0 --reporter=html,line
```

结果位于 `packages/milkdown/playwright-report/index.html`。要求无失败、无重试；公共 fixture 同时检查未捕获异常、console error 和遗留的渲染错误。剪贴板是系统共享资源，验收采用单 worker，执行期间不要同时操作其他复制粘贴任务。

CI 保留一次重试用于收集诊断，同时启用 `failOnFlakyTests`：只在重试后通过的用例仍使检查失败。`test/ci-policy.spec.ts` 用不启动浏览器的探针验证此退出行为。

覆盖：选区、Bubble、链接、行内代码、高亮与清除格式、撤销重做、输入法协议事件、真实剪贴板、表格编辑、源码编辑、图表数据变换与重绘、CSS 变量和 `::part`、Cherry 同页样式隔离、长文档、图片与公式、错误恢复和销毁。

新增压力用例连续执行 60 次外部文档更新和 12 次主题切换，同时触发重绘；检查最新数据、原始 Markdown、图表数量及后续真实键盘编辑。另检查有未完成渲染时的重复销毁及销毁后的全局事件。这些有限次回归不能证明长时间运行没有内存增长。

长文档用例在 300 节正文、6 个表格图表和 6 个 Mermaid 全部就绪后记录渲染及编辑耗时，并采样 Chromium 的堆内存和 DOM 指标。Mermaid 按视口延迟渲染，测量包括逐张滚动并等待图表就绪的时间。结果附在 `long-document-baseline`，同时写入 CI 日志；用于同条件对比，不以一次堆快照证明不存在内存泄漏。

升级 Cherry 时运行独立 npm 接入流程，核验工作区版本和已发布最低支持版本；图表内部方法的适配集中在 `src/cherry-echarts.ts`，不向其他模块扩散，也不修改 Cherry 源码。

## 可见 Chrome 与重复验证

同样使用上述预构建流程，增加 `--headed` 可打开可见 Chrome。以下命令复用刚刚生成的演示产物：

```sh
MILKDOWN_E2E_DEMO_PREBUILT=1 vp run -F @cherry-markdown/milkdown test:e2e:chrome bubble-actions.spec.ts shadow-host.spec.ts echarts-transform.spec.ts chrome-resilience.spec.ts --headed --workers=1 --retries=0 --repeat-each=3
```

人工页面操作应核对：拖选后的按钮位置、点开链接表单后的焦点、保存后的地址、高亮显示，以及撤销后的选区和格式状态。真实操作系统输入法候选框需要单独操作；CDP 的组合输入覆盖不等于人工候选词验收。

## 独立 npm 接入

```sh
MILKDOWN_CHROME=1 vp run -F @cherry-markdown/milkdown test:consumer
```

该流程实际打包，在仓库外安装、类型检查、构建并启动 Chrome，分别覆盖工作区 Cherry、已发布的最低支持版本、可选依赖缺省、图表，以及 Mermaid/MathLive 启用。源码演示通过不能替代此项。

## 动态布局回归

`e2e/layout-stability.spec.ts` 检查 400ms 容器宽度动画与祖先平移/缩放后的文本 Bubble 定位、`::part` 和 CSS 变量、格式及撤销；链接和图片表单检查未保存值、焦点、视口范围和取消后的 Markdown。固定600px正文内，上方内容展开120px而外框不变时，文本Bubble、链接与图片表单仍需跟随锚点，工具条宽度覆盖后需重新居中，并保留表单值、焦点与Markdown。共享浮层的隐藏停帧、活动锚点和控件尺寸变化检测、最后订阅者清理、实例隔离，以及图表连续 ResizeObserver 通知的合并、导出后新实例和待执行任务取消，由对应单元测试覆盖。

人工复验可在独立 npm 接入页面中重复侧栏展开、上方内容展开和祖先 transform，分别保留文本选区、链接表单和图片表单。检查浮层与内容锚点、菜单点击、保存/取消/撤销、两种图表宽度收敛、高亮样式、主题切换及外部样式隔离。图表在宽度停止变化 100ms 后收敛，不在每个动画帧同步重绘。

流畅度采样应分开记录空闲、普通正文、含图表的布局动画和主题重绘。逐帧读取几何会增加测量开销；帧间隔 P95、最大间隔及 long task 需保留原始记录并在相同设备与负载下比较，不能将一次布局修复或单元测试通过等同于所有重绘均无卡顿。

## 判定范围

将 Chrome 的版本、操作系统、提交、失败与跳过项一起记录。全量用例、重复用例、独立包接入通过后，可以确认这些已覆盖的 Chrome 场景通过验收。其他操作系统、旧 Chrome、浏览器扩展干扰、真实输入法候选及长期业务负载需要按实际支持范围补验，不从当前结果推断。
