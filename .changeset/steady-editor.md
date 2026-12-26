---
'@cherry-markdown/client': patch
---

fix(client): 切换文件和关闭窗口前等待本地快照写入，避免连续切换编辑器时丢失修改或撤销到上一份文件。
