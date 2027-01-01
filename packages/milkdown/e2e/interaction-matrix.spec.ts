import { expect, markdown, setMarkdown, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await expect(page.locator('.ProseMirror')).toHaveAttribute('contenteditable', 'true');
});

const editableCases = [
  { name: 'paragraph', markdown: 'Plain text', selector: '.ProseMirror > p' },
  { name: 'heading', markdown: '## Heading', selector: '.ProseMirror > h2' },
  { name: 'quote', markdown: '> Quote', selector: '.ProseMirror > blockquote p' },
  { name: 'unordered list', markdown: '- First\n- Second', selector: '.ProseMirror li:first-child p' },
  { name: 'ordered list', markdown: '1. First\n2. Second', selector: '.ProseMirror li:first-child p' },
] as const;

for (const item of editableCases) {
  test(`focus, select, edit and delete text without shifting ${item.name}`, async ({ page }) => {
    await setMarkdown(page, item.markdown);
    const target = page.locator(item.selector).first();
    await expect(target).toBeVisible();
    const before = await target.boundingBox();

    await target.click();
    await page.keyboard.press('End');
    await page.keyboard.type('XYZ');
    await expect.poll(() => markdown(page)).toContain('XYZ');
    const edited = await target.boundingBox();
    expect(edited!.x).toBeCloseTo(before!.x, 0);
    // Text insertion may naturally change an inline block's intrinsic width;
    // it must not move the block or overflow the page.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      await page.evaluate(() => document.documentElement.clientWidth),
    );

    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await expect.poll(() => markdown(page)).not.toContain('XYZ');

    await target.click({ clickCount: 3 });
    await expect
      .poll(() => page.evaluate(() => window.getSelection()?.toString().trim().length ?? 0))
      .toBeGreaterThan(0);
    await expect(page.getByRole('toolbar', { name: '文本格式' })).toBeVisible();
    const selected = await target.boundingBox();
    // Bubble positioning may scroll the viewport a few pixels to keep the
    // floating toolbar visible. It must not change the content geometry.
    expect(selected!.x).toBeCloseTo(before!.x, 0);
    expect(selected!.width).toBeCloseTo(before!.width, 0);
    expect(selected!.height).toBeCloseTo(before!.height, 0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      await page.evaluate(() => document.documentElement.clientWidth),
    );
  });
}

test('Markdown input rules create headings, lists, quotes and code blocks without source suggestions', { tag: '@smoke' }, async ({
  page,
}) => {
  await setMarkdown(page, '');
  const editor = page.locator('.ProseMirror');
  await editor.click();
  await page.keyboard.type('# ');
  await page.keyboard.type('Created heading');
  await expect(editor.locator('h1')).toHaveText('Created heading');
  await page.keyboard.press('ControlOrMeta+Alt+2');
  await expect(editor.locator('h2')).toHaveText('Created heading');

  await page.keyboard.press('Enter');
  await page.keyboard.type('- ');
  await page.keyboard.type('Created item');
  await expect(editor.locator('li')).toContainText('Created item');

  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('> ');
  await page.keyboard.type('Created quote');
  await expect(editor.locator('blockquote')).toContainText('Created quote');

  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('```javascript ');
  await expect(editor.locator('.cherry-milkdown-code-block')).toBeVisible();
  await page.keyboard.type('const created = true;');
  await expect.poll(() => markdown(page)).toContain('const created = true;');
  await expect(page.locator('.cherry-dropdown:visible,.cherry-suggest-list:visible')).toHaveCount(0);
});

test('task selection and toggle retain the native marker geometry', async ({ page }) => {
  await setMarkdown(page, '- [ ] Pending\n- [x] Done');
  const item = page.locator('.ProseMirror li[data-item-type="task"]').first();
  const marker = item.locator('.cherry-task-checkbox,.ch-icon').first();
  const before = await item.boundingBox();
  await marker.click();
  await expect.poll(() => markdown(page)).toContain('- [x] Pending');
  expect(await item.boundingBox()).toEqual(before);
  await marker.click();
  await expect.poll(() => markdown(page)).toContain('- [ ] Pending');
});

test('TOC links and ordinary hash links navigate to stable heading ids', async ({ page }) => {
  await setMarkdown(page, '# Start\n\n[[toc]]\n\n## Destination');
  const heading = page.locator('h2#destination');
  await expect(heading).toBeVisible();
  const tocLink = page.locator('.toc a[href="#destination"]');
  await expect(tocLink).toBeVisible();
  await tocLink.click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#destination');
  await expect(heading).toBeInViewport();

  await setMarkdown(page, '# Start\n\n[Jump](#destination)\n\n## Destination');
  await page.locator('.ProseMirror a[href="#destination"]:not(.anchor)').click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#destination');
  await expect(page.locator('h2#destination')).toBeInViewport();
});

