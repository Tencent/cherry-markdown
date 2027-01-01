# @cherry-markdown/client

## 0.7.0

### Minor Changes

#### ✨ 新功能

- feat(client): 在资源管理器中管理文件，支持快速切换源码和预览 [@RSS1102](https://github.com/RSS1102)([#2112](https://github.com/Tencent/cherry-markdown/pull/2112))([`57cbd03`](https://github.com/Tencent/cherry-markdown/commit/57cbd03142f28e21f272590d8e3b7491753782c4))

  - 在资源管理器顶部新建文件时，文件会放在当前根目录。右键子目录可在其中新建文件或文件夹。
  - 移除原生应用菜单和托盘菜单，保留文件快捷键。可在资源管理器中另存为，或右键文件选择保存、另存为。
  - 左下角文件名后用黄色圆点标记未保存的修改，文件列表同步显示。点击左下角文件名可打开所在文件夹。
  - 在右侧工具栏点击预览按钮可从源码或分屏进入预览，再点击编辑按钮可切回源码。

- feat(client): 新增 AI 写作助手、可选的行内补全和文档版本审阅 [@RSS1102](https://github.com/RSS1102)([#2095](https://github.com/Tencent/cherry-markdown/pull/2095))([`1ed90a3`](https://github.com/Tencent/cherry-markdown/commit/1ed90a37db794122c97a261e1b674b131199cded))

  - 在 Cherry 和 Milkdown 中预览 AI 生成的内容、总结文章并获取写作建议。助手支持流式输出，界面跟随客户端主题。
  - 润色选区或全文时，可对比原文并逐处选择要采纳的修改。
  - 生成记录保存在本地，可搜索并重新打开。
  - 可调整行内补全参数，并单独设置是否在代码块中启用补全。
  - 可编辑、启停或重置内置技能，也可通过 JSON 导入自定义技能。
  - 在设置中统一管理 OpenAI 兼容接口、Anthropic、Gemini 和腾讯云 TokenHub，可获取模型列表、测试连接并为不同模型设置深度思考档位。
  - API Key 按协议和接口地址保存在系统凭据管理器中，重启后仍可使用。可在设置中更换或删除密钥，已保存的密钥不会回传前端。
  - 历史时间线只显示当前文档的版本，默认双栏对比所选版本与上一版本的渲染结果，也可切换到源码对比或与当前稿比较。
  - 恢复整个版本前，客户端会先备份当前稿。

- feat(client): 恢复未命名草稿，打开文件时可选择应用本地快照 [@RSS1102](https://github.com/RSS1102)([#2112](https://github.com/Tencent/cherry-markdown/pull/2112))([`57cbd03`](https://github.com/Tencent/cherry-markdown/commit/57cbd03142f28e21f272590d8e3b7491753782c4))

  - 重启后自动恢复未命名草稿及其历史版本。原文件无法读取时，将未保存的修改恢复为草稿。
  - 打开文件时先显示磁盘内容。如有更新的本地快照，可选择「应用本地版本」，保存后才会写入原文件。
  - 停止输入 500 毫秒后自动保存本地快照，无需设置间隔。
  - 普通快照当天每 5 分钟保留一份，前 3 天每小时一份，更早的每天一份。
  - 每次采纳 AI 修改后单独保留一个版本，并在历史记录中显示模型名称。

#### 🛠️ 其他变更

- 客户端支持在启动时或「设置 → 通用」中检查 GitHub 正式版更新。用户确认后下载并验证完整安装包，保存文档和本地快照后安装重启。MSI 和 DEB 用户可从提示中打开对应版本的下载页。 [@RSS1102](https://github.com/RSS1102)([#2116](https://github.com/Tencent/cherry-markdown/pull/2116))([`501e205`](https://github.com/Tencent/cherry-markdown/commit/501e205c984e6d2ae378bb216d510ba4a88577f5))

### Patch Changes

#### 🐛 Bug 修复

- fix(client): AI 写作收到流式响应的 `[DONE]` 后立即结束读取，避免服务保持连接或后续消息导致已完成的内容一直等待或被判为失败。 [@cdzdd](https://github.com/cdzdd)([#2114](https://github.com/Tencent/cherry-markdown/pull/2114))([`9af0271`](https://github.com/Tencent/cherry-markdown/commit/9af0271156eba599f432024c4d5b4eaa7e1bc33d))

- fix(client): 审阅 AI 建议或历史版本时，保留用户对同一表情或扩展汉字的修改，避免把两个字符各取一半拼成新字符。 [@cdzdd](https://github.com/cdzdd)([#2113](https://github.com/Tencent/cherry-markdown/pull/2113))([`463b286`](https://github.com/Tencent/cherry-markdown/commit/463b28659040c76ef7b4c28eaedf8ce8c30b0622))

#### 📦 依赖更新

- Updated dependencies [[`099529c`](https://github.com/Tencent/cherry-markdown/commit/099529c67428e225f5ee66cb854c4e55d6d8d168), [`03a0ad1`](https://github.com/Tencent/cherry-markdown/commit/03a0ad182e0f77c79824087e37a07b93df9787ad), [`58af4a4`](https://github.com/Tencent/cherry-markdown/commit/58af4a41381139f04c15ab3dccdc205c20f941f8), [`b83bd63`](https://github.com/Tencent/cherry-markdown/commit/b83bd639f39301578d3a658977cb37ccb1ebd968), [`0fb96d5`](https://github.com/Tencent/cherry-markdown/commit/0fb96d54c354181d228c60ff7fcc1e57a1afb2aa), [`873eb99`](https://github.com/Tencent/cherry-markdown/commit/873eb99b7a50187c77797d00f270fd39fee12a12), [`4afbc4d`](https://github.com/Tencent/cherry-markdown/commit/4afbc4df519d03544d7793c1438d15cbcfef1576), [`ec23f20`](https://github.com/Tencent/cherry-markdown/commit/ec23f202b6d09e56220f5f783936650a9a28ae2e), [`37fe417`](https://github.com/Tencent/cherry-markdown/commit/37fe41708e37e9d6df8dd2adba2bb9c4bae98ffd), [`68b6a9e`](https://github.com/Tencent/cherry-markdown/commit/68b6a9ed2f7960935bfa4c0f097fe191252e1aac), [`a0e8391`](https://github.com/Tencent/cherry-markdown/commit/a0e8391f6b3a6d13a38d53dde4337a2bf4db6129), [`6d9578e`](https://github.com/Tencent/cherry-markdown/commit/6d9578e01fdcf423c7287d348dd7dda6ebae637c), [`c83133b`](https://github.com/Tencent/cherry-markdown/commit/c83133b31a485bd7dcf8c81b8985aa426412e503), [`ec229f7`](https://github.com/Tencent/cherry-markdown/commit/ec229f7d45a6b51ebeec8d645bdd952bb7860e7f), [`19f9c6f`](https://github.com/Tencent/cherry-markdown/commit/19f9c6f5296056a504cb7bd0117a288d26ee3a6f), [`91c810c`](https://github.com/Tencent/cherry-markdown/commit/91c810c416429d996fdde70e2b2cc5355d10ea1b), [`823c5c2`](https://github.com/Tencent/cherry-markdown/commit/823c5c2974416959d50c8f894cf188f781f82ed0)]:
  - cherry-markdown@0.11.18

## 0.6.0

### Minor Changes

#### ✨ 新功能

- feat(client): 统一客户端与编辑器主题，支持设置实时预览和独立切换专注模式 [@RSS1102](https://github.com/RSS1102)([#2079](https://github.com/Tencent/cherry-markdown/pull/2079))([`ee1f92f`](https://github.com/Tencent/cherry-markdown/commit/ee1f92f1006ce8da0303fc96b890428e5b7eec6c))

  - **新功能** 在编辑器右侧选择主题，侧栏、状态栏、目录、弹窗和所见即所得编辑器同步切换配色。
  - **新功能** 设置按通用、编辑器和图床分组。语言、隐藏文件显示、正文字号和专注模式宽度可即时预览，取消后恢复原设置。
  - **新功能** 原生文件菜单支持新建、打开、保存和另存为及对应快捷键，保存成功或失败时显示提示。
  - **交互优化** 进入或退出专注模式时保留当前编辑视图。所见即所得模式也能使用右侧面板。
  - **交互优化** 资源管理器按需加载目录，保留展开状态和滚动位置。改进失效路径提示、窄窗口下的状态栏和浮动目录交互。
  - **问题修复** 切换文件或关闭窗口前等待本地快照写入。重复打开当前文件时保留未保存的内容和撤销历史。
  - **问题修复** 防止切换文档时保存到错误文件，避免另存为期间的新编辑写入原文档历史。未命名草稿首次编辑后也可查看历史版本。
  - **问题修复** 修复所见即所得模式重启后主题未恢复、切换语言后部分提示未更新及图床连接状态过期的问题。

### Patch Changes

#### 🐛 Bug 修复

- fix(client): 修复长截图导出可能卡住的问题，按需加载截图和 Word 导出模块，减少打开和另存文件时的重复写入，并移除无法打开的 Draw.io 菜单项。 [@RSS1102](https://github.com/RSS1102)([#2087](https://github.com/Tencent/cherry-markdown/pull/2087))([`5dfdcad`](https://github.com/Tencent/cherry-markdown/commit/5dfdcad704709f68e9b38ea8674d882a8b03b5fb))

#### 📦 依赖更新

- Updated dependencies [[`9be3981`](https://github.com/Tencent/cherry-markdown/commit/9be398100095a8e7c08aa6bd4ca23fb3bede785c), [`eb02ae7`](https://github.com/Tencent/cherry-markdown/commit/eb02ae78067b7fc4c451ae28719abf4a42b47c2a), [`ca58dc7`](https://github.com/Tencent/cherry-markdown/commit/ca58dc792264901e5d51ef71a2487be14ca74863), [`423a32f`](https://github.com/Tencent/cherry-markdown/commit/423a32f4e2e78d66cc21f6bdee85dc8d0472e33c), [`7157105`](https://github.com/Tencent/cherry-markdown/commit/7157105a8df5a498158b264cdddbac07632250eb)]:
  - cherry-markdown@0.11.17

## 0.5.6

### Patch Changes

#### ✨ 新功能

- feat(client): 支持在设置中调整编辑区和预览区的正文字号。 [@escaleraalcielo](https://github.com/escaleraalcielo)([#2048](https://github.com/Tencent/cherry-markdown/pull/2048))([`0b79a54`](https://github.com/Tencent/cherry-markdown/commit/0b79a54fb42a0a7319e1f6a56486cc971d4f6ee2))

- feat(client): 新增英文界面，支持在设置中切换语言，并补齐英语和俄语语言包中缺失的 `theme` 和 `file` 翻译条目。 [@escaleraalcielo](https://github.com/escaleraalcielo)([#2049](https://github.com/Tencent/cherry-markdown/pull/2049))([`b55a11b`](https://github.com/Tencent/cherry-markdown/commit/b55a11be5ac284386e7dfd27bbbb593d1e71d1ac))

#### 🐛 Bug 修复

- fix(client): localize the content font size settings section in the English UI. [@escaleraalcielo](https://github.com/escaleraalcielo)([#2067](https://github.com/Tencent/cherry-markdown/pull/2067))([`3ca89c7`](https://github.com/Tencent/cherry-markdown/commit/3ca89c725b90d526307b46edb4ae5981e1b12a16))

#### 📦 依赖更新

- Updated dependencies [[`8f12086`](https://github.com/Tencent/cherry-markdown/commit/8f120867daf702a52aef0a326759dc30fe3c633e), [`1ada022`](https://github.com/Tencent/cherry-markdown/commit/1ada0228515a0b7ee355bd394fe9622888b254af), [`433c298`](https://github.com/Tencent/cherry-markdown/commit/433c298eb5a17d55b99f32bc3910a9b74e18e645), [`9f5be14`](https://github.com/Tencent/cherry-markdown/commit/9f5be14128ab50a00f82d4637f78b51150f768f4), [`70714b7`](https://github.com/Tencent/cherry-markdown/commit/70714b751dafee4a7ef8860aab49d1870183b3d0), [`f07444f`](https://github.com/Tencent/cherry-markdown/commit/f07444f09b722897e9cd60503efe48339c4e853c), [`b55a11b`](https://github.com/Tencent/cherry-markdown/commit/b55a11be5ac284386e7dfd27bbbb593d1e71d1ac), [`8a130ef`](https://github.com/Tencent/cherry-markdown/commit/8a130ef1e26c5c6b8d0b57aa6e6cf60cca9337a9), [`7af78d2`](https://github.com/Tencent/cherry-markdown/commit/7af78d275f4771d997909f50ac46899814509616), [`e5ea849`](https://github.com/Tencent/cherry-markdown/commit/e5ea849e1564edf7b88226b0d1231c3ced039d42), [`e5655d0`](https://github.com/Tencent/cherry-markdown/commit/e5655d0a093c8190580208e39435570bdf49b1d1), [`ac38202`](https://github.com/Tencent/cherry-markdown/commit/ac382022defc59d8e112ca2671e26247734ee778), [`21c9c0d`](https://github.com/Tencent/cherry-markdown/commit/21c9c0dcef2ef0e4a847b325b1b371088d22103f), [`90c5485`](https://github.com/Tencent/cherry-markdown/commit/90c5485012a0f2c1ee10dac0046711ed7ee57907), [`a7b396b`](https://github.com/Tencent/cherry-markdown/commit/a7b396b5efdf6740da137f54c73727188e544cb7), [`c1ce075`](https://github.com/Tencent/cherry-markdown/commit/c1ce075331db3d433220b62a941dfdee5462efef), [`eb23829`](https://github.com/Tencent/cherry-markdown/commit/eb23829594dbd32193aad8c4d31f19ead2ddf3ad), [`f243883`](https://github.com/Tencent/cherry-markdown/commit/f2438831ab0eaf3cd89f02e5e621b9e08193ef1b), [`5795ea9`](https://github.com/Tencent/cherry-markdown/commit/5795ea97728ca90fee02bde7b4dd0c747495afc8), [`bbc3f04`](https://github.com/Tencent/cherry-markdown/commit/bbc3f04d88a95df4b6612be8e6f0e16cefcd26fb), [`2578f04`](https://github.com/Tencent/cherry-markdown/commit/2578f0442ed9a24fa370ac2b2afdf108f7d3a474), [`31662c8`](https://github.com/Tencent/cherry-markdown/commit/31662c8680b9de11be66b3fae307ce03bd2bc153), [`0f65b4c`](https://github.com/Tencent/cherry-markdown/commit/0f65b4c76fcc8b6d48b6b1978182159ece517561)]:
  - cherry-markdown@0.11.16

## 0.5.5

### Patch Changes

#### 📦 依赖更新

- Updated dependencies [[`3584dd1`](https://github.com/Tencent/cherry-markdown/commit/3584dd1e7f246984be17c52853561545885ba4f8), [`77fdf18`](https://github.com/Tencent/cherry-markdown/commit/77fdf18e45a81a86eee207a08dd45e16501da4c6), [`719abc4`](https://github.com/Tencent/cherry-markdown/commit/719abc4be69b56095819399d4ee735869e01277a), [`221bbdb`](https://github.com/Tencent/cherry-markdown/commit/221bbdb90c11dcbba9b1230b71915536dd4a2735), [`29113d0`](https://github.com/Tencent/cherry-markdown/commit/29113d09a0f50871c7311a4b63577dc44e967a19), [`666fc30`](https://github.com/Tencent/cherry-markdown/commit/666fc307266b6033bc61d33022edfc4ba3349aba), [`93b6a5c`](https://github.com/Tencent/cherry-markdown/commit/93b6a5c2b971bce2bfcb977acbb843fbfbb656f3), [`2725a11`](https://github.com/Tencent/cherry-markdown/commit/2725a119bb59007039eb89bf905aba5ff5fad0c1), [`82c2128`](https://github.com/Tencent/cherry-markdown/commit/82c212881fda74741b54775e11cdd4d1bbdc393d), [`36c7687`](https://github.com/Tencent/cherry-markdown/commit/36c7687df94843c6e17794af8abf1af13f1d487a), [`f9c536b`](https://github.com/Tencent/cherry-markdown/commit/f9c536ba11beea70e1c72a896c4b8110c26533f3), [`090dc90`](https://github.com/Tencent/cherry-markdown/commit/090dc90d342b739a4c7f08f8d923ff1760cf73ab), [`cfe7931`](https://github.com/Tencent/cherry-markdown/commit/cfe7931aee3c0059ff7205a763b16d0bec978c53), [`7c21d10`](https://github.com/Tencent/cherry-markdown/commit/7c21d10818fd93a793f78dbaa26e2074f47c3c8a), [`e5c8d72`](https://github.com/Tencent/cherry-markdown/commit/e5c8d7280476fc2d9ef1d875a4485c0e1d9efcd9), [`55290e2`](https://github.com/Tencent/cherry-markdown/commit/55290e2afdc25156b4e67af9871354cdbee1b4db), [`ebcdcc3`](https://github.com/Tencent/cherry-markdown/commit/ebcdcc32e9c16d11ab7d8dba57157f073cc2d624), [`aebe451`](https://github.com/Tencent/cherry-markdown/commit/aebe45155e69e1f34efca67f014d34fda09ba7ba), [`9743f52`](https://github.com/Tencent/cherry-markdown/commit/9743f5227f9b7a7a5e499a761fc063b8d5740c65), [`b94c8ea`](https://github.com/Tencent/cherry-markdown/commit/b94c8ea5c65988346d8e5c119a36e53e0c117a96), [`2f674bc`](https://github.com/Tencent/cherry-markdown/commit/2f674bcde3571cc0dfb7c592897319586e85a358), [`cea4b91`](https://github.com/Tencent/cherry-markdown/commit/cea4b911fbf4ac0555c63445deddacaeac473541), [`c8f3796`](https://github.com/Tencent/cherry-markdown/commit/c8f3796ed37fa5d3df47d0eda6194f7740283095), [`b818a5a`](https://github.com/Tencent/cherry-markdown/commit/b818a5abbb4195773889482641661940f60eef4c), [`55a3e6f`](https://github.com/Tencent/cherry-markdown/commit/55a3e6fcbb9edda5120747562e85d980459faa85), [`c104373`](https://github.com/Tencent/cherry-markdown/commit/c1043737c793b8b507494dd7aa66e46a6e0fe1b8), [`441c40c`](https://github.com/Tencent/cherry-markdown/commit/441c40c92ae022816d144a2183b0b569ec7a8c96), [`6acb37f`](https://github.com/Tencent/cherry-markdown/commit/6acb37f8d79dd7e6ab3146cbdf5ec70a0414251a), [`607b072`](https://github.com/Tencent/cherry-markdown/commit/607b0724e8515584f2f7fb0bd407335d22fa2835), [`fa23a74`](https://github.com/Tencent/cherry-markdown/commit/fa23a74f3a0af61715a8f9895b1765daeccab356), [`8c5fd73`](https://github.com/Tencent/cherry-markdown/commit/8c5fd73b3d11cc793d150a385d3afe00a9938a49), [`e43096b`](https://github.com/Tencent/cherry-markdown/commit/e43096bfde062b8bcaad640f3391ea10b92cd607), [`2fbe955`](https://github.com/Tencent/cherry-markdown/commit/2fbe955c595e38b7825b22ea4332c7120ea146d9)]:
  - cherry-markdown@0.11.15

## 0.5.4

### Patch Changes

- fix: #1383 让 tauri:build 在 Tauri 解析配置前同步版本号 [@lnuxe](https://github.com/lnuxe)([#1972](https://github.com/Tencent/cherry-markdown/pull/1972))([`32f01de`](https://github.com/Tencent/cherry-markdown/commit/32f01de62b499610ea9c1e0e70634631c99383a0))
- chore(deps): 更新 Mermaid 和 ECharts

  - 桌面客户端内置的 ECharts 从 6.0.0 升级至 6.1.0。该版本中，`tooltip.valueFormatter` 的第二个参数改为原始数据索引。如需将 `axis.startValue` 同时用作坐标轴最小值，请显式设置 `axis.min`。这些变化也适用于使用 ECharts 6.1 的 Milkdown 项目。 [@RSS1102](https://github.com/RSS1102)([#1965](https://github.com/Tencent/cherry-markdown/pull/1965))([`89af8d9`](https://github.com/Tencent/cherry-markdown/commit/89af8d9e0117a7ac6abbf50463cd19cdfce9a567))

- Updated dependencies [[`e454aa8`](https://github.com/Tencent/cherry-markdown/commit/e454aa8b5bc092b60a2d24e8a41615c5795554a2), [`62248d3`](https://github.com/Tencent/cherry-markdown/commit/62248d3c6d0d16ac5755461df3d2d6d9e2c42e7d), [`a6b0d1f`](https://github.com/Tencent/cherry-markdown/commit/a6b0d1fb53a1e449c95582ff62c5ed9e2d4361c1), [`0221c4c`](https://github.com/Tencent/cherry-markdown/commit/0221c4c98ad86537a54ebd299121730853983f18), [`4a7626a`](https://github.com/Tencent/cherry-markdown/commit/4a7626a54422bfdc047f3c562172066c47edf8a7), [`392fee3`](https://github.com/Tencent/cherry-markdown/commit/392fee359a1f59daf806c512cb71e5e43e53069a), [`49454d6`](https://github.com/Tencent/cherry-markdown/commit/49454d6b2bc87b07eb1b352cb6e904d3000beb8e), [`155afac`](https://github.com/Tencent/cherry-markdown/commit/155afac71f27e0f8dd35993c66f2c4c09dc320d9), [`41cd08a`](https://github.com/Tencent/cherry-markdown/commit/41cd08aeff025c277422d60e1af1450c4fecc51c), [`89af8d9`](https://github.com/Tencent/cherry-markdown/commit/89af8d9e0117a7ac6abbf50463cd19cdfce9a567), [`561d59c`](https://github.com/Tencent/cherry-markdown/commit/561d59c5895a5b83be8b462c85ab3bdac16d17ca), [`4feb275`](https://github.com/Tencent/cherry-markdown/commit/4feb275e2bfe4fdd86b15eab16282f33862496be), [`3981731`](https://github.com/Tencent/cherry-markdown/commit/3981731391d0e0de2a06bf187fc67c50e523564d), [`ce2664f`](https://github.com/Tencent/cherry-markdown/commit/ce2664f25e21107e41d271b0b00af070cbd79a7e)]:
  - cherry-markdown@0.11.14

## 0.5.3

### Patch Changes

- feat: 支持配置是否显示隐藏文件（#1930） [@sunsonliu](https://github.com/sunsonliu)([#1931](https://github.com/Tencent/cherry-markdown/pull/1931))([`839ce69`](https://github.com/Tencent/cherry-markdown/commit/839ce6927601684f5bd70918d6bb240176288dec))
- feat: 提供 Windows ARM64 安装包 [@sunsonliu](https://github.com/sunsonliu)([#1939](https://github.com/Tencent/cherry-markdown/pull/1939))([`9223b0d`](https://github.com/Tencent/cherry-markdown/commit/9223b0daabf3dbe48a3abc5c6e052cb5f4c8a4a7))
- Updated dependencies [[`1be27df`](https://github.com/Tencent/cherry-markdown/commit/1be27df42044f0871a408518e53490b4341d1dce), [`2318517`](https://github.com/Tencent/cherry-markdown/commit/23185172a985e0f10714dba70921e6806c9d854a), [`1e76861`](https://github.com/Tencent/cherry-markdown/commit/1e76861a0a8d1cc2f7982e92312b792340f6b895), [`8112362`](https://github.com/Tencent/cherry-markdown/commit/81123621dee47c07fa6c85fa67c96d8eee855164), [`b2cc414`](https://github.com/Tencent/cherry-markdown/commit/b2cc4149a20989acc3e7dba842c2c21eab235825), [`464480b`](https://github.com/Tencent/cherry-markdown/commit/464480b59e31f58f452a3a5e483abd2213c5c205)]:
  - cherry-markdown@0.11.13

## 0.5.2

### Patch Changes

- feat(client): 支持配置专注模式宽度，并新增本地历史版本功能。

- 固定宽度支持 400–1600 px，默认 800 px，保存后立即生效。
- 自动保存本地版本并按时间聚合快照，支持差异预览和版本删除。
- 打开文件时提示可恢复的较新本地版本，切换文件不再弹出未保存确认框。
- 状态栏新增自动快照提示和历史版本入口，修复预览区域无法滚动的问题。 [@sunsonliu](https://github.com/sunsonliu)([#1866](https://github.com/Tencent/cherry-markdown/pull/1866))([`7ea1856`](https://github.com/Tencent/cherry-markdown/commit/7ea1856c4322e59723bbe6e3c4f841efc156acaf))
- fix: 修复切换书写模式时的宽度处理逻辑，并优化客户端的模式切换入口。 [@sunsonliu](https://github.com/sunsonliu)([#1894](https://github.com/Tencent/cherry-markdown/pull/1894))([`94ceca1`](https://github.com/Tencent/cherry-markdown/commit/94ceca1d1dfb63a8e777c088f39c60ac6b88d653))
- feat: 新增 `clearUndoRedo()` 接口，客户端切换文件时清空撤销历史，并优化本地版本存储。 [@sunsonliu](https://github.com/sunsonliu)([#1867](https://github.com/Tencent/cherry-markdown/pull/1867))([`da119ee`](https://github.com/Tencent/cherry-markdown/commit/da119eeb41c64983255054b39c3acb528c330685))
- Updated dependencies [[`8c4f17b`](https://github.com/Tencent/cherry-markdown/commit/8c4f17b2993eaeef7cf38297b181b971234ee967), [`11652f3`](https://github.com/Tencent/cherry-markdown/commit/11652f3c0597440175d1d637e6ca9c1d134ffe81), [`5bb02e3`](https://github.com/Tencent/cherry-markdown/commit/5bb02e30e5da6e579cdb383882b1e880a44f627b), [`9b221b3`](https://github.com/Tencent/cherry-markdown/commit/9b221b34f6d0a070716a8693bab11430315fc286), [`1634d64`](https://github.com/Tencent/cherry-markdown/commit/1634d64aae831f3af9547decb0ced15e5156e395), [`f499816`](https://github.com/Tencent/cherry-markdown/commit/f49981651326cb4ce19269539cd025f1747ddc66), [`947d43e`](https://github.com/Tencent/cherry-markdown/commit/947d43eecf849ff90aba604dc5977ce31c9728d3), [`2b0706c`](https://github.com/Tencent/cherry-markdown/commit/2b0706cf66a4c00a1ca3f5c7224f3ed02e2a3e7f), [`94ceca1`](https://github.com/Tencent/cherry-markdown/commit/94ceca1d1dfb63a8e777c088f39c60ac6b88d653), [`da119ee`](https://github.com/Tencent/cherry-markdown/commit/da119eeb41c64983255054b39c3acb528c330685), [`bab96a4`](https://github.com/Tencent/cherry-markdown/commit/bab96a4268fb7ce2d15b54d0ba9e9868ea96aba9), [`b7b33dd`](https://github.com/Tencent/cherry-markdown/commit/b7b33ddaf3fcc6c9898c7c70bdbb4b7fe9b4e691), [`94fcefd`](https://github.com/Tencent/cherry-markdown/commit/94fcefd739f11794ca19bce58598c8f926c17e30), [`e803d07`](https://github.com/Tencent/cherry-markdown/commit/e803d0784feddeb8aef28fba9f187b9c5eebec55), [`5001137`](https://github.com/Tencent/cherry-markdown/commit/500113765186189d8ec99e35c7071d8e8d6aabd1), [`d12bc62`](https://github.com/Tencent/cherry-markdown/commit/d12bc6246387d6b55432374cada5faaa753c5617), [`6e0300a`](https://github.com/Tencent/cherry-markdown/commit/6e0300a433cd0c9361ab8714e4677c9b55816fbf), [`41271d5`](https://github.com/Tencent/cherry-markdown/commit/41271d5cad0a150bbf24a3422e2b21c5856ece7e), [`856bf21`](https://github.com/Tencent/cherry-markdown/commit/856bf214c92622893a217cc79aa8ecdbe818205a)]:
  - cherry-markdown@0.11.11

## 0.5.1

### Patch Changes

- feat: 客户端增加导出长图、pdf、docs等能力 [@sunsonliu](https://github.com/sunsonliu)([#1859](https://github.com/Tencent/cherry-markdown/pull/1859))([`fe5dc16`](https://github.com/Tencent/cherry-markdown/commit/fe5dc168087c2aea8c958719a4f09b69b72865f9))
- 修复 `brace-expansion` 受影响版本引起的高危拒绝服务漏洞（CVE-2026-13149），并将相关依赖链更新到已修复版本。 [@RSS1102](https://github.com/RSS1102)([#1849](https://github.com/Tencent/cherry-markdown/pull/1849))([`3903da1`](https://github.com/Tencent/cherry-markdown/commit/3903da1e818ba67886cfeddf64506cd123e61b5b))
- fix: #1853 客户端导出word后出现弹窗无法关闭 [@sunsonliu](https://github.com/sunsonliu)([#1858](https://github.com/Tencent/cherry-markdown/pull/1858))([`4d81982`](https://github.com/Tencent/cherry-markdown/commit/4d819826468f44c918a1dd9879865aaf369a1205))
- Updated dependencies [[`ba1f07c`](https://github.com/Tencent/cherry-markdown/commit/ba1f07ca2644142d415b16cfe432db335c44ca27), [`327877a`](https://github.com/Tencent/cherry-markdown/commit/327877ab1aab1e612660ca845b02dab0c646834e), [`72c7036`](https://github.com/Tencent/cherry-markdown/commit/72c7036d915ca88bccfb6cd1989ff3a17b1e348c), [`d302daa`](https://github.com/Tencent/cherry-markdown/commit/d302daa70a653a053dda363d7e04b95bdeed11ad)]:
  - cherry-markdown@0.11.10

## 0.5.0

### Minor Changes

- feat: 客户端增加所见即所得编辑模式 [@sunsonliu](https://github.com/sunsonliu)([#1835](https://github.com/Tencent/cherry-markdown/pull/1835))([`9931722`](https://github.com/Tencent/cherry-markdown/commit/9931722e36d53882c8ecf7e1e8af753105739240))

### Patch Changes

- style: 优化工具栏样式；同步时间线toolbar [@sunsonliu](https://github.com/sunsonliu)([#1834](https://github.com/Tencent/cherry-markdown/pull/1834))([`b773156`](https://github.com/Tencent/cherry-markdown/commit/b77315616c84369024a31b5d06b4786115b93d5e))
- Updated dependencies [[`3dd4cb7`](https://github.com/Tencent/cherry-markdown/commit/3dd4cb72d26cd16cf324d271fe01e31d64f85ddf), [`03fe16e`](https://github.com/Tencent/cherry-markdown/commit/03fe16e16eacbcf2ba04b3262bc8ab152bf486be), [`d87f2e9`](https://github.com/Tencent/cherry-markdown/commit/d87f2e9bb11309cfd8566d8a9f84520a71ab44aa), [`6c4f049`](https://github.com/Tencent/cherry-markdown/commit/6c4f0490f8f189ddcad216dcb55ffc1d41c04786), [`3e9105c`](https://github.com/Tencent/cherry-markdown/commit/3e9105c47582b0e76045e301f2569b80c8ea163f), [`4100bfd`](https://github.com/Tencent/cherry-markdown/commit/4100bfd07019a48aa06ea982f5abeaccb67ab185)]:
  - cherry-markdown@0.11.9

## 0.4.1

### Patch Changes

- feat: 增加等宽字体，增加记忆能力 [@sunsonliu](https://github.com/sunsonliu)([#1809](https://github.com/Tencent/cherry-markdown/pull/1809))([`ad3195b`](https://github.com/Tencent/cherry-markdown/commit/ad3195bbd288ee9f7360f38eb8d242b2d2f2e7ef))
- feat: 客户端增加设置图床功能 [@sunsonliu](https://github.com/sunsonliu)([#1810](https://github.com/Tencent/cherry-markdown/pull/1810))([`faa668e`](https://github.com/Tencent/cherry-markdown/commit/faa668e88c8209535d4f06c2cbe7392c19c2d6f7))
- style: 优化样式，cherry的主题可以和编辑器主体联动 [@sunsonliu](https://github.com/sunsonliu)([#1805](https://github.com/Tencent/cherry-markdown/pull/1805))([`6d18071`](https://github.com/Tencent/cherry-markdown/commit/6d18071e3b0a1b43d923987f3a201df5f3b6e124))
- Updated dependencies [[`6c06ae1`](https://github.com/Tencent/cherry-markdown/commit/6c06ae15e2af1d76d733238ff7e9d38750039d42), [`ea5e28e`](https://github.com/Tencent/cherry-markdown/commit/ea5e28eaead001447990a2655cf50f1b5a4dc7a5), [`d26584f`](https://github.com/Tencent/cherry-markdown/commit/d26584f0c534f6af9d408310a3f38e6d3d6458e5), [`1d5addf`](https://github.com/Tencent/cherry-markdown/commit/1d5addf70fa3ef27ec56fdb880876870e12d85c6), [`90f8a1d`](https://github.com/Tencent/cherry-markdown/commit/90f8a1d471d8c078f53e7fc58ece34a23cbe6281), [`8455fd5`](https://github.com/Tencent/cherry-markdown/commit/8455fd5a68b9d0a4ab0a8b50f238febd445c3340), [`b651278`](https://github.com/Tencent/cherry-markdown/commit/b651278206aab6fbf27a95b674b88f66b3735473), [`497170a`](https://github.com/Tencent/cherry-markdown/commit/497170a391e1cb84575182f8d6a8772f6b31b15c)]:
  - cherry-markdown@0.11.7

## 0.4.0

### Minor Changes

- refactor(client): 重构客户端 UI 并增强桌面端编辑体验。

  - 将客户端 UI 组件从 Vue SFC 迁移为 TSX，保留原有文件、编辑器和状态栏行为。
  - 优化左侧工作区，支持面板宽度拖拽、图标提示、当前文件定位、右键菜单视口避让和最近文件按日期分组。
  - 支持在 macOS Finder 中通过文件关联打开 Markdown/Text 文件，并保留 Windows 双击打开文件能力。 [@sunsonliu](https://github.com/sunsonliu)([#1793](https://github.com/Tencent/cherry-markdown/pull/1793))([`a5f6841`](https://github.com/Tencent/cherry-markdown/commit/a5f684139c9d170187ff3c6078ebf1380fcaae31))

### Patch Changes

- feat(client): Windows 安装包新增：安装时注册系统自带的文本预览处理器，使资源管理器预览窗格可直接查看 `.md` / `.markdown` 源码
  - 安装向导支持选择"为当前用户"或"为所有用户"安装，卸载时会一并清理
  - 修复编辑区无法滚动的问题 [@sunsonliu](https://github.com/sunsonliu)([#1802](https://github.com/Tencent/cherry-markdown/pull/1802))([`01bfd3c`](https://github.com/Tencent/cherry-markdown/commit/01bfd3c7d8051bccbcd17cc4a26912331b0f0fc1))
- feat(client): 客户端底部状态栏增加「专注模式」开关
  - 在预览模式下支持点击图片查看大图
  - 统一图标风格，优化悬浮目录样式
  - 纯预览模式时，限制预览区的最大宽度为1024px [@sunsonliu](https://github.com/sunsonliu)([#1800](https://github.com/Tencent/cherry-markdown/pull/1800))([`9450c81`](https://github.com/Tencent/cherry-markdown/commit/9450c813fc289b9480f61bb560f6ede8767f2b83))
- Updated dependencies [[`fd1e18d`](https://github.com/Tencent/cherry-markdown/commit/fd1e18d18f64e4c4cd7f2a98634ca3af2904fcd9)]:
  - cherry-markdown@0.11.6

## 0.3.1

### Patch Changes

- fix: 修复Windows下路径报错的问题 [@sunsonliu](https://github.com/sunsonliu)([#1759](https://github.com/Tencent/cherry-markdown/pull/1759))([`d800673`](https://github.com/Tencent/cherry-markdown/commit/d8006734c0cc848647917af33222a4604cfa3489))
- Updated dependencies [[`1fe23d4`](https://github.com/Tencent/cherry-markdown/commit/1fe23d43a13ded6f0b15fbfbbc67dcd313a05771), [`135d212`](https://github.com/Tencent/cherry-markdown/commit/135d212fb929f532c5e8efbb8f0f9327a347c5a2), [`43495c4`](https://github.com/Tencent/cherry-markdown/commit/43495c4fb8c8b6a46871f5168a51dae366e395df), [`2a3407f`](https://github.com/Tencent/cherry-markdown/commit/2a3407fa5384f774aa5b6c15a9cf46f1e44fb50f), [`d004126`](https://github.com/Tencent/cherry-markdown/commit/d00412618d56f5e858253c2e8c5b9fec295ccdd9), [`572f204`](https://github.com/Tencent/cherry-markdown/commit/572f204571e25b4d80256075f1e3a6e8d12404fc)]:
  - cherry-markdown@0.11.3

## 0.3.0

### Minor Changes

- feat: 优化客户端功能，增加图表、公式、拼音等功能的支持 [@sunsonliu](https://github.com/sunsonliu)([#1548](https://github.com/Tencent/cherry-markdown/pull/1548))([`bc917e2`](https://github.com/Tencent/cherry-markdown/commit/bc917e25e63954afcff681b45e94f6c910e0dade))

### Patch Changes

- chore:`@types/node` 升级为 `@20.10.6` [@RSS1102](https://github.com/RSS1102)([#1579](https://github.com/Tencent/cherry-markdown/pull/1579))([`68017a4`](https://github.com/Tencent/cherry-markdown/commit/68017a4eec2705c33b4fd28dc7433097f4f06cc7))
- Updated dependencies [[`03fa646`](https://github.com/Tencent/cherry-markdown/commit/03fa6462f692332521551f2e953ebac2146aec4a), [`253d68f`](https://github.com/Tencent/cherry-markdown/commit/253d68fc92f1de27511c02f955834186b874f119), [`b8e9459`](https://github.com/Tencent/cherry-markdown/commit/b8e9459466fd4e3e5a82bdf08c8b1830d962a576), [`c2b9e9e`](https://github.com/Tencent/cherry-markdown/commit/c2b9e9ea874c319015fae1829ec3896de772464e), [`c658115`](https://github.com/Tencent/cherry-markdown/commit/c6581157cb58db484d261368db70ea542d489b80), [`98d0f88`](https://github.com/Tencent/cherry-markdown/commit/98d0f888ed2c19486d0556a7ba94567e04412f0d), [`3d4e6bc`](https://github.com/Tencent/cherry-markdown/commit/3d4e6bca940da60c013e4a6d615a3ba908b89005), [`9965e48`](https://github.com/Tencent/cherry-markdown/commit/9965e487adf726a3abeae3be4f7a7b2964e54acb), [`b5dbc94`](https://github.com/Tencent/cherry-markdown/commit/b5dbc9418f5937ade270f061a9b2a975c71b7ecb), [`8ca33f1`](https://github.com/Tencent/cherry-markdown/commit/8ca33f18680d70867e1678e3beca6b1d57880111), [`77815d1`](https://github.com/Tencent/cherry-markdown/commit/77815d1327ec38e8a9517b6db841e6470053dd1e), [`b6d6460`](https://github.com/Tencent/cherry-markdown/commit/b6d64603f165c71f035b48791e02879125e0598f), [`1bbdab7`](https://github.com/Tencent/cherry-markdown/commit/1bbdab73fa775fadb62a27123a4613a0a67fb0e6), [`e51ae4b`](https://github.com/Tencent/cherry-markdown/commit/e51ae4b3c741d46f051bcd2db9017832b51b3499), [`1648dc0`](https://github.com/Tencent/cherry-markdown/commit/1648dc0359452383f34d10d21318411c28b91cc2), [`0a3a631`](https://github.com/Tencent/cherry-markdown/commit/0a3a631256f5f2c5ac91ac685f0c2ac8c693ab03), [`8f776a7`](https://github.com/Tencent/cherry-markdown/commit/8f776a716d644f225467eed16674d9cc1de2238d), [`76f156f`](https://github.com/Tencent/cherry-markdown/commit/76f156f7f58a9a34d5a80fd7af193d88e826a1fb), [`c1957e3`](https://github.com/Tencent/cherry-markdown/commit/c1957e3a269801c9f023a424c2ab153123c877a4), [`1e8308b`](https://github.com/Tencent/cherry-markdown/commit/1e8308b222631d6fd93d9c4d5d3e2442e4311107), [`f5e01e9`](https://github.com/Tencent/cherry-markdown/commit/f5e01e98be5bb73928c3377f3344b1b437b90128), [`e24d7cd`](https://github.com/Tencent/cherry-markdown/commit/e24d7cd40d97b75b23bea5b866695cf53117590c), [`68017a4`](https://github.com/Tencent/cherry-markdown/commit/68017a4eec2705c33b4fd28dc7433097f4f06cc7), [`1c2b4ea`](https://github.com/Tencent/cherry-markdown/commit/1c2b4eaf993f0f9db8e863b22211df5dec0153b5), [`827ccf9`](https://github.com/Tencent/cherry-markdown/commit/827ccf96f524d3a3e4668a50371be371f0a8feac), [`c0fbc35`](https://github.com/Tencent/cherry-markdown/commit/c0fbc35419a6027a282accac60e1ce023ad7860f), [`8b190e9`](https://github.com/Tencent/cherry-markdown/commit/8b190e9dcb622946085cb483dc7423fbec092ce5), [`3110c04`](https://github.com/Tencent/cherry-markdown/commit/3110c04de16182062fffb253b0b2060a82d633a8), [`d624871`](https://github.com/Tencent/cherry-markdown/commit/d624871c48aecc46abd4cd05100d0a50f0e2ff61), [`233834d`](https://github.com/Tencent/cherry-markdown/commit/233834d382b6bef9d6d2ecbb81e3b0137a4509e0), [`b559a2a`](https://github.com/Tencent/cherry-markdown/commit/b559a2aea06dd470e0fd5bacf24e40a25ecbcbb4), [`033ca64`](https://github.com/Tencent/cherry-markdown/commit/033ca6424f32b8e43a2817fb7adfae2809ff3c52), [`52c42da`](https://github.com/Tencent/cherry-markdown/commit/52c42da70c220c4e69f75c46403954d168b45633), [`755dd8c`](https://github.com/Tencent/cherry-markdown/commit/755dd8cd8cca0cc748384f51c64f9ce6ebcc9cb4), [`c15f54f`](https://github.com/Tencent/cherry-markdown/commit/c15f54f5c514c541f98e7f3fcd12d64b18c02788), [`5d2d0be`](https://github.com/Tencent/cherry-markdown/commit/5d2d0be8fe879775bb35359d660a69e205ea3467), [`2478d68`](https://github.com/Tencent/cherry-markdown/commit/2478d680595156078f555043fd3d9cb9d7ba7daf), [`e069033`](https://github.com/Tencent/cherry-markdown/commit/e069033baa5ed51ecbd0fa6bfe54b3f37f1f74e4), [`a275692`](https://github.com/Tencent/cherry-markdown/commit/a275692e01fb3f02055d1ec63fb363a3c8855222), [`54d8692`](https://github.com/Tencent/cherry-markdown/commit/54d8692bc09ee990e49fb76466065a8fc71c7201), [`ba77f20`](https://github.com/Tencent/cherry-markdown/commit/ba77f20660523832317a36efd2aa666b3688eaf2), [`6cf9b7d`](https://github.com/Tencent/cherry-markdown/commit/6cf9b7d359f2a460c19e024ec24048882f06ad0f), [`d098abd`](https://github.com/Tencent/cherry-markdown/commit/d098abd1b71c827a37a1d4e3fb2d18c7b3d66c9b), [`dbddcc0`](https://github.com/Tencent/cherry-markdown/commit/dbddcc08c096caf4c51b1dcb5f939551a0a7a6ce), [`8216cfb`](https://github.com/Tencent/cherry-markdown/commit/8216cfbe28e3501a6d55d2dd8a8ff1e34aee58ee)]:
  - cherry-markdown@0.11.0

## 0.2.1

### Patch Changes

- style: 优化代码块工具栏的定位逻辑，从px改成em [@sunsonliu](https://github.com/sunsonliu)([#1459](https://github.com/Tencent/cherry-markdown/pull/1459))([`3bf6f5d`](https://github.com/Tencent/cherry-markdown/commit/3bf6f5da80336a023b470817e17559d609353e0f))
- feat: #1443 在目录里特殊标记被引用的标题 [@sunsonliu](https://github.com/sunsonliu)([#1472](https://github.com/Tencent/cherry-markdown/pull/1472))([`b32783e`](https://github.com/Tencent/cherry-markdown/commit/b32783e6e142168ee776d760629096368b2ce192))
- feat: #1202 增加代码块外层容器自定义能力 [@sunsonliu](https://github.com/sunsonliu)([#1473](https://github.com/Tencent/cherry-markdown/pull/1473))([`92d029d`](https://github.com/Tencent/cherry-markdown/commit/92d029d33ba3e7039c0c3b0a8b074343946c7f52))
- fix: #1461 #1453 精简流式渲染场景的dom结构，并优化流式渲染场景mermaid的渲染失败时的处理逻辑

#### 在流式输出模式下(`global.flowSessionContext=true`)

1. 当只有一个 mermaid 渲染的时候，如果在编辑过程中出现 mermaid 渲染错误，他会保持渲染上次渲染成功 mermaid svg。
2. 当有多个 mermaid 渲染的时候，当在第一次渲染的时候，如果后面的 mermaid 渲染错误，他会往上寻找直到寻找渲染成功的 mermaid svg 进行替换当前渲染错误的 mermaid。

#### 在流式输出模式下(`global.flowSessionContext=true`) && 没有开启预览区编辑(`enablePreviewerBubble=false`)

1. 并且没有开启预览区编辑，则需要移除不再需要的dom ,这里针对流式输出的场景简单移除dom，是符合预期的，但这种精简 dom 的方案在需要 switchModel 时会有问题。 [@sunsonliu](https://github.com/sunsonliu)([#1463](https://github.com/Tencent/cherry-markdown/pull/1463))([`c1c306b`](https://github.com/Tencent/cherry-markdown/commit/c1c306b4eed2b5dce14ffc10eee2ae8e3c001bf8))

- Updated dependencies [[`513eeb0`](https://github.com/Tencent/cherry-markdown/commit/513eeb04ec4d8da39148dbed15a3b1421891b6c0), [`6c4bb89`](https://github.com/Tencent/cherry-markdown/commit/6c4bb89a71b1386c3b165def51782cc85b383507), [`5909dcd`](https://github.com/Tencent/cherry-markdown/commit/5909dcd7084857f8c3105651fafc65438f26b5d9), [`630adc7`](https://github.com/Tencent/cherry-markdown/commit/630adc70b6a49a00c43697f4364a975a78604671), [`69e9a9b`](https://github.com/Tencent/cherry-markdown/commit/69e9a9b144b0def931448aabd0f2a39485e30cb8), [`3bf6f5d`](https://github.com/Tencent/cherry-markdown/commit/3bf6f5da80336a023b470817e17559d609353e0f), [`057fd27`](https://github.com/Tencent/cherry-markdown/commit/057fd27b0e495a85a57ccbc367b8c2b1364e96b1), [`c86824f`](https://github.com/Tencent/cherry-markdown/commit/c86824f5332be49c0d5b1d285ef82c21c65154fe), [`64a3278`](https://github.com/Tencent/cherry-markdown/commit/64a3278ee324bb30576bfaab53832640a4d5694b), [`c1c290f`](https://github.com/Tencent/cherry-markdown/commit/c1c290fbe159e4b2d2c0cd703b4f13e67ab6bb6c), [`d4dc15b`](https://github.com/Tencent/cherry-markdown/commit/d4dc15b627d84cadf5394dc7c797b1812d3e8e2d), [`04f5e62`](https://github.com/Tencent/cherry-markdown/commit/04f5e62958f35d5c3a1787e804a8598d6742aece), [`ba30ff5`](https://github.com/Tencent/cherry-markdown/commit/ba30ff5bb6bd44d22f0cbcc0a7db63dee9c4d385), [`9bee29a`](https://github.com/Tencent/cherry-markdown/commit/9bee29a1b9b3c2b4d34e7e08ccacfe63be4e4bfa), [`24971b5`](https://github.com/Tencent/cherry-markdown/commit/24971b5e7ca07d17138b8496fda90cf816426395), [`4c32ac7`](https://github.com/Tencent/cherry-markdown/commit/4c32ac74e6e6de754f849f2e256be8354e56da33), [`172c702`](https://github.com/Tencent/cherry-markdown/commit/172c7020ce69a6e2a3da02b26f72ae8515a68e9e), [`a067f37`](https://github.com/Tencent/cherry-markdown/commit/a067f3792a08c4cfd871a8733f592f4b66d23640), [`ffe38b8`](https://github.com/Tencent/cherry-markdown/commit/ffe38b8f1fc5f73f424b850c189f1fbc35c9abee), [`af30d00`](https://github.com/Tencent/cherry-markdown/commit/af30d00776a75b59ffac62881a68fe63ff8c43b0), [`92ebbc6`](https://github.com/Tencent/cherry-markdown/commit/92ebbc6f1ad42d8a5c86dc7d5796f27b9d160710), [`136f455`](https://github.com/Tencent/cherry-markdown/commit/136f455da75df1b79c7ff44fa71a21fbcf6da19a), [`d3140e2`](https://github.com/Tencent/cherry-markdown/commit/d3140e2fa4837f7100d93e4d0e81fd860c5a0882), [`b32783e`](https://github.com/Tencent/cherry-markdown/commit/b32783e6e142168ee776d760629096368b2ce192), [`8d340ab`](https://github.com/Tencent/cherry-markdown/commit/8d340ab34802e8988dbccb46796ce2645e5e9a30), [`5d0c02a`](https://github.com/Tencent/cherry-markdown/commit/5d0c02a8ddb5d7d944dc24edce2b2b00ccd648ed), [`a93564b`](https://github.com/Tencent/cherry-markdown/commit/a93564b44de8466777bc759c300d60dabc464a91), [`a142b3b`](https://github.com/Tencent/cherry-markdown/commit/a142b3be2ff71e51da78fb9c1c806ca11873e37e), [`594577f`](https://github.com/Tencent/cherry-markdown/commit/594577f5d2a02486f18c39d87e06036cd247254a), [`f9ed1ae`](https://github.com/Tencent/cherry-markdown/commit/f9ed1ae601bf69564c1d0b87e5cbd93ed28bed68), [`0b9b429`](https://github.com/Tencent/cherry-markdown/commit/0b9b4298ee74bdbf6f21756b079d804f6e701712), [`92d029d`](https://github.com/Tencent/cherry-markdown/commit/92d029d33ba3e7039c0c3b0a8b074343946c7f52), [`19534f4`](https://github.com/Tencent/cherry-markdown/commit/19534f4624980ffcc5a9e5c70c48ca3081077b1f), [`3434053`](https://github.com/Tencent/cherry-markdown/commit/34340531bc643dd1affc7e602a4b80f5ee55d2bc), [`c1c306b`](https://github.com/Tencent/cherry-markdown/commit/c1c306b4eed2b5dce14ffc10eee2ae8e3c001bf8), [`dd3d953`](https://github.com/Tencent/cherry-markdown/commit/dd3d953140511db2fe0e7eae1d8fcd069497cd54)]:
  - cherry-markdown@0.10.1

## 0.2.0

### Minor Changes

- feat(theme): set light theme as new default [#1314](https://github.com/Tencent/cherry-markdown/issues/1314)

### 破坏性更改 BREAKING CHANGES

- **移除 `light` 主题**：原有的 `light` 主题已被移除
- **默认主题变更**： `light` 作为新的默认主题
- **主题列表更新**：可用主题列表中不再包含 `light` 选项

### 影响范围 IMPACTS

- 对于原本在配置项 `themeSettings.mainTheme` 中使用 `light` 主题的用户，由于该主题不存在，将会导致主题切换为 `default` 主题，也即是原先的 `light` 主题

### 迁移指南 MIGRATION GUIDE

- 如果您之前使用了 `light` 主题：
  1. 由于 `light` 以不存在，主题会自动切换为 `default` 主题
  2. （可选）你可以选择将配置中的 `mainTheme: 'light'` 更改为 `mainTheme: 'default'`
- 如果您之前自定义配置了 `light` 主题：
  1. 您可以直接把原先 `light.scss` 文件底部的配置项迁移到 `default.scss` 文件中
  2. （可选）你可以选择将配置中的 `mainTheme: 'light'` 更改为 `mainTheme: 'default'`
- 如果您之前自定义配置了 `default` 主题：
  1. 您可以将原先 `default.scss` 文件底部的配置项迁移到新的 `default.scss` 文件中 [@Seeridia](https://github.com/Seeridia)([#1322](https://github.com/Tencent/cherry-markdown/pull/1322))([`8444130`](https://github.com/Tencent/cherry-markdown/commit/84441304159cdb3458c7a89cf872297e316c7cb0))

### Patch Changes

- fix: #1299 增加自定义代码块语言配置 `all` [@sunsonliu](https://github.com/sunsonliu)([#1301](https://github.com/Tencent/cherry-markdown/pull/1301))([`4848b82`](https://github.com/Tencent/cherry-markdown/commit/4848b82f0af5da07ff58fab7b4eb80fa82d2a9d0))
- chore: upgrade `eslint@8.x` and `prettier@3.x` [@RSS1102](https://github.com/RSS1102)([#1274](https://github.com/Tencent/cherry-markdown/pull/1274))([`489180c`](https://github.com/Tencent/cherry-markdown/commit/489180cbafa15cca368efc0a60450fd33b352bdd))
- fix: #1281 表格添加列时，列的对齐方式取左边列（如有）的对齐方式，否则取右侧列的对齐方式 [@sunsonliu](https://github.com/sunsonliu)([#1294](https://github.com/Tencent/cherry-markdown/pull/1294))([`2584eda`](https://github.com/Tencent/cherry-markdown/commit/2584eda7e4749654815774d7da113a594c7495e0))
- fix: #1280 修复选中标题选区被扩大的问题 [@sunsonliu](https://github.com/sunsonliu)([#1296](https://github.com/Tencent/cherry-markdown/pull/1296))([`f4cb828`](https://github.com/Tencent/cherry-markdown/commit/f4cb828dbf60506c36877e40bd9306b107aed7b3))
- Updated dependencies [[`4848b82`](https://github.com/Tencent/cherry-markdown/commit/4848b82f0af5da07ff58fab7b4eb80fa82d2a9d0), [`489180c`](https://github.com/Tencent/cherry-markdown/commit/489180cbafa15cca368efc0a60450fd33b352bdd), [`1fc0b64`](https://github.com/Tencent/cherry-markdown/commit/1fc0b649339795323a72617dc72c198a4d90f92d), [`f928c5e`](https://github.com/Tencent/cherry-markdown/commit/f928c5e2d848d4690f3e6f2912e74a4da35e89cf), [`2584eda`](https://github.com/Tencent/cherry-markdown/commit/2584eda7e4749654815774d7da113a594c7495e0), [`50924e5`](https://github.com/Tencent/cherry-markdown/commit/50924e5c2705608565ad3f2b974a6a51ea855b97), [`9e9dfb5`](https://github.com/Tencent/cherry-markdown/commit/9e9dfb53df4040124f5814c6913af329a9830d69), [`0416a3a`](https://github.com/Tencent/cherry-markdown/commit/0416a3a87798c83cb612c768148f0b6f46668a27), [`3fb95d4`](https://github.com/Tencent/cherry-markdown/commit/3fb95d49790a3adb4eea35f1f9c9d14afd45ee8f), [`240c2a8`](https://github.com/Tencent/cherry-markdown/commit/240c2a83815165be37ddba509199a7af9c5276b1), [`27eb2f7`](https://github.com/Tencent/cherry-markdown/commit/27eb2f7db18e51c5545c08cc4364fe2ad61bea14), [`f418126`](https://github.com/Tencent/cherry-markdown/commit/f4181265e2596cf253d5fb8268f962f350080d01), [`fcd17a5`](https://github.com/Tencent/cherry-markdown/commit/fcd17a58286e1f9da21da4b252c4764856015615), [`556da12`](https://github.com/Tencent/cherry-markdown/commit/556da127e91492ca077b1169da7f5261fe50d36e), [`4df364a`](https://github.com/Tencent/cherry-markdown/commit/4df364a5ad0cff30841f8a52b25d7c886de80e43), [`030960d`](https://github.com/Tencent/cherry-markdown/commit/030960dca8b07658f5bef01b217e8b20195f5c3a), [`50fd3be`](https://github.com/Tencent/cherry-markdown/commit/50fd3be213405414308f87fdd76821d36db59e0a), [`2f8dada`](https://github.com/Tencent/cherry-markdown/commit/2f8dada195789110f7560af0a70c0a1dcd27d64c), [`0474c1a`](https://github.com/Tencent/cherry-markdown/commit/0474c1a8d2d170fd6c69bd55119ade907a73392a), [`c22731c`](https://github.com/Tencent/cherry-markdown/commit/c22731cf21a4805e356bbccd217f4b5ff5b28409), [`ba2c6df`](https://github.com/Tencent/cherry-markdown/commit/ba2c6df0715498b9e2a60a5ea067e0b988f77080), [`f4cb828`](https://github.com/Tencent/cherry-markdown/commit/f4cb828dbf60506c36877e40bd9306b107aed7b3), [`ccd7524`](https://github.com/Tencent/cherry-markdown/commit/ccd7524f1f549c62de86fc54a4d3142dd6e20ccb), [`8444130`](https://github.com/Tencent/cherry-markdown/commit/84441304159cdb3458c7a89cf872297e316c7cb0), [`19fc19b`](https://github.com/Tencent/cherry-markdown/commit/19fc19b9c8cf7095bb6542b901c2465a8ef6405e), [`1273e5e`](https://github.com/Tencent/cherry-markdown/commit/1273e5ea8e8c3d819950f4e84c6929acb0e4b764), [`5039a3e`](https://github.com/Tencent/cherry-markdown/commit/5039a3edc16d143d8dbb53fd63ae88d7b2bacec2), [`015295c`](https://github.com/Tencent/cherry-markdown/commit/015295cfa53ab81f40f0665a6fc65b42fdc5fc4b), [`bc7a046`](https://github.com/Tencent/cherry-markdown/commit/bc7a0469e1cd38257084f356d2434ac3e3b394fb), [`bcb596b`](https://github.com/Tencent/cherry-markdown/commit/bcb596b056cfb8dddb9d5e826d2cd6a1b181973b), [`85c9789`](https://github.com/Tencent/cherry-markdown/commit/85c9789b0ad4af0d0748c5e91199fc00384f7f36), [`3cec9c5`](https://github.com/Tencent/cherry-markdown/commit/3cec9c51cd8ddc09a88b476687866bbed2138be0), [`e688271`](https://github.com/Tencent/cherry-markdown/commit/e688271ddcd9678dcf561407579ed3e1b4629421), [`7f629e8`](https://github.com/Tencent/cherry-markdown/commit/7f629e816d1086ef2be47b1f5aa4734e02a60897), [`dc095ba`](https://github.com/Tencent/cherry-markdown/commit/dc095ba8930cffaf5993794fea61fcf43ad6d956), [`348c4f4`](https://github.com/Tencent/cherry-markdown/commit/348c4f4138ff3d9fe784be693534f38ea99f3ea3), [`0f8fa2e`](https://github.com/Tencent/cherry-markdown/commit/0f8fa2e590b1f4f5a5a6402e2dfd398a0384d379), [`df6b5f0`](https://github.com/Tencent/cherry-markdown/commit/df6b5f097817bff4a0526e32e76a4c368b4899cd), [`7439d42`](https://github.com/Tencent/cherry-markdown/commit/7439d42827c324a51c03ff84f15c4b13e30436f8)]:
  - cherry-markdown@0.10.0

## 0.1.1

### Patch Changes

- chore: add `export` function,export `pdf`、`html`、`md`、`png` [@RSS1102](https://github.com/RSS1102)([#1042](https://github.com/Tencent/cherry-markdown/pull/1042))([`c9b5a1b`](https://github.com/Tencent/cherry-markdown/commit/c9b5a1bea99dfe02a801259db4ec07cfdf07e1f1))
- feat: add changesets [@RSS1102](https://github.com/RSS1102)([#1036](https://github.com/Tencent/cherry-markdown/pull/1036))([`640a177`](https://github.com/Tencent/cherry-markdown/commit/640a17716fa69fa2ffdb8fe5f684c2db831072b0))
- ci: beautify release message [@RSS1102](https://github.com/RSS1102)([#1057](https://github.com/Tencent/cherry-markdown/pull/1057))([`f6bbd88`](https://github.com/Tencent/cherry-markdown/commit/f6bbd88a630be70f1a22a3d2e909ad591df290fc))
- ci: 使用 `changeset` 进行发布流程自动化 [@RSS1102](https://github.com/RSS1102)([#1040](https://github.com/Tencent/cherry-markdown/pull/1040))([`a61dde9`](https://github.com/Tencent/cherry-markdown/commit/a61dde968649ea42622f9016e59a75fbccb5d816))
- Updated dependencies [[`63dfbd3`](https://github.com/Tencent/cherry-markdown/commit/63dfbd3c48d9f86b34a7fa52d934433df137dfe2), [`67eb094`](https://github.com/Tencent/cherry-markdown/commit/67eb094a389d8620246db5c116bafc90299d4c9f), [`321c388`](https://github.com/Tencent/cherry-markdown/commit/321c388f0f52f096a2eb8b19238a214925744176), [`eb3e4b4`](https://github.com/Tencent/cherry-markdown/commit/eb3e4b47811cc342d310bd62ee7f9089709b9b61), [`b72fb02`](https://github.com/Tencent/cherry-markdown/commit/b72fb02a4c8fca988d142eedc11798353ce93e46), [`b0fba64`](https://github.com/Tencent/cherry-markdown/commit/b0fba640a1453b7543149ea83bb7adeea6648e5a), [`640a177`](https://github.com/Tencent/cherry-markdown/commit/640a17716fa69fa2ffdb8fe5f684c2db831072b0), [`67778d1`](https://github.com/Tencent/cherry-markdown/commit/67778d1e8b9f5f65c0d99b46fe4f90208204a2ab), [`4c460f1`](https://github.com/Tencent/cherry-markdown/commit/4c460f1e12e410ae322ee0f5cedbbee30f0660a6), [`b2b2f55`](https://github.com/Tencent/cherry-markdown/commit/b2b2f555831328b368af37d9358ca0a7e0d37dd1), [`839da2d`](https://github.com/Tencent/cherry-markdown/commit/839da2dd32deb8b77e32bc69eb9bca1ba8620a9d), [`f6bbd88`](https://github.com/Tencent/cherry-markdown/commit/f6bbd88a630be70f1a22a3d2e909ad591df290fc), [`2a73e28`](https://github.com/Tencent/cherry-markdown/commit/2a73e281f2a76feac999a01411852ee97ca5934a), [`d26c814`](https://github.com/Tencent/cherry-markdown/commit/d26c814cfe9c4644140c5934f8f17eb79250cb81), [`f069564`](https://github.com/Tencent/cherry-markdown/commit/f0695648508352226f4e7a40d39e0766989dfc10), [`e0f7ffe`](https://github.com/Tencent/cherry-markdown/commit/e0f7ffe4a720af580d9808280d27e533cf864a57), [`a61dde9`](https://github.com/Tencent/cherry-markdown/commit/a61dde968649ea42622f9016e59a75fbccb5d816)]:
  - cherry-markdown@0.9.0
