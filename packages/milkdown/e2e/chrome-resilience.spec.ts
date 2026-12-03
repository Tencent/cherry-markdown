import { test as networkTest } from '@playwright/test';
import { expect, markdown, setMarkdown, test } from './fixtures';

networkTest('the production demo can retry a failed editor script download', async ({ page }) => {
  const appChunk = /\/assets\/App-[^/]+\.js$/;
  await page.route(appChunk, (route) => route.abort(), { times: 1 });
  await page.goto('/');
  await expect(page.getByRole('alert')).toHaveText('Milkdown 编辑器加载失败。');
  await page.getByRole('button', { name: '重新加载' }).click();
  await expect(page.locator('.ProseMirror')).toBeVisible();
});

test('typing after the full manual preserves the source before the final paragraph', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const tail = 'Last paragraph after the manual';
  const original = `${(await markdown(page)).trimEnd()}\n\n${tail}`;
  await setMarkdown(page, original);
  await page.locator('.ProseMirror p').filter({ hasText: tail }).click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect.poll(() => markdown(page)).toBe(`${original}!`);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => markdown(page)).toBe(original);
});

test('a cold Mermaid diagram opens its source on the first click in the full manual', async ({ page }) => {
  await page.goto('/');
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

test('Cherry media plays in the editor while its Markdown remains intact', async ({ page }) => {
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
  await page.goto('/');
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
    await page.goto('/');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    await page.addStyleTag({ content: '[data-cherry-milkdown] { --milkdown-chart-height: 180px }' });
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
    await expect.poll(() => markdown(page)).toBe(`${source}!`);
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('bursts of external writes and redraws keep the latest data and subsequent native editing', async ({ page }, info) => {
  await page.goto('/?chart-transform=1');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  const started = Date.now();
  // Mix synchronous bursts with animation frames so both pending and mounted
  // renderer resources are replaced, rather than testing only a final parse.
  for (let batch = 0; batch < 12; batch += 1) {
    await page.evaluate((documents) => {
      for (const document of documents) {
        window.milkdownEditor!.setMarkdown(document, { emit: false });
        window.dispatchEvent(new Event('cherry:export:done'));
      }
    }, Array.from({ length: 5 }, (_, offset) => chartDocument(batch * 5 + offset + 1)));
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
  await expect(page.locator('.cherry-table-chart--derived svg').getByText('600', { exact: true }).first()).toBeVisible();

  const paragraph = page.locator('.ProseMirror > p').first();
  await paragraph.click();
  await expect(page.locator('.ProseMirror')).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.type(' edited');
  await expect(paragraph).toHaveText('Revision 60 edited');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => markdown(page)).toBe(expected);
  await info.attach('burst-duration-ms', { body: String(Date.now() - started), contentType: 'text/plain' });
});

test('destroy during pending renders removes owned controls and tolerates later global events', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await page.evaluate(async (source) => {
    window.milkdownEditor!.setMarkdown(source);
    await window.milkdownEditor!.destroy();
    await window.milkdownEditor!.destroy();
    window.dispatchEvent(new Event('resize'));
    window.dispatchEvent(new Event('cherry:export:done'));
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  }, `${chartDocument(1)}\n\n\`\`\`mermaid\ngraph LR\n A-->B\n\`\`\``);
  await expect(page.locator('[data-cherry-milkdown], .ProseMirror, [role="toolbar"]')).toHaveCount(0);
});
