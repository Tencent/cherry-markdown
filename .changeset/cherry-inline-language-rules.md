---
'cherry-markdown': patch
---

refactor(core): 集中维护行内语法规则

  - 让颜色、背景色、字号、上下标、注音、下划线和高亮共用规则定义，各自创建匹配正则。
  - Milkdown 同步行内规则时直接读取定义，移除对 Cherry Hook 方法的动态执行。
