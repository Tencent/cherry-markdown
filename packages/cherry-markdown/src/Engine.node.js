/**
 * Copyright (C) 2021 Tencent.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import Engine from './Engine';

export default class NodeEngine extends Engine {
  reMakeHtml() {
    // 回调可能在解析中同步执行。等待调用方下次渲染，避免清掉正在使用的段落占位符。
    this.pendingUrlRefresh = true;
  }

  $prepareMakeHtml(md) {
    if (this.pendingUrlRefresh) {
      this.pendingUrlRefresh = false;
      this.$clearRenderCache('url');
    }
    super.$prepareMakeHtml(md);
  }
}