test('H1-H6 native heading anchors stay clickable and do not receive drag handles', async ({ page }) => {
  await setMarkdown(
    page,
    Array.from({ length: 6 }, (_, index) => `${'#'.repeat(index + 1)} Heading ${index + 1}`).join('\n\n'),
  );

  for (let level = 1; level <= 6; level += 1) {
    const heading = page.locator(`h${level}#heading-${level}`);
    await expect(heading).toBeVisible();
    await expect(heading.locator('[data-cherry-block-drag-handle]')).toHaveCount(0);
    await heading.getByRole('link', { name: `定位到 Heading ${level}` }).click();
    await expect.poll(() => new URL(page.url()).hash).toBe(`#heading-${level}`);
    await expect(heading).toBeInViewport();
  }
});

test('Panel and Detail controls update structure without replacing native layout', { tag: '@smoke' }, async ({ page }) => {
  await setMarkdown(page, ':::warning Notice\nBody\n:::\n\n+++ More\nContent\n+++');
  const panel = page.locator('.cherry-compound.cherry-panel');
  const panelBefore = await panel.boundingBox();
  const title = panel.locator('.cherry-compound__title');
  await title.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' updated');
  await expect(title).toHaveValue('Notice updated');
  await panel.getByRole('button', { name: '切换块类型' }).click();
  await expect(panel).toHaveClass(/cherry-panel__danger/);
  expect((await panel.boundingBox())!.width).toBeCloseTo(panelBefore!.width, 0);

  const detail = page.locator('.cherry-compound.cherry-detail');
  const items = detail.locator('.cherry-compound-item--detail');
  await expect(items).toHaveCount(1);
  await detail.getByRole('button', { name: '增加项目' }).click();
  await expect(items).toHaveCount(2);
  const newItem = items.last();
  const newTitle = newItem.locator('.cherry-compound-item__label');
  await newTitle.fill('Second');
  await expect.poll(() => markdown(page)).toContain('Second');
  await newItem.getByRole('button', { name: '删除项目' }).click();
  await expect(items).toHaveCount(1);
  await expect(detail).toContainText('Content');
});

test('Panel and Tabs text selection never drags or duplicates the containing block', { tag: '@smoke' }, async ({ page }) => {
  const selectTextWithMouse = async (selector: string) => {
    const target = page.locator(selector).first();
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + box!.width - 2, box!.y + box!.height / 2, { steps: 8 });
    await page.mouse.up();
    return page.evaluate(() => window.getSelection()?.toString().trim() ?? '');
  };

  await setMarkdown(page, ':::warning Notice\nPanel body selection\n:::');
  const panel = page.locator('.cherry-compound.cherry-panel');
  const panelBefore = await panel.boundingBox();
  expect(await selectTextWithMouse('.cherry-panel--body p')).toContain('Panel body selection');
  await expect(panel).not.toHaveClass(/is-selected|ProseMirror-selectednode/);
  expect(await panel.boundingBox()).toEqual(panelBefore);
  expect(await markdown(page)).toBe(':::warning Notice\nPanel body selection\n:::');

  const tabsMarkdown = ':::tabs\n:: One\nFirst tab selection\n:: Two\nSecond tab\n:::';
  await setMarkdown(page, tabsMarkdown);
  const nativeTabs = page.locator('.cherry-embed--cherry_native_block');
  const tabs = nativeTabs.locator('.cherry-tabs');
  const tabsBefore = await tabs.boundingBox();
  await expect(nativeTabs).not.toHaveAttribute('draggable', 'true');
  expect(await selectTextWithMouse('.cherry-tabs p')).toContain('First tab selection');
  expect(await tabs.boundingBox()).toEqual(tabsBefore);
  await tabs.getByText('Two', { exact: true }).click();
  await expect(tabs.getByText('Second tab', { exact: true })).toBeVisible();
  expect(await markdown(page)).toBe(tabsMarkdown);
});

test('native preview drag replaces an earlier whole-node selection after reload', async ({ page }) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const value = ':::tabs\n:: One\nFirst tab selection\n:: Two\nSecond tab\n:::\n\nAfter tabs';
  await setMarkdown(page, value);
  const node = page.locator('.cherry-embed--cherry_native_block');
  const after = page.locator('.ProseMirror > p').last();
  await after.click({ clickCount: 3 });
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(node).toHaveClass(/is-selected/);
  await setMarkdown(page, value);
  await node.getByText('Two', { exact: true }).click();
  await node.getByText('One', { exact: true }).click();
  const text = node.getByText('First tab selection', { exact: true });
  const rect = await text.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = range.getBoundingClientRect();
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  });
  await page.mouse.move(rect.x + 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width - 1, rect.y + rect.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toContain('tab selection');
  await expect(node).not.toHaveClass(/is-selected/);
  await page.keyboard.press('ControlOrMeta+c');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('tab selection');
  await page.keyboard.press('ControlOrMeta+x');
  await expect(node.getByText('First tab selection', { exact: true })).toBeVisible();
  expect(await markdown(page)).toBe(value);
});

