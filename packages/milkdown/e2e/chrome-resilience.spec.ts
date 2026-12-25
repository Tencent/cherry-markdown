import { expect, markdown, setMarkdown, test } from './fixtures';

test(
  'whole-footnote selection cannot expand into a hidden neighboring definition',
  { tag: '@smoke' },
  async ({ page }) => {
    await page.goto('/test.html');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    const manual = (await markdown(page)).trimEnd();
    await setMarkdown(page, `${manual}\n\nAudit reference[^audit]\n\n[^audit]: Audit definition\n\nAfter audit`);
    const definition = page.locator('.cherry-footnote-definition[data-label="audit"]');
    const untouched = page.locator('.cherry-footnote-definition[data-label="注释摘要"]');
    await expect(untouched).toBeHidden();
    const before = await untouched.textContent();
    await definition.locator('p').click();
    await definition.evaluate((element) => {
      const range = element.ownerDocument.createRange();
      range.selectNode(element);
      const selection = element.ownerDocument.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      element.ownerDocument.dispatchEvent(new Event('selectionchange'));
    });
    await expect(definition).toHaveClass(/ProseMirror-selectednode/);
    await expect(untouched).toBeHidden();
    await page.keyboard.press('Backspace');
    await expect(definition).toHaveCount(0);
    expect(await untouched.textContent()).toBe(before);
    expect((await markdown(page)).startsWith(`${manual}\n\n`)).toBe(true);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(definition).toBeVisible();
    expect(await untouched.textContent()).toBe(before);
    expect((await markdown(page)).startsWith(`${manual}\n\n`)).toBe(true);
  },
);

test('the full manual loads and preserves edits and undo without randomUUID', async ({ page }) => {
  // Chrome omits randomUUID on non-local HTTP origins. The manual exercises charts and footnotes.
  await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const tail = 'Last paragraph after the manual';
  const original = `${(await markdown(page)).trimEnd()}\n\n${tail}`;
  await setMarkdown(page, original);
  const paragraph = page.locator('.ProseMirror p').filter({ hasText: tail });
  await paragraph.click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect(paragraph).toHaveText(`${tail}!`);
  await expect.poll(() => markdown(page)).toBe(`${original}\\!`);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => markdown(page)).toBe(original);
});

test('a cold Mermaid diagram opens its source on the first click in the full manual', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const diagram = page.locator('.cherry-embed[data-type="mermaid"]').nth(1);
  const preview = diagram.locator('.cherry-embed__preview');
  const toggle = diagram.getByRole('button', { name: '在节点内编辑源码', exact: true });
  const source = diagram.locator('.cherry-embed__source code');
  await expect(preview.locator('svg')).toHaveCount(0);
  const [diagramBox, toggleBox] = await Promise.all([diagram.boundingBox(), toggle.boundingBox()]);
  expect(diagramBox!.width).toBeGreaterThan(toggleBox!.width);
  expect(diagramBox!.height).toBeGreaterThan(toggleBox!.height);
  await toggle.click();
  await expect(source).toBeFocused();
  await expect(preview.locator('svg')).toBeVisible();
  await expect(source).toBeFocused();
  await toggle.click();
  await expect(source).toBeHidden();
});

