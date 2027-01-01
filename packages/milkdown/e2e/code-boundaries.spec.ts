import { test, expect, markdown, openEditor, setMarkdown } from './fixtures';

test('reference links keep document context across native blocks and code examples', async ({ page }) => {
  await page.goto('/test.html');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
  await setMarkdown(
    page,
    '[ref]: https://example.com/real\n\n[[toc]]\n\n[link][ref]\n\n```text\n[ref]: https://example.com/code\n```',
  );
  const link = page.locator('.ProseMirror a').filter({ hasText: 'link' });
  await expect(link).toHaveAttribute('href', 'https://example.com/real');
  await setMarkdown(page, await markdown(page));
  await expect(link).toHaveAttribute('href', 'https://example.com/real');
});

for (const [label, source] of [
  ['indented', '    [[toc]]'],
  ['unclosed', '```text\n[[toc]]'],
  ['longer closer', '```text\n[[toc]]\n````'],
]) {
  test(`literal ${label} code survives native editing and reload`, async ({ page }) => {
    await page.goto('/test.html');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    await setMarkdown(page, source);
    const code = page.locator('.ProseMirror pre code').first();
    await expect(code).toHaveText('[[toc]]');
    await code.click();
    await page.keyboard.press('End');
    await page.keyboard.type(' literal');
    await expect(code).toHaveText('[[toc]] literal');
    const saved = await markdown(page);
    await setMarkdown(page, saved);
    await expect(code).toHaveText('[[toc]] literal');
  });
}

test('private Prism leaves host grammars intact while highlighting aliases', async ({ page }) => {
  await page.addInitScript(() => {
    const host = { languages: { custom: {} } };
    Object.assign(window, { Prism: host, originalPrism: host });
  });
  await openEditor(page, '~~~golang\npackage demo\n~~~');
  await expect(page.locator('code.language-go .token.keyword')).toHaveText('package');
  expect(await page.evaluate(() => Reflect.get(window, 'Prism') === Reflect.get(window, 'originalPrism'))).toBe(true);
  expect(await page.evaluate(() => Object.keys(Reflect.get(window, 'Prism').languages))).toEqual(['custom']);
});

test('typing a C++ fence uses the same grammar as importing it', async ({ page }) => {
  await openEditor(page, '');
  await page.locator('.ProseMirror').click();
  await page.keyboard.type('```c++ namespace demo');
  await expect(page.locator('code.language-cpp .token.keyword')).toHaveText('namespace');
  expect(await page.evaluate(() => 'Prism' in window)).toBe(false);
});

test('fallback highlighting keeps the original fence language and explicit plain text', async ({ page }) => {
  const source = ['', 'unknown-language', 'text'].map((lang) => '~~~' + lang + '\nconst x = 1;\n~~~').join('\n\n');
  await openEditor(page, source);
  const blocks = page.locator('.cherry-milkdown-code-block');
  for (const [index, lang] of ['', 'unknown-language', 'text'].entries()) {
    const block = blocks.nth(index);
    await expect(block).toHaveAttribute('data-lang', lang);
    await expect(block.locator('select')).toHaveValue(lang);
    const grammar = lang === 'text' ? 'text' : 'javascript';
    await expect(block.locator(`pre.language-${grammar} > code.language-${grammar}`)).toHaveText('const x = 1;');
    await expect(block.locator('.token.keyword')).toHaveCount(lang === 'text' ? 0 : 1);
  }
  expect(await markdown(page)).toBe(source);
});
