import type { Page } from '@playwright/test';
import { expect, markdown, setMarkdown, test } from './fixtures';

async function prepare(page: Page, value: string) {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(page, value);
  await page.locator('#markdown').evaluate((element) => {
    element.style.width = '800px';
    element.style.maxWidth = 'none';
    element.style.transformOrigin = 'top left';
  });
}

async function animateContainer(page: Page, narrow: boolean) {
  await page.locator('#markdown').evaluate(async (element, narrow) => {
    const from = { width: element.style.width, transform: element.style.transform || 'none' };
    const to = {
      width: narrow ? '560px' : '800px',
      transform: narrow ? 'translate(36px, 18px) scale(.92)' : 'none',
    };
    Object.assign(element.style, to);
    await element.animate([from, to], { duration: 400, easing: 'ease' }).finished;
  }, narrow);
}

test('text Bubble follows animated width and transformed ancestors without changing styles or Markdown', async ({
  page,
}) => {
  const value = 'Editable anchor text.';
  await prepare(page, value);
  await page.addStyleTag({
    content:
      '#markdown { --milkdown-font-size: 19px; } #markdown > [data-cherry-milkdown]::part(toolbar) { border-radius: 18px; }',
  });
  const editor = page.locator('.ProseMirror');
  await editor.locator('p').first().click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  const toolbar = page.getByRole('toolbar', { name: '文本格式' });
  await expect(toolbar).toBeVisible();
  for (const narrow of [true, false, true]) {
    await animateContainer(page, narrow);
    await expect
      .poll(async () => {
        const anchor = await editor
          .locator('p')
          .first()
          .evaluate((element) => {
            const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!;
            const range = element.ownerDocument.createRange();
            range.selectNodeContents(text);
            const rect = range.getBoundingClientRect();
            return { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width };
          });
        const box = (await toolbar.boundingBox())!;
        const viewport = page.viewportSize()!.width;
        const left = Math.max(8, Math.min(viewport - box.width - 8, anchor.left + anchor.width / 2 - box.width / 2));
        const top = anchor.top - box.height - 10 >= 8 ? anchor.top - box.height - 10 : anchor.bottom + 10;
        return Math.max(Math.abs(box.x - left), Math.abs(box.y - top));
      })
      .toBeLessThan(2);
    await expect(toolbar).toHaveCSS('border-radius', '18px');
    await expect(editor).toHaveCSS('font-size', '19px');
    expect(await markdown(page)).toBe(value);
  }
  await toolbar.getByRole('button', { name: '加粗', exact: true }).click();
  await expect(editor.locator('strong')).toHaveText(value);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
  expect(await page.locator('.cherry-milkdown-context-layer').count()).toBe(1);
});

for (const kind of ['链接', '图片'] as const) {
  test(`${kind} form preserves unsaved input and focus across animated layout changes`, async ({ page }) => {
    const source = kind === '链接' ? '[Link](https://example.com)' : '![dog#100px](assets/images/demo-dog.png)';
    await prepare(page, source);
    await page
      .locator(kind === '链接' ? '.ProseMirror a[href="https://example.com"]' : '.ProseMirror img[src]')
      .click();
    await page
      .getByRole('toolbar', { name: kind === '链接' ? '链接' : '图片设置', exact: true })
      .getByRole('button', { name: `编辑${kind}` })
      .click();
    const form = page.getByRole('dialog', { name: `编辑${kind}` });
    const address = form.getByLabel(`${kind}地址`);
    await address.fill('./unsaved.md');
    for (const narrow of [true, false]) {
      await animateContainer(page, narrow);
      await expect(form).toBeVisible();
      await expect(address).toBeFocused();
      await expect(address).toHaveValue('./unsaved.md');
      const box = (await form.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    }
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
    expect(await markdown(page)).toBe(source);
  });
}
