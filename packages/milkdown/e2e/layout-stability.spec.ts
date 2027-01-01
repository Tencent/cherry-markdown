import type { Page } from '@playwright/test';
import { expect, markdown, replaceTableCell, setMarkdown, test } from './fixtures';

async function prepare(page: Page, value: string) {
  await page.goto('/test.html');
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

test('text Bubble follows animated width and transformed ancestors without changing styles or Markdown', { tag: '@smoke' }, async ({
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

async function prepareInternalLayout(page: Page, value: string) {
  await prepare(page, value);
  await page.addStyleTag({
    content: '#markdown > [data-cherry-milkdown]::part(content) { height: 600px; overflow: auto; }',
  });
  await page.locator('.ProseMirror').evaluate((element) => {
    const style = element.ownerDocument.createElement('style');
    style.textContent =
      '.ProseMirror > p:first-of-type { padding-bottom: var(--test-before-gap, 0px); transition: padding-bottom 400ms ease; } .ProseMirror > p:nth-of-type(2) { text-align: center; }';
    element.getRootNode().appendChild(style);
  });
}

async function expandInternalContent(page: Page) {
  const host = page.locator('.cherry-milkdown');
  const before = await host.boundingBox();
  await page.locator('#markdown').evaluate((element) => element.style.setProperty('--test-before-gap', '120px'));
  await expect(page.locator('.ProseMirror > p').first()).toHaveCSS('padding-bottom', '120px');
  expect(await host.boundingBox()).toEqual(before);
}

test('text Bubble follows internal expansion and toolbar CSS overrides inside a fixed-height editor', async ({
  page,
}) => {
  const value = 'Before paragraph.\n\nEditable anchor text.';
  await prepareInternalLayout(page, value);
  const paragraph = page.locator('.ProseMirror > p').nth(1);
  await paragraph.click();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  const toolbar = page.getByRole('toolbar', { name: '文本格式' });
  await expect(toolbar).toBeVisible();
  const before = (await paragraph.boundingBox())!;
  await expandInternalContent(page);
  expect((await paragraph.boundingBox())!.y - before.y).toBeCloseTo(120, 0);
  for (const width of [276, 400]) {
    await page.addStyleTag({ content: `#markdown > [data-cherry-milkdown]::part(toolbar) { width: ${width}px; }` });
    await expect
      .poll(async () => {
        const anchor = await paragraph.evaluate((element) => {
          const text = [...element.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!;
          const range = element.ownerDocument.createRange();
          range.selectNodeContents(text);
          const rect = range.getBoundingClientRect();
          return { left: rect.left, top: rect.top, bottom: rect.bottom, width: rect.width };
        });
        const box = (await toolbar.boundingBox())!;
        const left = Math.max(
          8,
          Math.min(page.viewportSize()!.width - box.width - 8, anchor.left + anchor.width / 2 - box.width / 2),
        );
        const top = anchor.top - box.height - 10 >= 8 ? anchor.top - box.height - 10 : anchor.bottom + 10;
        return Math.max(Math.abs(box.x - left), Math.abs(box.y - top));
      })
      .toBeLessThan(2);
  }
  await toolbar.getByRole('button', { name: '加粗', exact: true }).click();
  await expect(paragraph.locator('strong')).toHaveText('Editable anchor text.');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
});

for (const kind of ['链接', '图片'] as const) {
  test(`${kind} form follows internal expansion without replacing unsaved fields`, async ({ page }) => {
    const value =
      kind === '链接'
        ? 'Before paragraph.\n\n[Link](https://example.com)'
        : 'Before paragraph.\n\n![dog#100px](assets/images/demo-dog.png)';
    await prepareInternalLayout(page, value);
    const target = page.locator(
      kind === '链接' ? '.ProseMirror a[href="https://example.com"]' : '.ProseMirror img[src]',
    );
    await target.click();
    await page
      .getByRole('toolbar', { name: kind === '链接' ? '链接' : '图片设置', exact: true })
      .getByRole('button', { name: `编辑${kind}` })
      .click();
    const form = page.getByRole('dialog', { name: `编辑${kind}` });
    const address = form.getByLabel(`${kind}地址`);
    await address.fill('./unsaved.md');
    const before = (await target.boundingBox())!;
    await expandInternalContent(page);
    expect((await target.boundingBox())!.y - before.y).toBeCloseTo(120, 0);
    await expect
      .poll(async () => {
        const anchor = (await target.boundingBox())!;
        const box = (await form.boundingBox())!;
        const { height } = page.viewportSize()!;
        const below = anchor.y + anchor.height + 8;
        const preferred = kind === '链接' && below + box.height > height - 8 ? anchor.y - box.height - 8 : below;
        const top =
          kind === '链接'
            ? Math.max(8, Math.min(preferred, height - box.height - 8))
            : Math.min(preferred, height - box.height - 8);
        return Math.abs(box.y - top);
      })
      .toBeLessThan(2);
    await expect(address).toBeFocused();
    await expect(address).toHaveValue('./unsaved.md');
    await page.keyboard.press('Escape');
    await expect(form).toBeHidden();
    expect(await markdown(page)).toBe(value);
  });
}

test('heading navigation does not pull the viewport back after the user scrolls away', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const source = `${(await markdown(page)).trimEnd()}\n\n# Navigation destination\n\nNavigation body`;
  await setMarkdown(page, source);
  await page.locator('.cherry-source-node--cherry_toc').getByRole('link', { name: 'Navigation destination', exact: true }).first().click();
  const destination = page.locator('.ProseMirror > h1').filter({ hasText: 'Navigation destination' });
  await expect(destination).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  // Cover the old delayed retries; an explicit user scroll must stay authoritative.
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await markdown(page)).toBe(source);
});

test('initial heading hash is restored when the editor is mounted', async ({ page }) => {
  await page.goto(`/#${encodeURIComponent('功能特性')}`);
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await expect(page.locator('.ProseMirror > h2').filter({ hasText: /^功能特性$/ })).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('typing after the full manual footer preserves source through undo, redo and reload', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const source = await markdown(page);
  const editor = page.locator('.ProseMirror');
  const tail = editor.locator(':scope > p').last();
  await expect(tail).toBeEmpty();
  await tail.click({ position: { x: 4, y: 8 } });
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Acceptance true document end');
  await expect(editor.locator(':scope > p').filter({ hasText: 'Acceptance true document end' })).toHaveCount(1);
  await expect(editor.locator(':scope > h1').first()).toHaveText('例子');
  const saved = await markdown(page);
  expect(saved.startsWith(source.trimEnd())).toBe(true);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(source);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  expect(await markdown(page)).toBe(saved);
  await setMarkdown(page, saved);
  expect(await markdown(page)).toBe(saved);
});

test('image alignment in the full manual keeps the next quote clear of floats', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const source = await markdown(page);
  const editor = page.locator('.ProseMirror');
  const image = editor.locator('img[alt*="#float-left#B#S#R"]');
  const quote = editor.locator('blockquote').filter({ hasText: '属性释义' });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(image).toHaveCSS('float', 'left');
  const paragraphBreaks = await image.evaluate((element) => element.closest('p')!.querySelectorAll('br').length);
  expect(paragraphBreaks).toBeGreaterThan(10);
  for (const width of [1280, 480]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [alignment, ratio] of [
      ['left', 0],
      ['center', 0.5],
      ['right', 1],
    ] as const) {
      const aligned = editor.locator(`img[alt*="#auto#100px#${alignment}#"]`);
      const offset = await aligned.evaluate((element, ratio) => {
        const image = element.getBoundingClientRect();
        const paragraph = element.closest('p')!.getBoundingClientRect();
        return image.left - paragraph.left - ratio * (paragraph.width - image.width);
      }, ratio);
      expect(Math.abs(offset), `${alignment} at ${width}px`).toBeLessThan(2);
    }
    const [imageBox, quoteBox] = await Promise.all([image.boundingBox(), quote.boundingBox()]);
    expect(quoteBox!.y).toBeGreaterThanOrEqual(imageBox!.y + imageBox!.height - 1);
  }
  expect(await markdown(page)).toBe(source);

  await page.setViewportSize({ width: 1280, height: 800 });
  await image.hover();
  const toolbar = page.getByRole('toolbar', { name: '图片设置' });
  await expect(toolbar).toBeHidden();
  await image.click();
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: '浮动右对齐', exact: true }).click();
  const right = editor.locator('img[alt*="#float-right"][alt*="一条dog"]');
  await expect(right).toHaveCSS('float', 'right');
  const [rightBox, quoteBox] = await Promise.all([right.boundingBox(), quote.boundingBox()]);
  expect(quoteBox!.y).toBeGreaterThanOrEqual(rightBox!.y + rightBox!.height - 1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(image).toHaveCSS('float', 'left');
  expect(await markdown(page)).toBe(source);
});

test('single line endings match Cherry while source serialization and literal code stay intact', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const value =
    'First line\n**Second line**\nThird line\n\n`inline code`\n\n```text\nCode line one\nCode line two\n```';
  await setMarkdown(page, value);
  const paragraph = page.locator('.ProseMirror > p').first();
  const nativeBreaks = await page.evaluate((value) => {
    const native = document.createElement('div');
    native.innerHTML = window.renderNativeMarkdown(value);
    return native.querySelector('p')!.querySelectorAll('br').length;
  }, value);
  await expect(paragraph.locator('br')).toHaveCount(nativeBreaks);
  expect(nativeBreaks).toBe(2);
  await expect(paragraph.locator('span[data-type="hardbreak"]')).toHaveCount(0);
  expect(await markdown(page)).toBe(value);
  await paragraph.locator('strong').click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect(paragraph.locator('strong')).toHaveText('Second line!');
  // Literal Cherry delimiters are escaped by the shared Markdown serializer.
  const saved = value.replace('**Second line**', '**Second line\\!**');
  expect(await markdown(page)).toBe(saved);
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
  await setMarkdown(page, saved);
  await expect(paragraph.locator('strong')).toHaveText('Second line!');
  await expect(paragraph.locator('br')).toHaveCount(nativeBreaks);
  expect(await markdown(page)).toBe(saved);
});