test('Cherry media plays in the editor while its Markdown remains intact', { tag: '@smoke' }, async ({ page }) => {
  const wav = Buffer.alloc(44 + 8000, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(8000, 40);
  await page.route('**/audit.wav', (route) => route.fulfill({ contentType: 'audio/wav', body: wav }));
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const video = '!video[Clip](/assets/images/demo.mp4){poster=/images/demo-dog.png}';
  const audio = '!audio[Sample](/audit.wav)';
  const source = `${(await markdown(page)).trimEnd()}\n\nMedia audit ${video} and ${audio}\n\n\`${video}\`\n\n\\${audio}`;
  await setMarkdown(page, source);
  const paragraph = page.locator('.ProseMirror p').filter({ hasText: 'Media audit' });
  await expect(paragraph.locator('video')).toHaveAttribute('poster', '/images/demo-dog.png');
  for (const tag of ['video', 'audio']) {
    const player = paragraph.locator(tag);
    await expect(player).toHaveJSProperty('controls', true);
    await player.evaluate(async (element: HTMLMediaElement) => {
      element.muted = true;
      await element.play();
    });
    await expect.poll(() => player.evaluate((element: HTMLMediaElement) => element.currentTime)).toBeGreaterThan(0);
    await player.evaluate((element: HTMLMediaElement) => element.pause());
    await expect(player).toHaveJSProperty('paused', true);
  }
  await expect(paragraph.locator('.cherry-embed--cherry_media')).toHaveCount(2);
  await expect(page.locator('.ProseMirror code:visible').filter({ hasText: video })).toHaveCount(1);
  await expect.poll(() => markdown(page)).toBe(source);
});

for (const kind of ['audio', 'video']) {
  test(`${kind} source controls stay within their media box when the editor opens`, async ({ page }) => {
    await page.goto('/test.html');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    const media = kind === 'audio'
      ? '!audio[Sample](/audit.wav)'
      : '!video[Clip](/assets/images/demo.mp4){poster=/images/demo-dog.png}';
    const source = `${(await markdown(page)).trimEnd()}\n\n${media}\n\nAfter media`;
    await setMarkdown(page, source);
    const node = page.locator('.cherry-embed--cherry_media').last();
    const toggle = node.getByRole('button', { name: '在节点内编辑源码', exact: true });
    const code = node.locator('.cherry-embed__source code');
    const contained = async () => {
      const box = (await node.boundingBox())!;
      const button = (await toggle.boundingBox())!;
      // Native focus may scroll the top of a tall player above the viewport.
      // Its overlay must stay inside that player box without horizontal clipping.
      return button.x >= Math.max(0, box.x) && button.y >= box.y
        && button.x + button.width <= Math.min(page.viewportSize()!.width, box.x + box.width)
        && button.y + button.height <= box.y + box.height;
    };
    for (const width of [480, 1120]) {
      await page.setViewportSize({ width, height: 780 });
      await node.locator(kind).scrollIntoViewIfNeeded();
      await node.hover();
      await toggle.click();
      await expect(code).toBeFocused();
      await expect(code).toBeInViewport();
      await expect.poll(contained).toBe(true);
      await toggle.click();
      await expect(code).toBeHidden();
      await expect.poll(contained).toBe(true);
      expect(await markdown(page)).toBe(source);
    }
  });
}

for (const fixture of [
  { name: 'media', selector: '.cherry-embed--cherry_media', before: '!audio[Before](/audit.wav)', after: '!video[After](/assets/images/demo.mp4)', code: '!video[After](/assets/images/demo.mp4)', preview: 'video' },
  { name: 'HTML', selector: '.cherry-embed--cherry_html_block', before: '<div>Before source update</div>', after: '<div>After source update</div>', code: '<div>After source update</div>', preview: 'div' },
  { name: 'Mermaid', selector: '.cherry-embed[data-type="mermaid"]', before: '```mermaid\ngraph LR\n A-->B\n```', after: '```mermaid\ngraph LR\n A-->C\n```', code: 'graph LR\n A-->C', preview: 'svg' },
]) {
  test(`external writes refresh a focused ${fixture.name} source owner`, async ({ page }) => {
    await page.goto('/test.html');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    const manual = (await markdown(page)).trimEnd();
    await setMarkdown(page, `${manual}\n\n${fixture.before}\n\nAfter source node`);
    const node = page.locator(fixture.selector).last();
    await node.getByRole('button', { name: '在节点内编辑源码', exact: true }).click();
    const code = node.locator('.cherry-embed__source code');
    await expect(code).toBeFocused();
    await code.evaluate((element) => { element.dataset.acceptanceIdentity = 'retained'; });
    const next = `${manual}\n\n${fixture.after}\n\nAfter source node`;
    await setMarkdown(page, next);
    await expect(code).toHaveText(fixture.code);
    await expect(code).toHaveAttribute('data-acceptance-identity', 'retained');
    await expect(code).toBeFocused();
    await expect(node.locator('.cherry-embed__preview').locator(fixture.preview).first()).toBeVisible();
    if (fixture.name === 'HTML') await expect(node.locator('.cherry-embed__preview')).toHaveText('After source update');
    if (fixture.name === 'media') await expect(node.locator('audio')).toHaveCount(0);
    if (fixture.name === 'Mermaid')
      await expect.poll(() => node.locator('svg .nodeLabel').allTextContents()).toEqual(['A', 'C']);
    expect(await markdown(page)).toBe(next);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(fixture.code);
    expect(await markdown(page)).toBe(next);
    if (fixture.name === 'Mermaid') {
      // Keep the focus checks above, then end the native editing session.
      // Blur flushes the current source and replaces this exact preview; an old
      // valid SVG must not let the test finish while a draft render is pending.
      const previousPreview = await node.locator('.cherry-embed__preview').elementHandle();
      await page.getByText('After source node', { exact: true }).click();
      await expect.poll(() => previousPreview!.evaluate((element) => element.isConnected)).toBe(false);
      await expect.poll(() => node.locator('svg .nodeLabel').allTextContents()).toEqual(['A', 'C']);
      await expect(node.locator('[role="alert"], [data-render-error="true"]')).toHaveCount(0);
    }
  });
}

test('opening a long native source brings its focused editor into view', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 780 });
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const timeline = `:::timeline Source visibility\n${Array.from({ length: 5 }, (_, index) =>
    `:: [done] 2026-0${index + 1} Item ${index}\nBody ${index}`,
  ).join('\n')}\n:::`;
  const source = `${(await markdown(page)).trimEnd()}\n\n${timeline}\n\nAfter source visibility`;
  await setMarkdown(page, source);
  const node = page.locator('.cherry-embed--cherry_native_block').last();
  await node.getByRole('button', { name: '编辑整个区块源码', exact: true }).click();
  const code = node.locator('.cherry-embed__source code');
  await expect(code).toBeFocused();
  await expect(code).toBeInViewport();
  expect(await markdown(page)).toBe(source);
});

