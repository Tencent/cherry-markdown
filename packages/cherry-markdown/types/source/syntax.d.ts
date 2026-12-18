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
import type SyntaxBase from '../../src/core/SyntaxBase.js';
import { CherryEngineOptions, CherryOptions } from './cherry';

export type HookType = 'sentence' | 'paragraph';

interface HookTypesListMap extends Record<string, HookType> {
  SEN: 'sentence';
  PAR: 'paragraph';
  DEFAULT: 'sentence';
}

export type HookTypesList<K extends keyof HookTypesListMap = keyof HookTypesListMap> = Record<K, HookTypesListMap[K]>;

export interface EditorConfig {
  pageHooks: Record<string, any>;
  /** hook 专用的配置 */
  config: Record<string, any> | false;
  /** 引擎的全局配置 */
  globalConfig: CherryEngineOptions['global'];
  /** 外部依赖 */
  externals: CherryOptions['externals'];
  [key: string]: any;
}

export interface BasicHookRegexpRule {
  reg: RegExp;
  begin: string;
  content: string;
  end: string;
}

// TODO:
export type HookRegexpRule = {
  begin: string;
  end: string;
  content: string;
  reg?: RegExp;
};

// 显式覆盖基类方法，保留工厂原有的可变参数签名，避免交叉类型产生额外重载。
interface CustomSyntaxInstance extends SyntaxBase {
  config: any;
  beforeMakeHtml(...args: any[]): any;
  makeHtml(...args: any[]): any;
  afterMakeHtml(...args: any[]): any;
  test(...args: any[]): any;
  rule(...args: any[]): any;
}

export type CustomSyntaxConstructor = Omit<typeof SyntaxBase, 'prototype' | 'HOOK_NAME'> & {
  HOOK_NAME: any;
  readonly prototype: CustomSyntaxInstance;
  new (editorConfig?: {}): CustomSyntaxInstance;
};
