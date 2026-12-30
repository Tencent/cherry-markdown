// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import HistoryPanes from '@/components/history/HistoryPanes';
import { historyRows, totals } from '@/components/history/historyRows';
import { compareDocument } from '@/services/review';

it('keeps an unchanged single-line heading visible in both source panes', async () => {
  const parts = compareDocument('# 深圳\n早晨', '# 深圳\n傍晚');
  const root = document.createElement('div');
  root.innerHTML = await renderToString(h(HistoryPanes, { parts, current: 0, dual: true, source: true }));
  expect(Array.from(root.querySelectorAll('.vh-line code'), (el) => el.textContent)).toEqual([
    '# 深圳',
    '早晨',
    '# 深圳',
    '傍晚',
  ]);
});

it('renders both complete documents and highlights only changed text', () => {
  const parts = compareDocument('# 深圳\n\n天气寒冷。\n\n- 豆浆\n- 肠粉', '# 深圳\n\n天气温暖。\n\n- 豆浆\n- 早茶');
  const rows = historyRows(parts, false);
  expect(totals(parts)).toEqual({ plus: 2, minus: 2 });
  for (const side of ['before', 'after'] as const) {
    const el = document.createElement('div');
    el.innerHTML = rows.map((row) => row[side].html).join('');
    expect(el.querySelector('h1')?.textContent).toBe('深圳');
    expect(el.querySelectorAll('ul li')).toHaveLength(2);
    expect(el.querySelector('p mark')?.textContent).toBe(side === 'before' ? '寒冷' : '温暖');
  }
});
it('keeps fences intact and treats user markup as data', () => {
  const rows = historyRows(
    compareDocument('```js\nconst x = 1;\n```', '```js\nconst x = 2;\n```\n\n<img src=x onerror=bad()>'),
    false,
  );
  const el = document.createElement('div');
  el.innerHTML = rows.map((row) => row.after.html).join('');
  expect(el.querySelector('code')?.textContent).toContain('const x = 2;');
  expect(el.querySelector('img,script,[onerror]')).toBeNull();
});
it('aligns source additions and preserves trailing blanks and independent numbers', () => {
  const rows = historyRows(compareDocument('a\nb\n', 'a\n+\nb'), true);
  expect(rows.map((r) => [r.before.lines[0]?.number, r.after.lines[0]?.number])).toEqual([
    [1, 1],
    [undefined, 2],
    [2, 3],
    [3, undefined],
  ]);
  expect(rows[3].before.lines[0].text).toBe('');
});

it('marks changes on multiple lines of the same rendered paragraph', () => {
  const rows = historyRows(compareDocument('第一行\n第二行\n末尾', '第壹行\n第贰行\n末尾'), false);
  const el = document.createElement('div');
  el.innerHTML = rows.map((r) => r.after.html).join('');
  expect(Array.from(el.querySelectorAll('mark'), (n) => n.textContent)).toEqual(['壹', '贰']);
  expect(el.querySelectorAll('br')).toHaveLength(2);
});
