---
'cherry-markdown': patch
---

fix(engine): 修复异步 urlProcessor 返回后列表和引用中的图片、链接仍使用旧地址的问题。显式清理段落缓存时同步清理段落 LRU，保留行内缓存。
