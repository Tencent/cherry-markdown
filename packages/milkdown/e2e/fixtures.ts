import { test as base, expect, type Locator, type Page } from '@playwright/test';

export const beijingMap = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: '北京市' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [116, 39],
            [117, 39],
            [117, 40],
            [116, 40],
            [116, 39],
          ],
        ],
      },
    },
  ],
};

/** Create one isolated editor with its authored initial value through the public entry. */
export async function openEditor(page: Page, value?: string, query = '') {
  const params = new URLSearchParams(query);
  if (value !== undefined) params.set('value', value);
  await page.goto(`/test.html?${params}`);
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
}

export async function markdown(page: Page) {
  return page.evaluate(() => window.milkdownEditor!.getMarkdown());
}

export async function setMarkdown(page: Page, value: string) {
  await page.evaluate((value) => window.milkdownEditor!.setMarkdown(value), value);
}

/** Keep table edits on the real pointer/keyboard path, not fill()'s DOM-only range. */
export async function replaceTableCell(
  page: Page,
  paragraph: Locator,
  value: string,
  position?: { x: number; y: number },
) {
  // ProseMirror tables use triple-click for CellSelection, not a DOM text range.
  await paragraph.click({ clickCount: 3, position });
  await expect(paragraph.locator('..')).toHaveClass(/selectedCell/);
  await expect(page.locator('.ProseMirror .selectedCell')).toHaveCount(1);
  if (value) await page.keyboard.type(value);
  else await page.keyboard.press('Backspace');
  await expect(paragraph).toHaveText(value);
}

/** All interaction and visual tests share the same runtime-error gate. */
export const test = base.extend<{ runtimeErrors: string[] }>({
  runtimeErrors: [
    async ({ page, browser }, use, info) => {
      const errors: string[] = [];
      // The manual contains live map URLs. Serve a fixed map so unrelated editing tests can run offline.
      await page.route(/^https:\/\/geo\.datav\.aliyun\.com\/areas_v3\/bound\/(?:100000|110000)_full\.json$/, (route) =>
        route.fulfill({ json: beijingMap }),
      );
      page.on('pageerror', (error) => errors.push(String(error)));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use(errors);
      await info.attach('browser-version', { body: browser.version(), contentType: 'text/plain' });
      const renderErrors = await page
        .locator('[role="alert"]:visible, [data-render-error="true"]:visible')
        .allTextContents();
      await info.attach('runtime-errors', { body: JSON.stringify(errors), contentType: 'application/json' });
      await info.attach('renderer-errors', { body: JSON.stringify(renderErrors), contentType: 'application/json' });
      const finalMarkdown = await page.evaluate(() => window.milkdownEditor?.getMarkdown()).catch(() => undefined);
      if (finalMarkdown) await info.attach('final-markdown', { body: finalMarkdown, contentType: 'text/markdown' });
      expect(errors).toEqual([]);
      expect(renderErrors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
