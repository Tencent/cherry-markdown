import type { Page } from '@playwright/test';
import { expect, markdown, setMarkdown, test } from './fixtures';

async function selectParagraph(page: Page) {
  const paragraph = page.locator('.ProseMirror > p').first();
  await paragraph.click({ position: { x: 16, y: 8 } });
  const text = (await paragraph.textContent()) ?? '';
  const caretAtStart = () =>
    paragraph.evaluate((element) => {
      const selection = document.getSelection();
      if (!selection) return false;
      const root = element.getRootNode();
      const range = root instanceof ShadowRoot ? selection.getComposedRanges?.({ shadowRoots: [root] })[0] : undefined;
      if (!(range?.collapsed ?? selection.isCollapsed)) return false;
      const node = range?.startContainer ?? selection.anchorNode;
      const offset = range?.startOffset ?? selection.anchorOffset;
      if (!node || !element.contains(node)) return false;
      const before = document.createRange();
      before.selectNodeContents(element);
      before.setEnd(node, offset);
      return before.toString() === '';
    });
  // Observe native movement: sending extra arrows at the boundary can race
  // Chrome's pending selectionchange and does not prove where Shift starts.
  for (let index = 0; index < text.length + 2; index += 1) {
    if (await caretAtStart()) break;
    await page.keyboard.press('ArrowLeft');
  }
  await expect.poll(caretAtStart).toBe(true);
  for (let index = 0; index < text.length + 2; index += 1) {
    await page.keyboard.press('Shift+ArrowRight');
    if ((await page.evaluate(() => document.getSelection()?.toString())) === text) break;
  }
  await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe(text);
  await expect(page.getByRole('toolbar', { name: '文本格式' })).toBeVisible();
  return paragraph;
}

test.use({ actionTimeout: 8_000 });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
});

test('inline code formats only the selected paragraph and supports undo and redo', { tag: '@smoke' }, async ({ page }) => {
  const value = 'Selected text\n\nOutside';
  await setMarkdown(page, value);
  const paragraph = await selectParagraph(page);
  const box = await paragraph.boundingBox();
  await page.getByRole('button', { name: '行内代码', exact: true }).click();
  await expect(paragraph.locator('code')).toHaveText('Selected text');
  expect(await markdown(page)).toContain('`Selected text`');
  await expect(page.locator('.ProseMirror > p').nth(1)).toHaveText('Outside');
  expect((await paragraph.boundingBox())!.y).toBe(box!.y);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(paragraph.locator('code')).toHaveText('Selected text');
});

test('the link action preserves selected text and existing formatting and is undoable', { tag: '@smoke' }, async ({ page }) => {
  const value = '**Selected** text\n\nOutside';
  await setMarkdown(page, value);
  const paragraph = await selectParagraph(page);
  await page.getByRole('toolbar', { name: '文本格式' }).getByRole('button', { name: '链接', exact: true }).click();
  const form = page.getByRole('dialog', { name: '编辑链接' });
  await expect(form).toBeVisible();
  await expect(form.getByLabel('链接显示文本')).toHaveValue('Selected text');
  await form.getByLabel('链接地址').fill('https://example.com');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await expect(paragraph.locator('a')).toHaveText(['Selected', ' text']);
  await expect(paragraph.locator('strong')).toHaveText('Selected');
  for (const anchor of await paragraph.locator('a').all()) {
    await expect(anchor).toHaveAttribute('href', 'https://example.com');
  }
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
});

test('the direct highlight action supports theme color overrides and single-step undo', { tag: '@smoke' }, async ({ page }) => {
  const value = 'Selected text\n\nOutside';
  await setMarkdown(page, value);
  const paragraph = await selectParagraph(page);
  const toolbar = page.getByRole('toolbar', { name: '文本格式' });
  await expect(toolbar.getByRole('button', { name: '更多', exact: true })).toHaveCount(0);
  await toolbar.getByRole('button', { name: '高亮', exact: true }).click();
  const mark = paragraph.locator('mark');
  await expect(mark).toHaveText('Selected text');
  const defaultColor = await mark.evaluate((element) => getComputedStyle(element).backgroundColor);
  const style = await page.addStyleTag({
    content: '[data-cherry-milkdown] { --milkdown-highlight-background: #a3e635; }',
  });
  await expect(mark).toHaveCSS('background-color', 'rgb(163, 230, 53)');
  await style.evaluate((element) => element.parentNode!.removeChild(element));
  await expect(mark).toHaveCSS('background-color', defaultColor);
  expect(await markdown(page)).toContain('==Selected text==');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
});

test('the narrow toolbar stays in the viewport and closes with Escape or an outside click', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await setMarkdown(page, 'Selected text\n\nOutside');
  await selectParagraph(page);
  const toolbar = page.getByRole('toolbar', { name: '文本格式' });
  const highlight = toolbar.getByRole('button', { name: '高亮', exact: true });
  await expect(toolbar.getByRole('button', { name: '清除格式', exact: true })).toHaveCount(0);
  await highlight.focus();
  await expect
    .poll(async () => {
      const rect = await toolbar.boundingBox();
      return Boolean(rect && rect.x >= 8 && rect.x + rect.width <= 352 && rect.y >= 0 && rect.y + rect.height <= 640);
    })
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(toolbar).toBeHidden();
  await expect(page.locator('.ProseMirror')).toBeFocused();
  await selectParagraph(page);
  await page.mouse.click(350, 560);
  await expect(toolbar).toBeHidden();
  expect(await markdown(page)).toBe('Selected text\n\nOutside');
});

test('cancelling a link form restores the original text selection and focus', async ({ page }) => {
  const value = 'Selected text\n\nOutside';
  await setMarkdown(page, value);
  for (const action of ['escape', 'cancel']) {
    await selectParagraph(page);
    await page.getByRole('toolbar', { name: '文本格式' }).getByRole('button', { name: '链接', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '编辑链接' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('链接地址').fill('https://unsaved.example');
    if (action === 'escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: '取消', exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.ProseMirror')).toBeFocused();
    await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe('Selected text');
    expect(await markdown(page)).toBe(value);
  }
});
