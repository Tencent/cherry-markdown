import { render as renderVue, watch } from 'vue';
import { commandsCtx } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';
import type { EditorState } from '@milkdown/kit/prose/state';
import type { EditorView } from '@milkdown/kit/prose/view';
import {
  createCodeBlockCommand,
  insertHrCommand,
  wrapInBlockquoteCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from '@milkdown/kit/preset/commonmark';
import { insertTableCommand } from '@milkdown/kit/preset/gfm';
import { slashFactory, SlashProvider } from '@milkdown/kit/plugin/slash';
import { currentLocale, t, type MessageKey } from '../../../i18n';

/**
 * 斜杠菜单（Slash Menu）
 *
 * 触发：在段落起始输入 `/` 且后续字符匹配某个命令关键字。
 *
 * 实现要点：
 *  - `slashFactory` 生成 [spec, plugin]，同 tooltipFactory
 *  - 通过 provider.getContent(view) 拿到从触发字符 `/` 到光标的文本，用于过滤命令
 *  - Enter / ↑↓ / Esc 走 keydown 拦截，避免误提交
 *  - 选中命令后：先删掉 `/xxx` 触发文本，再执行对应命令
 */
export const slashMenu = slashFactory('milkdown-slash');

interface SlashItem {
  id: string;
  title: string;
  desc: Extract<MessageKey, `slash.${string}`>;
  icon: string;
  keywords: string[];
  run: (ctx: Ctx) => void;
}

function callCommand(ctx: Ctx, key: unknown, payload?: unknown): void {
  try {
    const commands = ctx.get(commandsCtx) as unknown as {
      call: (k: unknown, p?: unknown) => unknown;
    };
    commands.call(key, payload);
  } catch (e) {
    console.warn('[MilkdownSlash] 命令执行失败:', e);
  }
}

const SLASH_ITEMS: SlashItem[] = [
  {
    id: 'h1',
    get title() {
      return t('editor.heading1');
    },
    desc: 'slash.heading1',
    icon: 'H1',
    keywords: ['h1', 'heading1', 'title', '标题', 'yijibiaoti'],
    run: (ctx) => callCommand(ctx, wrapInHeadingCommand.key, 1),
  },
  {
    id: 'h2',
    get title() {
      return t('editor.heading2');
    },
    desc: 'slash.heading2',
    icon: 'H2',
    keywords: ['h2', 'heading2', 'ejibiaoti'],
    run: (ctx) => callCommand(ctx, wrapInHeadingCommand.key, 2),
  },
  {
    id: 'h3',
    get title() {
      return t('editor.heading3');
    },
    desc: 'slash.heading3',
    icon: 'H3',
    keywords: ['h3', 'heading3', 'sanjibiaoti'],
    run: (ctx) => callCommand(ctx, wrapInHeadingCommand.key, 3),
  },
  {
    id: 'ul',
    get title() {
      return t('editor.bullets');
    },
    desc: 'slash.bullets',
    icon: '•',
    keywords: ['ul', 'list', 'bullet', 'liebiao', 'wuxuliebiao'],
    run: (ctx) => callCommand(ctx, wrapInBulletListCommand.key),
  },
  {
    id: 'ol',
    get title() {
      return t('editor.ordered');
    },
    desc: 'slash.ordered',
    icon: '1.',
    keywords: ['ol', 'ordered', 'number', 'youxuliebiao'],
    run: (ctx) => callCommand(ctx, wrapInOrderedListCommand.key),
  },
  {
    id: 'quote',
    get title() {
      return t('editor.quote');
    },
    desc: 'slash.quote',
    icon: '❞',
    keywords: ['quote', 'blockquote', 'yinyong'],
    run: (ctx) => callCommand(ctx, wrapInBlockquoteCommand.key),
  },
  {
    id: 'code',
    get title() {
      return t('editor.codeBlock');
    },
    desc: 'slash.codeBlock',
    icon: '</>',
    keywords: ['code', 'codeblock', 'daimakuai'],
    run: (ctx) => callCommand(ctx, createCodeBlockCommand.key),
  },
  {
    id: 'hr',
    get title() {
      return t('editor.divider');
    },
    desc: 'slash.divider',
    icon: '—',
    keywords: ['hr', 'divider', 'fengexian'],
    run: (ctx) => callCommand(ctx, insertHrCommand.key),
  },
  {
    id: 'table',
    get title() {
      return t('editor.table');
    },
    desc: 'slash.table',
    icon: '⊞',
    keywords: ['table', 'biaoge'],
    run: (ctx) => callCommand(ctx, insertTableCommand.key),
  },
];

function filterItems(query: string): SlashItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SLASH_ITEMS;
  return SLASH_ITEMS.filter((it) => {
    if (it.title.toLowerCase().includes(q)) return true;
    return it.keywords.some((k) => k.includes(q));
  });
}

