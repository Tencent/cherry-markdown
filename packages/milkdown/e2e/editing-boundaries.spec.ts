import { openEditor, test, expect, markdown, setMarkdown } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.route('https://example.com/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"/>',
    }),
  );
});

test('Cherry syntax typed in inline code stays literal and undoable', async ({ page }) => {
  await openEditor(page, '`!!red literal!`');
  await page.locator('.ProseMirror code').click();
  await page.locator('.ProseMirror code').evaluate((element) => {
    element.ownerDocument.getSelection()?.collapse(element.firstChild, element.textContent?.length ?? 0);
    element.ownerDocument.dispatchEvent(new Event('selectionchange'));
  });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.keyboard.type('!');
  await expect(page.locator('.ProseMirror code')).toHaveText('!!red literal!!');
  await expect(page.locator('[data-cherry-mark="cherry_color"]')).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.ProseMirror code')).toHaveText('!!red literal!');
});

test(
  'double-clicking a code word replaces that word and remains undoable inside Shadow DOM',
  { tag: '@smoke' },
  async ({ page }) => {
    const original = '```typescript\nconst answer = 42;\n```';
    await openEditor(page, original);
    const code = page.locator('.cherry-milkdown-code-block__content');
    await code.locator('.token.keyword').dblclick();
    await page.keyboard.type('let');
    await expect(code).toHaveText('let answer = 42;');
    await expect.poll(() => markdown(page)).toContain('let answer = 42;');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(code).toHaveText('const answer = 42;');
    await expect.poll(() => markdown(page)).toBe(original);
  },
);

test('a space after literal backticks cannot convert the following effect text into code', async ({ page }) => {
  await openEditor(page);
  const manual = await markdown(page);
  const original = manual.replace(
    '**效果**\n\n> 野火烧不尽，春风吹又生',
    '\\`\\`\\`\n**效果校验**\n\n> 野火烧不尽，春风吹又生',
  );
  expect(original).not.toBe(manual);
  await setMarkdown(page, original);
  const paragraph = page.locator('.ProseMirror > p').filter({ hasText: '效果校验' });
  const originalText = await paragraph.textContent();
  const codeCount = await page.locator('.cherry-milkdown-code-block').count();
  await paragraph.click({ position: { x: 14, y: 8 } });
  const caretPrefix = () =>
    paragraph.evaluate((element) => {
      const root = element.getRootNode() as ShadowRoot;
      const range = element.ownerDocument.getSelection()!.getComposedRanges({ shadowRoots: [root] })[0]!;
      const before = element.ownerDocument.createRange();
      before.selectNodeContents(element);
      before.setEnd(range.startContainer, range.startOffset);
      return before.toString();
    });
  for (let index = 0; index < 20; index += 1) {
    if ((await caretPrefix()) === '') break;
    await page.keyboard.press('ArrowLeft');
  }
  await expect.poll(caretPrefix).toBe('');
  for (let index = 0; index < 3; index += 1) await page.keyboard.press('ArrowRight');
  await expect.poll(caretPrefix).toBe('```');
  await page.keyboard.type(' ');
  await expect(page.locator('.cherry-milkdown-code-block')).toHaveCount(codeCount);
  await expect(paragraph.locator('strong')).toHaveText('效果校验');
  await expect(page.locator('.ProseMirror blockquote').filter({ hasText: '野火烧不尽' })).toHaveText(
    '野火烧不尽，春风吹又生',
  );
  await page.keyboard.press('ControlOrMeta+z');
  await expect(paragraph).toHaveText(originalText!);
  await expect(paragraph.locator('strong')).toHaveText('效果校验');
  await expect(page.locator('.cherry-milkdown-code-block')).toHaveCount(codeCount);
  expect(await markdown(page)).toContain('**效果校验**');
  await expect.poll(() => markdown(page)).toBe(original);
});

test(
  'closing code fences allow trailing spaces and tabs without consuming the following paragraph',
  { tag: '@smoke' },
  async ({ page }) => {
    const original = '```markdown\n> Example\n``` \t\n\n**效果校验**\n\n> Following quote';
    await openEditor(page, original);
    await expect(page.locator('.cherry-milkdown-code-block__content')).toHaveText('> Example');
    await expect(page.locator('.ProseMirror > p strong')).toHaveText('效果校验');
    expect(await markdown(page)).toBe(original);
  },
);