function chartDocument(revision: number) {
  return [
    `Revision ${revision}`,
    '',
    '| :line:{"title":"Table settings"} | Jan | Feb |',
    '| --- | --- | --- |',
    `| Demo sales | ${revision} | ${revision + 1} |`,
    '',
    '```echarts',
    `{animation:false,title:{text:"Code settings"},xAxis:{type:"category",data:["Jan","Feb"]},yAxis:{},series:[{name:"Demo sales",type:"line",data:[${revision},${revision + 1}],label:{show:true}}]}`,
    '```',
  ].join('\n');
}

test('a cold fenced chart keeps the click target below it in place', async ({ page }) => {
  let release = () => {};
  const loading = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/echarts(?:-[\w-]+)?\.js(?:\?|$)/, async (route) => {
    await loading;
    await route.continue();
  });
  try {
    await page.goto('/test.html');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    await page.addStyleTag({
      content: '[data-cherry-milkdown] { --milkdown-chart-height: 180px }',
    });
    const tail = 'After the cold fenced chart';
    const source = `${chartDocument(42).split('\n\n').at(-1)}\n\n${tail}`;
    await setMarkdown(page, source);
    const chart = page.locator('.cherry-embed--cherry_diagram');
    const paragraph = page.locator('.ProseMirror p').filter({ hasText: tail });
    await paragraph.scrollIntoViewIfNeeded();
    await expect(chart.locator('svg')).toHaveCount(0);
    const target = (await paragraph.boundingBox())!;
    release();
    await expect(chart.locator('svg')).toBeVisible();
    expect(Math.abs((await paragraph.boundingBox())!.y - target.y)).toBeLessThan(2);
    await page.mouse.click(target.x + 12, target.y + target.height / 2);
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await expect(paragraph).toHaveText(`${tail}!`);
    await expect.poll(() => markdown(page)).toBe(`${source}\\!`);
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('bursts of external writes and redraws keep the latest data and subsequent native editing', async ({
  page,
}, info) => {
  await page.goto('/test.html?chart-transform=1');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const started = Date.now();
  // Mix synchronous bursts with animation frames so both pending and mounted
  // renderer resources are replaced, rather than testing only a final parse.
  for (let batch = 0; batch < 12; batch += 1) {
    await page.evaluate(
      (documents) => {
        for (const document of documents) {
          window.milkdownEditor!.setMarkdown(document, { emit: false });
          window.dispatchEvent(new Event('cherry:export:done'));
        }
      },
      Array.from({ length: 5 }, (_, offset) => chartDocument(batch * 5 + offset + 1)),
    );
    await page.evaluate((batch) => {
      window.milkdownEditor!.setTheme(batch % 2 ? 'default' : 'dark');
      return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    }, batch);
  }
  const expected = chartDocument(60);
  await expect.poll(() => markdown(page)).toBe(expected);
  await expect(page.locator('[data-cherry-milkdown]')).toHaveCount(1);
  await expect(page.locator('.cherry-echarts-wrapper svg')).toHaveCount(2);
  const code = page.locator('.cherry-echarts-codeblock-wrapper svg');
  await expect(code.getByText('600', { exact: true }).first()).toBeVisible();
  await expect(code.getByText('610', { exact: true })).toBeVisible();
  await expect(page.locator('.cherry-table-chart--derived svg')).toContainText('Table settings');
  await expect(
    page.locator('.cherry-table-chart--derived svg').getByText('600', { exact: true }).first(),
  ).toBeVisible();

  const paragraph = page.locator('.ProseMirror > p').first();
  await paragraph.click();
  await expect(page.locator('.ProseMirror')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type(' edited');
  await expect(paragraph).toHaveText('Revision 60 edited');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => markdown(page)).toBe(expected);
  await info.attach('burst-duration-ms', {
    body: String(Date.now() - started),
    contentType: 'text/plain',
  });
});

test('destroy during pending renders removes owned controls and tolerates later global events', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await page.evaluate(
    async (source) => {
      window.milkdownEditor!.setMarkdown(source);
      await window.milkdownEditor!.destroy();
      await window.milkdownEditor!.destroy();
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event('cherry:export:done'));
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    },
    `${chartDocument(1)}\n\n\`\`\`mermaid\ngraph LR\n A-->B\n\`\`\``,
  );
  await expect(page.locator('[data-cherry-milkdown], .ProseMirror, [role="toolbar"]')).toHaveCount(0);
});

