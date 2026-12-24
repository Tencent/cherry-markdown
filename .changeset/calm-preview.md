---
"cherry-markdown": patch
---

fix(previewer): 切换编辑或预览模式后立即销毁实例时，取消待执行的编辑器测量，避免访问已释放的编辑器并输出警告。
