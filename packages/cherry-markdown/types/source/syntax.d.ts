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
import type ParagraphBase from '../../src/core/ParagraphBase.js';
import type { CherryEngineOptions, CherryOptions } from './cherry';

export type HookType = 'sentence' | 'paragraph';

interface HookTypesListMap {
  SEN: 'sentence';
  PAR: 'paragraph';
  DEFAULT: 'sentence';
}

export type HookTypesList<K extends keyof HookTypesListMap = keyof HookTypesListMap> = Pick<HookTypesListMap, K>;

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

type HookBase<T extends HookType> = T extends 'paragraph' ? typeof ParagraphBase : typeof SyntaxBase;

type HookConfig = EditorConfig['config'] | undefined;

type RenderSentence = (markdown: string) => { sign: string; html: string };
type RenderArgs<R = RenderSentence> = [render?: R, options?: CherryOptions, ...extra: unknown[]];

export type CustomSyntaxInstance<T extends HookType, C extends HookConfig = HookConfig> = InstanceType<HookBase<T>> & {
  config: C;
  beforeMakeHtml(markdown: string, ...args: RenderArgs): string;
  makeHtml(markdown: string, ...args: RenderArgs): string;
  afterMakeHtml(html: string, ...args: RenderArgs<RenderSentence | { before: string }>): string;
  rule(editorConfig?: Partial<EditorConfig>, ...extra: unknown[]): HookRegexpRule;
  test(markdown: string, ...extra: unknown[]): boolean;
};

export type CustomSyntaxConstructor<T extends HookType> = Omit<HookBase<T>, 'prototype' | 'HOOK_TYPE'> & {
  readonly prototype: CustomSyntaxInstance<T>;
  readonly HOOK_TYPE: T;
  new <C extends HookConfig>(editorConfig: Partial<EditorConfig> & { config: C }): CustomSyntaxInstance<T, C>;
  new (editorConfig?: Partial<EditorConfig>): CustomSyntaxInstance<T>;
};

export type CustomSyntaxOptions<T extends HookType> = {
  beforeMakeHtml?(
    markdown: string,
    render: T extends 'paragraph' ? RenderSentence : undefined,
    options: CherryOptions,
  ): string;
  makeHtml?(markdown: string, render: RenderSentence, options: CherryOptions): string;
  afterMakeHtml?(html: string, render: RenderSentence | { before: string }, options: CherryOptions): string;
  // 基类构造时会调用 rule，此时实例配置和段落缓存尚未初始化。
  rule?(this: Pick<SyntaxBase, 'getName' | 'getType'>, editorConfig?: Partial<EditorConfig>): Partial<HookRegexpRule>;
  test?(markdown: string): boolean;
} & ThisType<CustomSyntaxInstance<T>> &
  (T extends 'paragraph' ? { needCache?: boolean; defaultCache?: object } : {});