test('typing a Chrome nonbreaking space in bold text preserves the full manual source', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const manual = await markdown(page);
  const marker = '\n## 注释/说明';
  const fixture = manual.replace(marker, `\n# Space acceptance\n\n**Acceptance bold**\n${marker}`);
  await setMarkdown(page, fixture);
  const paragraph = page.locator('.ProseMirror > h1#space-acceptance + p');
  await paragraph.click({ clickCount: 3 });
  await page.keyboard.type('Acceptance');
  await page.keyboard.insertText('\u00a0');
  expect(await paragraph.textContent()).toBe('Acceptance\u00a0');
  await expect(paragraph.locator('strong')).toHaveText('Acceptance');
  const spaced = await markdown(page);
  expect(spaced).toContain('&#xA0;');
  expect(spaced.startsWith(manual.slice(0, manual.indexOf(marker)))).toBe(true);
  await page.keyboard.type('after space');
  await expect(paragraph.locator('strong')).toHaveText('Acceptance after space');
  const saved = await markdown(page);
  expect(saved).toBe(fixture.replace('Acceptance bold', 'Acceptance\u00a0after space'));
  await setMarkdown(page, saved);
  await expect(paragraph.locator('strong')).toHaveText('Acceptance after space');
  expect(await paragraph.textContent()).toBe('Acceptance\u00a0after space');
});

test('pasting a formula in the full manual preserves the untouched source and footnote layout', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const manual = await markdown(page);
  const placeholder = 'Acceptance paste placeholder';
  const source = manual.replace('\n## 注释/说明', () => `\n# Paste acceptance\n\n${placeholder}\n\n## 注释/说明`);
  await setMarkdown(page, source);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('.ProseMirror > p').filter({ hasText: placeholder }).click({ clickCount: 3 });
  const formula = 'Acceptance formula:$$\nx+1\n$$';
  await page.evaluate((value) => navigator.clipboard.writeText(value), formula);
  await page.keyboard.press('ControlOrMeta+v');
  await expect(page.locator('[data-cherry-labelled-math]').last().locator('math-field')).toBeVisible();
  await expect.poll(() => markdown(page)).toBe(source.replace(placeholder, () => formula));
});

