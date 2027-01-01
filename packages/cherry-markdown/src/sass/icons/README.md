# Cherry 图标映射与审查记录

本目录中的 SVG 是图标字体的源文件。文件名中的十六进制码位和图标名分别决定 Unicode 与 `ch-icon-<名称>` 类名。点击表中名称可查看实际 SVG。

本轮以 Cherry `af12b973` 为基准，共审查 121 项。72 项已替换，25 项有候选，24 项保留。后两组仍使用 Cherry 原图。搜索面板的内联 SVG 不在本表内。

已替换项直接取自 [tdesign-icons-web-components 0.3.10](https://www.npmjs.com/package/tdesign-icons-web-components/v/0.3.10) 的 [`esm/iconfont/t.svg`](https://unpkg.com/tdesign-icons-web-components@0.3.10/esm/iconfont/t.svg)。72 个 Cherry 图标复用 66 个 TD 字形。表中两列码位分别属于 Cherry 和该版本 TD 字体，按 `glyph-name` 匹配，升级时重新核对 TD 码位。

## 后续替换

1. 按功能、方向、状态和相邻按钮的辨识度选择图标。复用同一字形的入口需逐一核对。以 16、20、24 px 检查可读性。
2. 以 TD 字体的 `glyph-name` 查找 `<glyph>`，将其 `d` 原样复制到对应 SVG 的 `<path>`，保留 Cherry 文件名和码位。该版本字体的上升高度为 1024，用 `transform="matrix(1 0 0 -1 0 1024)"` 将向上的字体 Y 轴转为向下的 SVG Y 轴。保留 [TD 授权声明](./tdesign-icons-LICENSE.txt)。
3. 在 `packages/cherry-markdown` 下运行 `node build/normalize-icons.js --only=uEA04-check.svg,uEA09-square.svg`（将示例替换为本次修改的完整文件名），按可见边界居中并在每侧留长边的 5%。核对 `d` 与官方字形完全相同。
4. 在 `packages/cherry-markdown` 下运行 `yarn iconfont`，核对实际字体及未替换的图标。将通过审查的条目移入已替换组，同步更新版本、计数及说明。升级 TD 版本时，记录各批次的来源版本。

## 已替换（72）

| Cherry | Cherry 码位 | TD glyph-name | TD 码位 | 用途 |
| --- | --- | --- | --- | --- |
| [check](./uEA04-check.svg) | EA04 | `check-rectangle` | E1BC | 已勾选任务，保留方框 |
| [square](./uEA09-square.svg) | EA09 | `rectangle` | E6D6 | 未勾选任务，与已选成对 |
| [bold](./uEA0A-bold.svg) | EA0A | `textformat-bold` | E81B | 加粗 |
| [code](./uEA0B-code.svg) | EA0B | `code` | E236 | 行内代码 |
| [color](./uEA0C-color.svg) | EA0C | `textformat-color` | E81C | 文字颜色 |
| [header](./uEA0D-header.svg) | EA0D | `letters-h` | E4D4 | 标题入口，保留大写 H |
| [image](./uEA0E-image.svg) | EA0E | `image` | E499 | 图片 |
| [italic](./uEA0F-italic.svg) | EA0F | `textformat-italic` | E81D | 斜体 |
| [link](./uEA10-link.svg) | EA10 | `link-1` | E4F4 | 超链接 |
| [ol](./uEA11-ol.svg) | EA11 | `list-numbered` | E4FD | 有序列表 |
| [size](./uEA12-size.svg) | EA12 | `text` | E818 | 字号，保留大小两种 T |
| [strike](./uEA13-strike.svg) | EA13 | `textformat-strikethrough` | E820 | 删除线 |
| [table](./uEA14-table.svg) | EA14 | `table` | E7E3 | 表格 |
| [ul](./uEA15-ul.svg) | EA15 | `bulletpoint` | E103 | 无序列表 |
| [underline](./uEA16-underline.svg) | EA16 | `textformat-underline` | E821 | 下划线 |
| [word](./uEA17-word.svg) | EA17 | `file-word` | E37A | Word 文件 |
| [blockquote](./uEA18-blockquote.svg) | EA18 | `quote` | E6C8 | 引用 |
| [insertFormula](./uEA21-insertFormula.svg) | EA21 | `formula` | E3F2 | 数学公式 |
| [insertPie](./uEA24-insertPie.svg) | EA24 | `chart-pie` | E185 | Mermaid 饼图 |
| [preview](./uEA28-preview.svg) | EA28 | `browse` | E0F0 | 显示预览 |
| [previewClose](./uEA29-previewClose.svg) | EA29 | `browse-off` | E0EF | 隐藏预览 |
| [toc](./uEA2A-toc.svg) | EA2A | `catalog` | E15C | 目录 |
| [sub](./uEA2D-sub.svg) | EA2D | `subscript` | E797 | 下标 |
| [sup](./uEA2E-sup.svg) | EA2E | `superscript` | E7A4 | 上标 |
| [video](./uEA35-video.svg) | EA35 | `video` | E8F5 | 视频 |
| [pdf](./uEA38-pdf.svg) | EA38 | `file-pdf` | E362 | PDF 文件 |
| [close](./uEA40-close.svg) | EA40 | `close` | E225 | 关闭 |
| [fullscreen](./uEA41-fullscreen.svg) | EA41 | `fullscreen` | E401 | 全屏 |
| [minscreen](./uEA42-minscreen.svg) | EA42 | `fullscreen-exit` | E400 | 退出全屏 |
| [question](./uEA44-question.svg) | EA44 | `help-circle` | E463 | 问号帮助 |
| [settings](./uEA45-settings.svg) | EA45 | `setting-1` | E735 | 设置 |
| [ok](./uEA46-ok.svg) | EA46 | `check-1` | E1B7 | 确认或复制完成 |
| [undo](./uEA49-undo.svg) | EA49 | `rollback` | E6F1 | 撤销 |
| [redo](./uEA50-redo.svg) | EA50 | `rollfront` | E6F2 | 重做 |
| [copy](./uEA51-copy.svg) | EA51 | `copy` | E274 | 复制 |
| [cherry-table-delete](./uEA53-cherry-table-delete.svg) | EA53 | `delete` | E2C0 | 删除，保留表格操作上下文 |
| [create](./uEA5A-create.svg) | EA5A | `file-add` | E335 | 新建文件 |
| [download](./uEA5B-download.svg) | EA5B | `download` | E2E6 | 下载 |
| [export](./uEA5D-export.svg) | EA5D | `export` | E31E | 导出 |
| [folder-open](./uEA5E-folder-open.svg) | EA5E | `folder-open` | E3D6 | 打开文件夹 |
| [folder](./uEA5F-folder.svg) | EA5F | `folder` | E3E1 | 文件夹 |
| [help](./uEA60-help.svg) | EA60 | `help-circle` | E463 | 帮助 |
| [pen-fill](./uEA61-pen-fill.svg) | EA61 | `edit-filled` | E2FC | 实心铅笔 |
| [pen](./uEA62-pen.svg) | EA62 | `edit` | E2FF | 线框铅笔 |
| [warn](./uEA65-warn.svg) | EA65 | `error-triangle` | E30E | 警告 |
| [mistake](./uEA66-mistake.svg) | EA66 | `close-circle` | E220 | 错误 |
| [success](./uEA67-success.svg) | EA67 | `check-circle` | E1B9 | 成功 |
| [danger](./uEA68-danger.svg) | EA68 | `close-circle` | E220 | 危险，保留圆圈叉号 |
| [warning](./uEA6B-warning.svg) | EA6B | `error-triangle` | E30E | 警告 |
| [justifyCenter](./uEA6D-justifyCenter.svg) | EA6D | `format-vertical-align-center` | E3EF | 居中 |
| [justifyLeft](./uEA6E-justifyLeft.svg) | EA6E | `format-vertical-align-left` | E3F0 | 左对齐 |
| [justifyRight](./uEA6F-justifyRight.svg) | EA6F | `format-vertical-align-right` | E3F1 | 右对齐 |
| [chevronsLeft](./uEA70-chevronsLeft.svg) | EA70 | `chevron-left-double` | E1CD | 双左箭头 |
| [chevronsRight](./uEA71-chevronsRight.svg) | EA71 | `chevron-right-double` | E1D5 | 双右箭头 |
| [trendingUp](./uEA72-trendingUp.svg) | EA72 | `trending-up` | E86A | 上升趋势 |
| [expand](./uEA75-expand.svg) | EA75 | `chevron-down` | E1C9 | 展开代码 |
| [unExpand](./uEA76-unExpand.svg) | EA76 | `chevron-up` | E1E1 | 收起代码 |
| [swap-vert](./uEA77-swap-vert.svg) | EA77 | `arrow-up-down-1` | E080 | 上下交换 |
| [swap](./uEA78-swap.svg) | EA78 | `arrow-left-right-1` | E068 | 左右交换 |
| [keyboard](./uEA79-keyboard.svg) | EA79 | `keyboard` | E4BC | 键盘 |
| [command](./uEA7A-command.svg) | EA7A | `command` | E246 | Command 键 |
| [search](./uEA7B-search.svg) | EA7B | `search` | E71F | 搜索 |
| [alignCenter](./uEA7C-alignCenter.svg) | EA7C | `format-vertical-align-center` | E3EF | 居中 |
| [alignLeft](./uEA7E-alignLeft.svg) | EA7E | `format-vertical-align-left` | E3F0 | 左对齐 |
| [alignRight](./uEA7F-alignRight.svg) | EA7F | `format-vertical-align-right` | E3F1 | 右对齐 |
| [insertLineChart](./uEA8A-insertLineChart.svg) | EA8A | `chart-line` | E180 | 折线图 |
| [insertBarChart](./uEA8B-insertBarChart.svg) | EA8B | `chart-bar` | E171 | 柱状图，TD 该图为竖柱 |
| [insertRadarChart](./uEA8C-insertRadarChart.svg) | EA8C | `chart-radar` | E187 | 雷达图 |
| [insertMapChart](./uEA8D-insertMapChart.svg) | EA8D | `map-bubble` | E573 | 带数据点的地图 |
| [insertPieChart](./uEA8F-insertPieChart.svg) | EA8F | `chart-pie-filled` | E184 | 饼图，保留实心风格 |
| [insertScatterChart](./uEA90-insertScatterChart.svg) | EA90 | `chart-scatter` | E18D | 散点图 |
| [menu](./uEA92-menu.svg) | EA92 | `ellipsis` | E304 | 横向更多菜单 |

## 待确认，仍用原图（25）

| Cherry | 码位 | TD 候选 | 审查要点 |
| --- | --- | --- | --- |
| [list](./uEA03-list.svg) | EA03 | `bulletpoint` | 列表总入口与无序列表可能同形，需看菜单层级 |
| [font](./uEA19-font.svg) | EA19 | `letters-f` | 仅保留 F 外形，字体功能需确认 |
| [insertFlow](./uEA20-insertFlow.svg) | EA20 | `flowchart` | Graph 流程图适用，Detail 折叠详情应另用 collapsible-block |
| [insertGantt](./uEA22-insertGantt.svg) | EA22 | `view-gantt` | TD 图形像文档，任务条不够明显 |
| [insertGraph](./uEA23-insertGraph.svg) | EA23 | `tree-square-dot` | 层次结构相似，需确认具体图类型 |
| [insertSeq](./uEA25-insertSeq.svg) | EA25 | `sequence` | 有交互箭头，缺少时序图的多条生命线 |
| [line](./uEA27-line.svg) | EA27 | `minus` | 分隔线缩短后容易理解成减号 |
| [insert](./uEA36-insert.svg) | EA36 | `add` | 插入菜单，单独加号也可能表示新建 |
| [little_table](./uEA37-little_table.svg) | EA37 | `table-2` | 缺少虚线表头，需确认与普通表格的区别 |
| [checklist](./uEA39-checklist.svg) | EA39 | `fact-check` | 勾选清单变成单个带勾文档，需与任务复选框区分 |
| [insertChart](./uEA43-insertChart.svg) | EA43 | `chart-draw-io` | Graph 是多种绘图的入口，避免误解为仅支持一种图 |
| [br](./uEA47-br.svg) | EA47 | `enter` | 手动换行适用，CodeTheme 自动折行宜用 textformat-wrap |
| [phone](./uEA52-phone.svg) | EA52 | `mobile` | MobilePreview 适用，File 上传应另用 file |
| [sort-s](./uEA58-sort-s.svg) | EA58 | `order` | 双向排序，需确认是否表示特定顺序 |
| [edit](./uEA5C-edit.svg) | EA5C | `edit` | 去掉外框后可能和 pen 混淆 |
| [tips](./uEA64-tips.svg) | EA64 | `lightbulb` | 从信息圆标改为灯泡，需和 info 一起确认 |
| [info](./uEA69-info.svg) | EA69 | `info-circle` | 当前为问号，按信息含义改为 i，需与 tips 成对确认 |
| [primary](./uEA6A-primary.svg) | EA6A | `info-circle` | 仅匹配现有 i 外形，需确认主提示语义 |
| [justify](./uEA6C-justify.svg) | EA6C | `format-vertical-align-left` | 已弃用的对齐入口，左对齐只是其中一项 |
| [codeBlock](./uEA74-codeBlock.svg) | EA74 | `system-code` | 带框代码与行内代码可区分，但显示器可能被理解为开发环境 |
| [alignJustify](./uEA7D-alignJustify.svg) | EA7D | `view-list` | 等长横线适合两端对齐，分栏和选项卡需单独指定 |
| [align](./uEA80-align.svg) | EA80 | `format-vertical-align-left` | 通用入口与左对齐子项可能同形 |
| [main-theme](./uEA94-main-theme.svg) | EA94 | `palette` | 衣服改调色盘，需避免与文字颜色混淆 |
| [code-theme](./uEA95-code-theme.svg) | EA95 | `braces` | 花括号外形一致，仍需靠文案区分代码主题与代码块 |
| [timeline](./uEA96-timeline.svg) | EA96 | `component-steps-1` | 纵向节点相似，但步骤与时间轴的含义不同 |

## 暂无合适替代，保留原图（24）

| Cherry | 码位 | TD 图标 | 保留理由 |
| --- | --- | --- | --- |
| [insertClass](./uEA1F-insertClass.svg) | EA1F | — | 类图需要区分类、继承与普通树节点 |
| [insertState](./uEA26-insertState.svg) | EA26 | — | 状态迁移不能简化为普通流程图 |
| [h1](./uEA2F-h1.svg) | EA2F | — | 需保留标题级别 H1 |
| [h2](./uEA30-h2.svg) | EA30 | — | 需保留标题级别 H2 |
| [h3](./uEA31-h3.svg) | EA31 | — | 需保留标题级别 H3 |
| [h4](./uEA32-h4.svg) | EA32 | — | 需保留标题级别 H4 |
| [h5](./uEA33-h5.svg) | EA33 | — | 需保留标题级别 H5 |
| [h6](./uEA34-h6.svg) | EA34 | — | 需保留标题级别 H6 |
| [normal](./uEA48-normal.svg) | EA48 | — | 普通换行模式，需与 br 状态配对 |
| [cherry-table-insert-bottom](./uEA54-cherry-table-insert-bottom.svg) | EA54 | — | 需明确在下方插入行 |
| [cherry-table-insert-left](./uEA55-cherry-table-insert-left.svg) | EA55 | — | 需明确在左侧插入列 |
| [cherry-table-insert-right](./uEA56-cherry-table-insert-right.svg) | EA56 | — | 需明确在右侧插入列 |
| [cherry-table-insert-top](./uEA57-cherry-table-insert-top.svg) | EA57 | — | 需明确在上方插入行 |
| [pinyin](./uEA59-pinyin.svg) | EA59 | — | 拼音注音，翻译图标无法表达 |
| [imgDecoBorder](./uEA81-imgDecoBorder.svg) | EA81 | — | 图片边框需保留图片主体和边界 |
| [imgDecoShadow](./uEA82-imgDecoShadow.svg) | EA82 | — | 图片阴影需显示投影关系 |
| [imgDecoRadius](./uEA83-imgDecoRadius.svg) | EA83 | — | 需呈现圆角控制点 |
| [imgAlignLeft](./uEA84-imgAlignLeft.svg) | EA84 | — | 图片靠左，上下有文字 |
| [imgAlignCenter](./uEA85-imgAlignCenter.svg) | EA85 | — | 图片居中，上下有文字 |
| [imgAlignRight](./uEA86-imgAlignRight.svg) | EA86 | — | 图片靠右，上下有文字 |
| [imgAlignFloatLeft](./uEA87-imgAlignFloatLeft.svg) | EA87 | — | 图片左浮动，右侧文字环绕 |
| [imgAlignFloatRight](./uEA88-imgAlignFloatRight.svg) | EA88 | — | 图片右浮动，左侧文字环绕 |
| [insertHeatmapChart](./uEA8E-insertHeatmapChart.svg) | EA8E | — | 需要表示矩阵中不同的数值强度 |
| [insertSankeyChart](./uEA91-insertSankeyChart.svg) | EA91 | — | 需要表示分流与汇流的带状连接 |