test('HTML previews retain nested inline styling and native safe-link clicks', { tag: '@smoke' }, async ({ page }) => {
  const value =
    'Before <span style="color:#345678"><strong>Inline HTML</strong></span> after\n\n' +
    '<div><a href="https://example.com/html-preview" target="_blank">HTML native link</a></div>';
  await setMarkdown(page, value);
  const inline = page.locator('.cherry-embed--cherry_html_inline');
  await expect(inline).toHaveCount(1);
  await expect(inline.locator('strong')).toHaveText('Inline HTML');
  await expect(inline.locator('strong')).toHaveCSS('color', 'rgb(52, 86, 120)');
  await page
    .context()
    .route('https://example.com/html-preview', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<p>HTML destination</p>' }),
    );
  const opened = page.waitForEvent('popup');
  await page.locator('.cherry-embed--cherry_html_block').getByText('HTML native link', { exact: true }).click();
  const popup = await opened;
  await expect(popup.locator('p')).toHaveText('HTML destination');
  await popup.close();
  expect(await markdown(page)).toBe(value);
});

test('code block content, language and deletion stay inside one NodeView', async ({ page }) => {
  await setMarkdown(page, '```javascript\nconst value = 1;\n```');
  const block = page.locator('.cherry-milkdown-code-block');
  const content = block.locator('code');
  await content.click();
  await page.keyboard.press('End');
  await page.keyboard.type('\nconst next = 2;');
  await expect.poll(() => markdown(page)).toContain('const next = 2;');
  await block.getByRole('combobox', { name: '代码语言' }).selectOption('typescript');
  await expect.poll(() => markdown(page)).toContain('```typescript');
  await expect(page.getByRole('toolbar', { name: '文本格式' })).toBeHidden();
  await block.click({ position: { x: 2, y: 2 } });
  await expect(block).toHaveClass(/is-selected/);
  await page.keyboard.press('Backspace');
  await expect(block).toHaveCount(0);
});

test('inline and block formula edits update Markdown without opening text Bubble', { tag: '@smoke' }, async ({ page }) => {
  await setMarkdown(page, 'Inline $x$ formula.\n\n$$\ny=1\n$$');
  const inline = page.getByLabel('Inline formula');
  // MathLive upgrades lazily and adds toolbar buttons. Its public content
  // part is the input target; an early host box can point at a later toggle.
  const inlineContent = inline.locator('[part="content"]');
  await expect(inlineContent).toBeVisible();
  const block = page.getByLabel('Block formula');
  const blockContent = block.locator('[part="content"]');
  await page.evaluate(() => window.milkdownEditor!.setTheme('dark'));
  const textColor = await page.locator('.ProseMirror > p').first().evaluate((p) => getComputedStyle(p).color);
  await expect(inlineContent).toHaveCSS('color', textColor);
  await expect(blockContent).toHaveCSS('color', textColor);
  await inlineContent.click();
  // MathLive binds End to the whole field; Ctrl+Right only advances a group.
  await inline.press('End');
  await inline.pressSequentially('+1');
  await expect(inline).toHaveJSProperty('value', 'x+1');
  await expect.poll(() => markdown(page)).toContain('+1');
  expect(await markdown(page)).toContain('x');
  await expect(page.getByRole('toolbar', { name: '文本格式' })).toBeHidden();

  await expect(blockContent).toBeVisible();
  await blockContent.click();
  await block.press('End');
  await block.pressSequentially('+2');
  await expect(block).toHaveJSProperty('value', 'y=1+2');
  await expect.poll(() => markdown(page)).toContain('+2');
  expect(await markdown(page)).toContain('y=1');
  const math = page.locator('.cherry-math--block');
  const sourceToggle = math.getByRole('button', { name: '编辑块公式源码' });
  await sourceToggle.click();
  await expect(sourceToggle).toHaveAttribute('aria-expanded', 'true');
  const source = math.locator('.cherry-math__source code');
  await expect(source).toBeVisible();
  await source.fill('z=3');
  await expect.poll(() => markdown(page)).toContain('z=3');
  await expect(block).toContainText('z=3');
  await sourceToggle.click();
  await expect(source).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
});