test('typing a block formula creates an editable atom and leaves adjacent paragraphs intact', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(page, 'Before formula\n\nPlaceholder\n\nAfter formula');
  await page.locator('.ProseMirror > p').nth(1).click({ clickCount: 3 });
  await page.keyboard.type('$$ ', { delay: 30 });
  const block = page.locator('[data-cherry-math="block"]');
  const field = block.locator('math-field');
  await expect(field).toBeVisible();
  await expect
    .poll(() => field.evaluate((el) => typeof (el as HTMLElement & { getValue?: unknown }).getValue))
    .toBe('function');
  await field.locator('.ML__content').click();
  await expect(field.locator('[part="keyboard-sink"]')).toBeFocused();
  await page.keyboard.type('x+1', { delay: 30 });
  await expect.poll(() => markdown(page)).toContain('x+1');
  await expect(page.locator('.ProseMirror > p')).toHaveText(['Before formula', 'After formula']);
  const saved = await markdown(page);
  await setMarkdown(page, saved);
  await expect(field).toBeVisible();
  expect(await markdown(page)).toBe(saved);
});

test('each block formula owns its hover controls and source editor', { tag: '@smoke' }, async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(page, '# Formula controls\n\n$$\nx+1\n$$\n\nBetween formulas\n\n$$\ny+2\n$$\n\nAfter formulas');
  const blocks = page.locator('[data-cherry-math="block"]');
  for (let index = 0; index < 2; index += 1) {
    const block = blocks.nth(index);
    await block.hover();
    const controls = block.locator('.cherry-math__controls');
    await expect(controls).toHaveCSS('opacity', '1');
    const box = (await block.boundingBox())!;
    const action = block.getByRole('button', { name: '编辑块公式源码' });
    const rect = (await action.boundingBox())!;
    expect(rect.x).toBeGreaterThanOrEqual(box.x);
    expect(rect.y).toBeGreaterThanOrEqual(box.y);
    expect(rect.x + rect.width).toBeLessThanOrEqual(box.x + box.width);
    expect(rect.y + rect.height).toBeLessThanOrEqual(box.y + box.height);
    await action.click();
    await expect(block.locator('.cherry-math__source code')).toBeFocused();
    await expect(blocks.nth(1 - index).locator('.cherry-math__source')).toBeHidden();
    await action.click();
    await expect(block.locator('.cherry-math__source')).toBeHidden();
    await page.locator('.ProseMirror h1').click();
    await expect(controls).toHaveCSS('opacity', '0');
  }
});

test('label-prefixed formulas render through the shared MathLive editor and retain editable labels', async ({
  page,
}) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const original = 'Before formula\n\n**Formula**:$$\nx+1\n$$\n\nAfter formula';
  await setMarkdown(page, original);
  const wrapper = page.locator('[data-cherry-labelled-math]');
  const label = wrapper.locator(':scope > p');
  const field = wrapper.locator('math-field');
  await expect(label.locator('strong')).toHaveText('Formula');
  await field.scrollIntoViewIfNeeded();
  await expect
    .poll(() => field.evaluate((el) => typeof (el as HTMLElement & { getValue?: unknown }).getValue))
    .toBe('function');
  await field.locator('.ML__content').click();
  await expect(field.locator('[part="keyboard-sink"]')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('x+2', { delay: 30 });
  await expect.poll(() => markdown(page)).toContain('x+2');
  await label.click({ clickCount: 3 });
  await page.keyboard.type('Updated formula:');
  await expect(label).toHaveText('Updated formula:');
  await expect(wrapper.locator('[data-cherry-math="block"]')).toHaveCount(1);
  const saved = await markdown(page);
  expect(saved).toContain('x+2');
  expect(saved.startsWith('Before formula\n\n')).toBe(true);
  expect(saved.endsWith('\n\nAfter formula')).toBe(true);
  await setMarkdown(page, saved);
  await expect(label).toHaveText('Updated formula:');
  await expect(field).toBeVisible();
  expect(await markdown(page)).toBe(saved);
});