/**
 * 在插入命令前，删除掉从 `/` 开始到光标的这段 trigger 文本
 * （提取自 view.state.selection.$from 到 paragraph 起点扫描 `/`）
 */
function removeSlashTrigger(view: EditorView): void {
  const { state } = view;
  const { $from } = state.selection;
  const { parentOffset } = $from;
  const { parent } = $from;
  const text = parent.textBetween(0, parentOffset, undefined, '\uFFFC');
  const slashIndex = text.lastIndexOf('/');
  if (slashIndex < 0) return;
  const from = $from.pos - (parentOffset - slashIndex);
  const to = $from.pos;
  view.dispatch(state.tr.delete(from, to));
}

/**
 * 配置 slash 菜单。挂 keydown 到 editor view，接管 Enter/↑↓/Esc
 */
export function configureSlashMenu(ctx: Ctx): {
  view: (view: EditorView) => {
    update: (view: EditorView, prevState?: EditorState) => void;
    destroy: () => void;
  };
} {
  const dom = document.createElement('div');
  dom.className = 'milkdown-slash-menu';
  dom.dataset.show = 'false';
  // 根容器兜底：任何落在菜单空白/滚动条区域的 mousedown 也阻止默认，
  // 保证 editor 不会因为鼠标点在菜单外框而失焦，从而触发 SlashProvider
  // 的 shouldShow → hide 链路。
  dom.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });

  let filtered: SlashItem[] = SLASH_ITEMS;
  let activeIndex = 0;
  let currentView: EditorView | null = null;

  const render = (): void => {
    // mousedown 先于编辑器失焦触发，避免浮层隐藏后收不到 click。
    renderVue(
      filtered.length ? (
        <>
          {filtered.map((item, index) => (
            <div
              key={item.id}
              class="milkdown-slash-item"
              data-active={String(index === activeIndex)}
              data-id={item.id}
              onMousedown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                activeIndex = index;
                pickCurrent();
              }}
              onMouseenter={() => {
                activeIndex = index;
                render();
              }}
            >
              <span class="milkdown-slash-item-icon">{item.icon}</span>
              <span class="milkdown-slash-item-body">
                <span class="milkdown-slash-item-title">{item.title}</span>
                <span class="milkdown-slash-item-desc">{t(item.desc)}</span>
              </span>
            </div>
          ))}
        </>
      ) : (
        <div class="milkdown-slash-menu-empty">{t('editor.noMatch')}</div>
      ),
      dom,
    );
  };

  const pickCurrent = (): void => {
    const item = filtered[activeIndex];
    if (!item || !currentView) return;
    // 先移除 `/xxx` 触发文本再执行命令，保证命令作用在干净段落上
    removeSlashTrigger(currentView);
    item.run(ctx);
    currentView.focus();
    provider.hide();
  };

  // 键盘事件必须挂在 editor view 上，因为浮层没有 focus
  const onKeyDown = (e: KeyboardEvent): void => {
    if (dom.dataset.show !== 'true') return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % Math.max(filtered.length, 1);
      render();
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + filtered.length) % Math.max(filtered.length, 1);
      render();
      return;
    }
    if (e.key === 'Enter') {
      if (filtered.length === 0) {
        provider.hide();
        return;
      }
      e.preventDefault();
      pickCurrent();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      provider.hide();
    }
  };

  const provider = new SlashProvider({
    content: dom,
    debounce: 30,
    offset: 8,
    trigger: '/',
    shouldShow(this: SlashProvider, view) {
      const content = this.getContent(view);
      if (!content) return false;
      const slashIndex = content.lastIndexOf('/');
      if (slashIndex < 0) return false;
      // 只有当 `/` 及其之后的字符不含空格时才继续展示（模拟 Notion）
      const query = content.slice(slashIndex + 1);
      if (/\s/.test(query)) return false;
      filtered = filterItems(query);
      activeIndex = 0;
      render();
      return true;
    },
  });

  render();

  return {
    view: (view) => {
      const stopLocale = watch(currentLocale, render);
      currentView = view;
      view.dom.addEventListener('keydown', onKeyDown, true);
      return {
        update: (v, prev) => {
          currentView = v;
          provider.update(v, prev);
        },
        destroy: () => {
          view.dom.removeEventListener('keydown', onKeyDown, true);
          stopLocale();
          renderVue(null, dom);
          provider.destroy();
          dom.remove();
          currentView = null;
        },
      };
    },
  };
}