test('full manual images fit their paragraphs and wide tables scroll locally', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const source = await markdown(page);
  const editor = page.locator('.ProseMirror');
  const image = editor.locator('img[src$="feature_image_wysiwyg.gif"]');
  await image.scrollIntoViewIfNeeded();
  await image.evaluate((element) => (element as HTMLImageElement).decode());
  for (const width of [1280, 480, 360]) {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await editor.evaluate((root) => {
      const imageOverflow = [...root.querySelectorAll('p img')].map((element) => {
        const image = element.getBoundingClientRect();
        const paragraph = element.closest('p')!.getBoundingClientRect();
        return image.width - paragraph.width;
      });
      const wideTables = [...root.querySelectorAll<HTMLElement>('.milkdown-table-block > div')];
      return {
        image: Math.max(...imageOverflow),
        document: root.scrollWidth - root.clientWidth,
        localTables: wideTables.filter((table) => table.scrollWidth > table.clientWidth + 2).length,
      };
    });
    expect(overflow.image).toBeLessThanOrEqual(1);
    expect(overflow.document).toBeLessThanOrEqual(1);
    if (width < 500) expect(overflow.localTables).toBeGreaterThan(0);
  }
  expect(await markdown(page)).toBe(source);
});

test('block flow clears Mermaid before structural blocks in nested content', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const manual = (await markdown(page)).trimEnd();
  for (const wrap of [(body: string) => body, (body: string) => `::: warning Layout\n${body}\n:::`]) {
    for (const side of ['left', 'right']) {
      const body = [
        `\`\`\`mermaid #160px#180px#float-${side}`,
        'graph LR',
        'A-->B',
        '```',
        '',
        'Wrapping prose.',
        '',
        '> Next layout block',
      ].join('\n');
      const source = `${manual}\n\n${wrap(body)}`;
      await setMarkdown(page, source);
      const diagram = page.locator(`.cherry-embed.cherry-mermaid-align-float-${side}`).last();
      const quote = page.locator('blockquote').filter({ hasText: 'Next layout block' }).last();
      await diagram.scrollIntoViewIfNeeded();
      await expect(diagram.locator('svg')).toBeVisible();
      for (const width of [1280, 480]) {
        await page.setViewportSize({ width, height: 800 });
        const [diagramBox, quoteBox] = await Promise.all([diagram.boundingBox(), quote.boundingBox()]);
        expect(quoteBox!.y).toBeGreaterThanOrEqual(diagramBox!.y + diagramBox!.height - 1);
      }
      expect(await markdown(page)).toBe(source);
    }
  }
});