test('native rich clipboard preserves combined marks and keeps Ruby annotation separate', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(page, '**!!!yellow !!red Accent!!!!!**\n\n{字|zi}');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const paragraphs = page.locator('.ProseMirror > p');
  for (const index of [0, 1]) {
    await paragraphs.nth(index).click({ clickCount: 3 });
    await page.keyboard.press('ControlOrMeta+c');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(index === 0 ? 'Accent' : '字');
    await page.keyboard.press('ControlOrMeta+v');
    if (index === 0) {
      await expect(paragraphs.first().locator('strong')).toHaveText('Accent');
      await expect(paragraphs.first().locator('[data-cherry-mark="cherry_color"]')).toHaveCSS(
        'color',
        'rgb(255, 0, 0)',
      );
      await expect(paragraphs.first().locator('[data-cherry-mark="cherry_background_color"]')).toHaveCSS(
        'background-color',
        'rgb(255, 255, 0)',
      );
    } else {
      await expect(paragraphs.nth(1).locator('ruby > span')).toHaveText('字');
      await expect(paragraphs.nth(1).locator('ruby > rt')).toHaveText('zi');
    }
  }
});

test('typed links and emoji convert at input boundaries and remain literal inside code', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(page, 'placeholder');
  const paragraph = page.locator('.ProseMirror > p').first();
  await paragraph.click({ clickCount: 3 });
  await page.keyboard.type('https://example.com/path?a=1&b=2, ');
  await expect(paragraph.locator('a')).toHaveAttribute('href', 'https://example.com/path?a=1&b=2');
  await expect(paragraph).toContainText(',');
  await paragraph.click({ clickCount: 3 });
  await page.keyboard.type(':smile:');
  await expect(paragraph.locator('.cherry-embed--cherry_emoji')).toHaveCount(1);
  const saved = await markdown(page);
  await setMarkdown(page, saved);
  await expect(paragraph.locator('.cherry-embed--cherry_emoji')).toHaveCount(1);

  await setMarkdown(page, '`literal`');
  const code = paragraph.locator('code');
  await code.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' https://example.com/path :smile:');
  await expect(code).toHaveText('literal https://example.com/path :smile:');
  await expect(paragraph.locator('a, .cherry-embed--cherry_emoji')).toHaveCount(0);
  const literal = await markdown(page);
  await setMarkdown(page, literal);
  await expect(code).toHaveText('literal https://example.com/path :smile:');
  expect(await markdown(page)).toBe(literal);
});

test('duplicate heading anchors follow native editing, rich paste and undo', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(page, '# Same\n\n# Same\n\nTail');
  const headings = page.locator('.ProseMirror > h1');
  const ids = () => headings.evaluateAll((nodes) => nodes.map((node) => node.id));
  await expect.poll(ids).toEqual(['same', 'same-#2']);
  await page.locator('.ProseMirror > p').click({ clickCount: 3 });
  await page.keyboard.type('# Same');
  await expect.poll(ids).toEqual(['same', 'same-#2', 'same-#3']);
  await page.waitForTimeout(550);
  await headings.nth(1).click({ clickCount: 3 });
  await page.keyboard.type('Edited');
  await expect.poll(ids).toEqual(['same', 'edited', 'same-#2']);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.waitForTimeout(550);
  await headings.first().click({ clickCount: 3 });
  await page.keyboard.press('ControlOrMeta+c');
  await headings.nth(1).click({ clickCount: 3 });
  await page.keyboard.press('ControlOrMeta+v');
  await expect.poll(ids).toEqual(['same', 'same-#2', 'same-#3']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(ids).toEqual(['same', 'edited', 'same-#2']);
  const saved = await markdown(page);
  await setMarkdown(page, saved);
  await expect.poll(ids).toEqual(['same', 'edited', 'same-#2']);
  expect(await markdown(page)).toBe(saved);
});