test('Milkdown interaction cannot restyle a native Cherry sibling', async ({ page }) => {
  await setMarkdown(page, '# Heading\n\n- [ ] Task\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
  const baseline = await page.evaluate(() => {
    const native = document.createElement('div');
    native.dataset.isolationOracle = '';
    native.className = 'cherry cherry-markdown';
    native.innerHTML = window.renderNativeMarkdown(window.milkdownEditor!.getMarkdown());
    document.body.append(native);
    const read = () => {
      const heading = native.querySelector('h1')!;
      const style = getComputedStyle(heading);
      return {
        html: native.innerHTML,
        color: style.color,
        fontSize: style.fontSize,
        width: heading.getBoundingClientRect().width,
        height: heading.getBoundingClientRect().height,
      };
    };
    return read();
  });

  const heading = page.locator('.ProseMirror h1');
  await heading.click({ clickCount: 3 });
  await page.getByRole('toolbar', { name: '文本格式' }).locator('[title="加粗"]').click();
  await page
    .locator(
      '.ProseMirror li[data-item-type="task"] .cherry-task-checkbox,.ProseMirror li[data-item-type="task"] .ch-icon',
    )
    .first()
    .click();

  const after = await page.locator('[data-isolation-oracle]').evaluate((native) => {
    const heading = native.querySelector('h1')!;
    const style = getComputedStyle(heading);
    return {
      html: native.innerHTML,
      color: style.color,
      fontSize: style.fontSize,
      width: heading.getBoundingClientRect().width,
      height: heading.getBoundingClientRect().height,
    };
  });
  expect(after).toEqual(baseline);
});

const sourceCases = [
  {
    name: 'columns',
    markdown: ':::cols\nLeft\n::\nRight\n:::',
    updated: ':::cols\nLeft updated\n::\nRight\n:::',
    root: '.cherry-embed--cherry_native_block',
    rendered: '.cherry-panel-cols',
    expected: 'Left updated',
  },
  {
    name: 'tabs',
    markdown: ':::tabs\n:: One\nFirst\n:: Two\nSecond\n:::',
    updated: ':::tabs\n:: One\nFirst updated\n:: Two\nSecond\n:::',
    root: '.cherry-embed--cherry_native_block',
    rendered: '.cherry-tabs',
    expected: 'First updated',
  },
  {
    name: 'timeline',
    markdown: ':::timeline\n:: 2025\nFirst\n:: 2026\nSecond\n:::',
    updated: ':::timeline\n:: 2025\nFirst updated\n:: 2026\nSecond\n:::',
    root: '.cherry-embed--cherry_native_block',
    rendered: '.cherry-timeline',
    expected: 'First updated',
  },
  {
    name: 'HTML',
    markdown: '<div class="html-probe">First</div>',
    updated: '<div class="html-probe">Updated</div>',
    root: '.cherry-embed--cherry_html_block',
    rendered: '.html-probe',
    expected: 'Updated',
  },
  {
    name: 'Mermaid',
    markdown: '```mermaid\ngraph LR\nA-->B\n```',
    updated: 'graph LR\nA-->C',
    root: '.cherry-embed--cherry_diagram',
    rendered: 'svg',
    expected: 'A-->C',
  },
  {
    name: 'ECharts',
    markdown: '```echarts\n{"title":{"text":"First"},"series":[]}\n```',
    updated: '{"title":{"text":"Updated"},"series":[]}',
    root: '.cherry-embed--cherry_diagram',
    rendered: 'svg',
    expected: 'Updated',
  },
] as const;

for (const item of sourceCases) {
  test(`source-backed ${item.name} supports focus, update, close and deletion`, async ({ page }) => {
    await setMarkdown(page, item.markdown);
    const root = page.locator(item.root).first();
    await expect(root.locator(item.rendered)).toBeVisible();
    const toggle = root.getByRole('button', {
      name: item.root.includes('cherry_native_block') ? '编辑整个区块源码' : '在节点内编辑源码',
      exact: true,
    });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const source = root.locator('.cherry-embed__source code');
    await expect(source).toBeFocused();
    await source.fill(item.updated);
    await expect.poll(() => markdown(page)).toContain(item.expected);
    await expect(root.locator(item.rendered)).toBeVisible();
    await toggle.click();
    await expect(source).toBeHidden();
    expect((await root.boundingBox())!.width).toBeLessThanOrEqual(
      await page.locator('.cherry-previewer').evaluate((element) => element.clientWidth),
    );

    // Preview text owns pointer selection. Select the complete block from
    // its adjacent editable tail before deleting it.
    const tail = page.locator('.ProseMirror > p').last();
    await expect(tail).toHaveText('');
    await tail.click();
    await page.keyboard.press('ArrowLeft');
    await expect(root).toHaveClass(/is-selected/);
    await page.keyboard.press('Backspace');
    await expect(page.locator(item.root)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
      await page.evaluate(() => document.documentElement.clientWidth),
    );
  });
}