test('a locally scrolled table keeps column insertion, text editing and undo attached to its grid', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const manual = (await markdown(page)).trimEnd();
  const tableSource =
    '| A | B | C | D | E | F |\n| --- | --- | --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 | 5 | Last cell |';
  const value = `${manual}\n\n${tableSource}`;
  await setMarkdown(page, value);
  const table = page.locator('.milkdown-table-block').last();
  const scroller = table.locator(':scope > div');
  await table.scrollIntoViewIfNeeded();
  await scroller.hover();
  await page.mouse.wheel(800, 0);
  await expect.poll(() => scroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  const cell = table.locator('td').last();
  const box = (await cell.boundingBox())!;
  await cell.hover({ position: { x: box.width - 4, y: box.height / 2 } });
  const guide = table.locator('[data-role="y-line-drag-handle"]');
  await expect(guide).toHaveAttribute('data-show', 'true');
  await guide.getByRole('button').click();
  await expect(table.locator('th')).toHaveCount(7);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(table.locator('th')).toHaveCount(6);
  await replaceTableCell(page, cell.locator('p'), 'Edited last cell');
  await expect(cell).toHaveText('Edited last cell');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(cell).toHaveText('Last cell');
  await expect(table.locator('td')).toHaveText(['1', '2', '3', '4', '5', 'Last cell']);
  // Table edits use the existing serializer's column padding. The complete
  // manual before the edited table retains its original Markdown.
  expect((await markdown(page)).startsWith(`${manual}\n\n|`)).toBe(true);
});
