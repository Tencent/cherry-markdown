# 客户端发布与自动更新

每个 `@cherry-markdown/client@<version>` Release 都包含独立的 `latest.json` 和完整安装包。客户端按页读取 GitHub Releases，跳过其他包、草稿、预发布版本、空清单和未上传完成的清单。在首个有可用客户端版本的页面内按 SemVer 取最高版本。发布时应保持稳定版本号递增。

## 签名配置

公钥已保存在 [tauri.conf.json](../src-tauri/tauri.conf.json) 的 `plugins.updater.pubkey`。维护者在仓库 Settings → Secrets and variables → Actions 中配置两个 Repository secrets。

| 名称 | 内容 |
| --- | --- |
| `CLIENT_SIGNING_PRIVATE_KEY` | 与公钥配对的 Tauri 私钥文件的完整文本 |
| `CLIENT_SIGNING_PRIVATE_KEY_PASSWORD` | 生成该私钥时设置的密码明文 |

不需要配置公钥变量。所有平台和后续版本共用同一对密钥。请分别备份私钥和密码，避免直接替换已发布客户端信任的公钥。更新包签名独立于 Windows 代码签名和 macOS 公证。详见 [Tauri Updater](https://v2.tauri.app/plugin/updater/)。

## 发布与重试

1. Changesets 创建客户端 Release。只有正式发布为 Tauri 构建启用 Cargo 特性 `client-updates`。开发、预览和缓存构建不检查更新。
2. 五个构建任务不接收私钥。保留原下载包，另将两个 macOS 应用分别归档为带架构的 `.app.tar.gz`。
3. 独立的只读签名任务运行 Tauri CLI 的 `signer sign`，仅在签名步骤把两个 Secrets 映射到 CLI 所需的 `TAURI_PRIVATE_KEY` 和 `TAURI_PRIVATE_KEY_PASSWORD`。签名目标包括 Windows x64 / ARM64 的 NSIS、macOS Intel / Apple Silicon 的应用归档和 Linux x64 的 AppImage。
4. 同版本的发布任务串行执行。发布任务用仓库公钥和 minisign 验签，核对附件摘要，上传缺失的文件，再使用实际下载地址和签名内容生成清单。最后上传清单并回读校验。
5. 遇到上传中断，在构建产物保留期内重跑失败的发布任务。脚本只清理对应的 `starter` 残留附件，复用一致的文件。已完整发布且匹配的版本会直接成功。若相同文件名对应不同内容，任务会停止，避免覆盖原版本。请优先复用原构建产物，需要更换已发布内容时发布更高版本。

## 客户端验收

- 手动安装首个支持更新的正式版。0.6.0 没有更新入口，无法自行升级。
- 使用相同密钥发布下一版，检查清单中的五个平台和对应版本、下载地址及签名。
- 启动约 10 秒后自动检查。设置或审阅窗口占用时延后检查，成功检查后 24 小时内不再自动查询。手动检查不受该间隔或跳过版本限制。检查使用 ETag 条件请求，整体超时 30 秒。
- 验证检查和下载可取消。修改设置、取消文档保存、快照写入失败、AI 生成或生成记录写入期间均不应执行安装。MSI 和 DEB 用户通过提示打开相应版本下载页。
- 验证应用重启后版本及文档内容。Windows 启动安装器后会退出应用，若下次启动仍是原版本，应看到重新检查入口。
- 在隔离测试环境验证错误签名会阻止安装。