test(
  'image URLs, titles and Cherry decoration survive import and source editing',
  { tag: '@smoke' },
  async ({ page }) => {
    const value = `![photo#border](<https://example.com/a)b.png> 'A "quote"')`;
    await openEditor(page, value);
    const image = page.locator('.ProseMirror img[src]');
    await expect(image).toHaveAttribute('src', 'https://example.com/a%29b.png');
    await expect(image).toHaveAttribute('title', 'A "quote"');
    await expect(image).toHaveClass(/cherry-img-deco-border/);
    expect(await markdown(page)).toBe(value);
    await image.click();
    await page.getByRole('button', { name: '编辑图片' }).click();
    const form = page.locator('.cherry-milkdown-image-source');
    await form.locator('input[name="source"]').fill('https://example.com/new)image.png');
    await form.getByRole('button', { name: '保存', exact: true }).click();
    await expect(image).toHaveAttribute('src', 'https://example.com/new%29image.png');
    await expect(image).toHaveClass(/cherry-img-deco-border/);
  },
);

test('saving an image preserves literal hashtags and untouched layout syntax', async ({ page }) => {
  const value = '![狗#Blue#RIGHT#left中文#B猫#100px宽 #100px #B #right](assets/images/demo-dog.png)';
  await openEditor(page, value);
  const image = page.locator('.ProseMirror img[src]');
  await image.click();
  await page.getByRole('button', { name: '编辑图片', exact: true }).click();
  const form = page.getByRole('dialog', { name: '编辑图片' });
  await expect(form.getByLabel('图片替代文本')).toHaveValue('狗#Blue#RIGHT#left中文#B猫#100px宽');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await expect(form).toBeHidden();
  expect(await markdown(page)).toBe(value);
});

test('typing an image creates an undoable node without consuming surrounding text', async ({ page }) => {
  await openEditor(page, 'Before **image**\n\nInsert image\n\nAfter **image**');
  const paragraph = page.locator('.ProseMirror > p').nth(1);
  expect(await paragraph.evaluate((element) => getComputedStyle(element).whiteSpace)).toMatch(
    /^(pre-wrap|break-spaces)$/,
  );
  await paragraph.click({ clickCount: 3 });
  const syntax = '![photo#120px](https://example.com/photo.png "Caption")';
  await page.keyboard.type(syntax);
  const image = paragraph.locator('img[src]');
  await expect(image).toHaveAttribute('alt', 'photo#120px');
  await expect(image).toHaveAttribute('title', 'Caption');
  await expect(image).toHaveCSS('width', '120px');
  await expect(page.locator('.ProseMirror > p strong')).toHaveText(['image', 'image']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(image).toHaveCount(0);
  await expect(paragraph).toHaveText('Insert image');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(image).toHaveAttribute('src', 'https://example.com/photo.png');
  const saved = await markdown(page);
  await setMarkdown(page, saved);
  await expect(paragraph.locator('img[src]')).toHaveAttribute('title', 'Caption');
  expect(await markdown(page)).toBe(saved);
});

test('image source validation preserves the document and accepts a corrected address', async ({ page }) => {
  const original = '![photo#120px](https://example.com/photo.png)';
  await openEditor(page, original);
  await page.locator('.ProseMirror img[src]').click();
  await page.getByRole('button', { name: '编辑图片', exact: true }).click();
  const form = page.getByRole('dialog', { name: '编辑图片', exact: true });
  const source = form.getByLabel('图片地址');
  for (const invalid of [
    '',
    'javascript:alert(1)',
    'java&#x73;cript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,test',
  ]) {
    await source.fill(invalid);
    await form.getByRole('button', { name: '保存', exact: true }).click();
    await expect(form).toBeVisible();
    await expect(form.getByRole('status')).toHaveText('请输入有效的图片地址。');
    await expect(source).toBeFocused();
    expect(await markdown(page)).toBe(original);
  }
  await source.fill('https://example.com/corrected.png');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(page.locator('.ProseMirror img[src]')).toHaveAttribute('src', 'https://example.com/corrected.png');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => markdown(page)).toBe(original);
});

