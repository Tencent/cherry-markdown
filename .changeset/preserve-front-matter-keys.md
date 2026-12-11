---
'cherry-markdown': patch
---

fix: 保留通过 Front Matter API 写入的含冒号或换行的元数据键，避免再次读取时键名被拆分或遗漏。