test('link boundary keeps new text outside and replacement typing inside', async ({ page }) => {
  await openEditor(page, '[link](https://example.org)');
  const paragraph = page.locator('.ProseMirror p').first();
  await paragraph.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' next');
  expect(await markdown(page)).toBe('[link](https://example.org) next');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(paragraph).toHaveText('link');
  await page.keyboard.press('End');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.type('ks');
  expect(await markdown(page)).toBe('[links](https://example.org)');
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe('[link](https://example.org)');
});

test('editing and unlinking a formatted link always affect the whole link', { tag: '@smoke' }, async ({ page }) => {
  await openEditor(page, '[one **two** three](https://example.com){target=_blank}');
  await page
    .locator('.ProseMirror a')
    .last()
    .click({ position: { x: 8, y: 8 } });
  await expect(page.getByRole('toolbar', { name: '链接', exact: true })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  const form = page.getByRole('dialog', { name: '编辑链接' });
  await expect(form.getByRole('textbox', { name: '链接显示文本' })).toHaveValue('one two three');
  await form.getByRole('textbox', { name: '链接地址' }).fill('https://example.com/new');
  await form.getByRole('button', { name: '保存', exact: true }).click();
  const links = page.locator('.ProseMirror a');
  for (const link of await links.all()) await expect(link).toHaveAttribute('href', 'https://example.com/new');
  await expect(page.locator('.ProseMirror strong')).toHaveText('two');
  await links.last().click({ position: { x: 8, y: 8 } });
  await expect(page.getByRole('toolbar', { name: '链接', exact: true })).toBeVisible();
  await page.getByRole('toolbar', { name: '链接', exact: true }).getByRole('button', { name: '取消链接' }).click();
  await expect(page.locator('.ProseMirror a')).toHaveCount(0);
  await expect(page.locator('.ProseMirror strong')).toHaveText('two');
});

test('heading anchor navigation retains its pointer target after editing near the document end', async ({ page }) => {
  await openEditor(page);
  const manual = await markdown(page);
  const headings = Array.from(
    { length: 6 },
    (_, index) => `${'#'.repeat(index + 1)} Acceptance level ${index + 1}`,
  ).join('\n\n');
  await setMarkdown(page, `${manual}\n\n${headings}`);
  await page.locator('.ProseMirror h6').filter({ hasText: 'Acceptance level 6' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' edited');
  for (let level = 1; level <= 6; level += 1) {
    const heading = page.locator(`.ProseMirror h${level}`).filter({ hasText: `Acceptance level ${level}` });
    await heading.locator('a.anchor').click();
    await expect.poll(() => page.url()).toContain(`#acceptance-level-${level}`);
  }
});

test('GFM alert bodies remain editable and typed markers keep literal Markdown boundaries', async ({ page }) => {
  await openEditor(page);
  const manual = await markdown(page);
  const marker = '\n## 注释/说明';
  const fixture = manual.replace(
    marker,
    `\n# Alert acceptance\n\n> [!NOTE]\n> Acceptance alert body\n\nAcceptance alert input\n${marker}`,
  );
  await setMarkdown(page, fixture);
  const alert = page
    .locator('.ProseMirror blockquote[data-cherry-alert="NOTE"]')
    .filter({ hasText: 'Acceptance alert body' });
  await expect(alert).toHaveClass(/cherry-alert__note/);
  const body = alert.locator('[data-cherry-alert-body] > p');
  const box = await body.boundingBox();
  await body.click({ position: { x: box!.width - 8, y: 8 } });
  await page.keyboard.type(' edited');
  await expect(body).toHaveText('Acceptance alert body edited');
  expect(await markdown(page)).toBe(fixture.replace('Acceptance alert body', 'Acceptance alert body edited'));
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(fixture);

  const input = page.locator('.ProseMirror > p').filter({ hasText: /^Acceptance alert input$/ });
  await input.click({ clickCount: 3 });
  await page.keyboard.type('> [!TIP] ');
  await page.keyboard.type('Acceptance created alert');
  const created = page
    .locator('.ProseMirror blockquote[data-cherry-alert="TIP"]')
    .filter({ hasText: 'Acceptance created alert' });
  await expect(created).toHaveClass(/cherry-alert__tip/);
  await expect(alert.locator('[data-cherry-alert-body] > p')).toHaveText('Acceptance alert body');
  expect(await markdown(page)).toContain('> [!TIP]');
  expect(await markdown(page)).not.toContain('> \\[!TIP]');
  const saved = await markdown(page);
  await setMarkdown(page, saved);
  await expect(created.locator('[data-cherry-alert-body] > p')).toHaveText('Acceptance created alert');
  expect(await markdown(page)).toBe(saved);
});

for (const syntax of ['![photo](https://example.com/photo.png)', '$x+1$']) {
  test(`typing ${syntax} inside inline code keeps literal syntax`, async ({ page }) => {
    await openEditor(page, '`literal text`');
    const code = page.locator('.ProseMirror code');
    await code.click({ position: { x: 18, y: 10 } });
    await page.keyboard.type(syntax, { delay: 20 });
    await expect(code).toContainText(syntax);
    await expect(page.locator('.ProseMirror img[src], .ProseMirror [data-cherry-math]')).toHaveCount(0);
    const saved = await markdown(page);
    await setMarkdown(page, saved);
    await expect(code).toContainText(syntax);
  });
}

test('a block math trigger before existing paragraph text cannot consume that content', async ({ page }) => {
  await openEditor(page, 'Start\n**效果校验**\n\nAfter formula');
  const paragraph = page.locator('.ProseMirror > p').first();
  await paragraph.click({ position: { x: 3, y: 8 } });
  await page.keyboard.type('$$ ', { delay: 30 });
  await expect(page.locator('[data-cherry-math="block"]')).toHaveCount(0);
  await expect(paragraph).toContainText('Start');
  await expect(paragraph.locator('strong')).toHaveText('效果校验');
  const saved = await markdown(page);
  await setMarkdown(page, saved);
  await expect(page.locator('[data-cherry-math="block"]')).toHaveCount(0);
  await expect(paragraph.locator('strong')).toHaveText('效果校验');
});

test('CJK marks and escaped image directives survive a toolbar edit', async ({ page }) => {
  const value = 'x**注意：**后文\n\n![**dog** \\#B &#35;S](https://example.com/dog.png)';
  await openEditor(page, value);
  await expect(page.locator('.ProseMirror strong')).toHaveText('注意：');
  const image = page.locator('.ProseMirror img[src]');
  await expect(image).not.toHaveClass(/cherry-img-deco-(border|shadow)/);
  await image.click();
  await page.getByRole('button', { name: '边框', exact: true }).click();
  expect(await markdown(page)).toBe(value.replace('](https', '#B](https'));
  await page.keyboard.press('ControlOrMeta+z');
  expect(await markdown(page)).toBe(value);
});

test('image resize restores percentages on cancellation and only edits the selected duplicate', async ({ page }) => {
  const source = '![dog#30%#auto](https://example.com/dog.png)';
  const value = source + ' ' + source;
  await openEditor(page, value);
  const image = page.locator('.ProseMirror img[src]').nth(1);
  await image.click();
  await expect(image).toHaveClass(/ProseMirror-selectednode/);
  const handle = page.locator('[data-resize-handle="rightMiddle"]');
  const start = async () => {
    await handle.hover();
    const box = (await handle.boundingBox())!;
    await page.mouse.down();
    return (dx: number) => page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2);
  };
  for (const action of ['click', 'back', 'escape', 'blur', 'pointercancel']) {
    const move = await start();
    if (action !== 'click') await move(36);
    if (action === 'back') await move(0);
    if (action === 'escape') await page.keyboard.press('Escape');
    if (action === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    if (action === 'pointercancel') await handle.dispatchEvent('pointercancel', { pointerId: 1 });
    await page.mouse.up();
    expect(await markdown(page)).toBe(value);
    await expect.poll(() => image.evaluate((img) => img.style.width)).toBe('30%');
  }
  const move = await start();
  await move(50);
  expect(await markdown(page)).toBe(value);
  await page.mouse.up();
  const resized = await markdown(page);
  expect(resized.startsWith(source + ' ![dog#')).toBe(true);
  expect(resized).toMatch(/#\d+px#\d+px\]/);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => markdown(page)).toBe(value);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(() => markdown(page)).toBe(resized);
  await image.click();
  const stale = await start();
  await stale(30);
  await setMarkdown(page, source);
  await page.mouse.up();
  expect(await markdown(page)).toBe(source);
});
