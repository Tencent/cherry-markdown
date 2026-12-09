import { expect, markdown, replaceTableCell, setMarkdown, test } from './fixtures';

test.beforeEach(async ({ page }) => {
  await page.goto('/test.html?value=');
  await page.waitForFunction(() => Boolean(window.milkdownEditor));
});

for (const chart of [false, true]) {
  const kind = chart ? 'chart table' : 'ordinary table';
  const value = `| ${chart ? ':line:{"title":"Editing"}' : 'Series'} | Jan | Feb |\n| --- | --- | --- |\n| Sales revenue | 1 | 2 |\n| Costs | 8 | 9 |`;

  test(`${kind}: authored controls own their pointer events even when roles match the table UI`, async ({ page }) => {
    const fixture = value.replace('Sales revenue', '<span>Consumer interactive content with its own drag handle</span>');
    await setMarkdown(page, fixture);
    const control = page.locator('.milkdown-table-block td span').filter({ hasText: 'Consumer interactive content' }).first();
    await expect(control).toBeVisible();
    await control.evaluate((element: HTMLElement) => {
      element.tabIndex = 0;
      element.dataset.role = 'col-drag-handle';
      element.dataset.captures = '0';
      element.addEventListener('gotpointercapture', () => {
        element.dataset.captures = String(Number(element.dataset.captures) + 1);
      });
    });
    // Click a real exposed part of consumer content, outside its HTML source button.
    const point = await control.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const root = element.getRootNode() as ShadowRoot;
      for (const fy of [0.75, 0.5, 0.25]) {
        for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
          const x = rect.x + rect.width * fx;
          const y = rect.y + rect.height * fy;
          if (element.contains(root.elementFromPoint(x, y))) return { x, y };
        }
      }
      return null;
    });
    expect(point).not.toBeNull();
    await page.mouse.click(point!.x, point!.y);
    await expect(control).toHaveAttribute('data-captures', '0');
    expect(await markdown(page)).toBe(fixture);
  });

  test(`${kind}: document changes invalidate hover controls while retaining the scroll viewport`, async ({ page }) => {
    const fixture = value.replace('Sales revenue', '<span class="handle button-group add-button">Sales revenue</span>');
    await setMarkdown(page, fixture);
    await page.addStyleTag({ content: '#markdown { width: 260px; max-width: none; }' });
    if (chart) await expect(page.locator('.cherry-table-chart svg')).toBeVisible();
    const table = page.locator('.milkdown-table-block').first();
    const viewport = table.locator(':scope > div');
    await viewport.evaluate((element) => { element.dataset.acceptanceViewport = 'retained'; });
    await viewport.hover();
    await page.mouse.wheel(600, 0);
    await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    const columnGuide = table.locator('[data-role="y-line-drag-handle"]');
    const rowGuide = table.locator('[data-role="x-line-drag-handle"]');
    const foreignControl = table.locator('td .handle');
    await expect(foreignControl).toBeVisible();
    await expect(foreignControl).toHaveCSS('position', 'static');
    // Consumer renderers can attach transient state after the sanitized HTML is mounted.
    await foreignControl.evaluate((element: HTMLElement) => {
      element.dataset.acceptanceOwner = 'consumer';
      element.style.left = '7px';
    });
    await expect(foreignControl).toHaveCSS('left', '7px');
    const noStaleControls = async () => {
      await expect(table.locator('[data-cherry-table-control]:visible')).toHaveCount(0);
      await expect(foreignControl).toBeVisible();
      await expect(foreignControl).toHaveCSS('position', 'static');
      await expect(foreignControl).toHaveAttribute('data-acceptance-owner', 'consumer');
      await expect(foreignControl).toHaveCSS('left', '7px');
      await expect(viewport).toHaveAttribute('data-acceptance-viewport', 'retained');
      await expect.poll(() => viewport.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    };
    const hoverColumnBoundary = async () => {
      await viewport.hover();
      await page.mouse.wheel(600, 0);
      const cell = table.locator('th').last();
      const rect = (await cell.boundingBox())!;
      await cell.hover({ position: { x: rect.width - 3, y: rect.height / 2 } });
      await expect(columnGuide).toBeVisible();
      await expect.poll(async () => {
        const guide = (await columnGuide.boundingBox())!;
        const anchor = (await cell.boundingBox())!;
        return Math.abs(guide.x + guide.width / 2 - anchor.x - anchor.width);
      }).toBeLessThan(1);
    };
    await hoverColumnBoundary();
    await columnGuide.getByRole('button').click();
    await expect(table.locator('th')).toHaveCount(4);
    await noStaleControls();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(table.locator('th')).toHaveCount(3);
    await noStaleControls();
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(table.locator('th')).toHaveCount(4);
    await noStaleControls();
    await hoverColumnBoundary();
    await setMarkdown(page, fixture.replace('| Costs | 8 | 9 |', '| Costs | 88 | 9 |'));
    await expect(table.locator('th')).toHaveCount(3);
    await noStaleControls();
    const lastCell = table.locator('td').last();
    const rect = (await lastCell.boundingBox())!;
    await lastCell.hover({ position: { x: rect.width / 2, y: rect.height - 3 } });
    await expect(rowGuide).toBeVisible();
    await expect.poll(async () => {
      const guide = (await rowGuide.boundingBox())!;
      const anchor = (await lastCell.boundingBox())!;
      return Math.abs(guide.y + guide.height / 2 - anchor.y - anchor.height);
    }).toBeLessThan(1);
    const guide = (await rowGuide.boundingBox())!;
    expect(guide.y).toBeGreaterThanOrEqual(0);
    expect(guide.y + guide.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    await rowGuide.getByRole('button').click();
    await expect(table.locator('tr')).toHaveCount(4);
    await noStaleControls();
  });

  test(`${kind}: repeated pointer edits, deletion and undo stay in their own cells`, { tag: '@smoke' }, async ({ page }) => {
    await setMarkdown(page, value);
    const table = page.locator('.milkdown-table-block').first();
    const cells = table.locator('td p');
    if (chart) await expect(page.locator('.cherry-table-chart svg')).toBeVisible();
    const geometry = await table.boundingBox();
    for (let round = 0; round < 4; round += 1) {
      const label = `Revenue ${round}`;
      const first = String(31 + round);
      const second = String(47 + round);
      const expected = [label, first, second, 'Costs', '8', '9'];
      await replaceTableCell(page, cells.nth(0), label);
      await replaceTableCell(page, cells.nth(1), first);
      await replaceTableCell(page, cells.nth(2), second);
      await expect(cells).toHaveText(expected);

      await replaceTableCell(page, cells.nth(1), '');
      await expect(cells).toHaveText([label, '', second, 'Costs', '8', '9']);
      await page.keyboard.press('ControlOrMeta+z');
      await expect(cells).toHaveText(expected);
      await page.keyboard.press('ControlOrMeta+Shift+z');
      await expect(cells).toHaveText([label, '', second, 'Costs', '8', '9']);
      await page.keyboard.press('ControlOrMeta+z');
      await expect(cells).toHaveText(expected);

      if (chart) {
        await expect
          .poll(() => page.locator('.cherry-table-chart .cherry-echarts-wrapper').getAttribute('data-table-data'))
          .toContain(JSON.stringify([label, first, second]));
      }
      expect((await table.boundingBox())!.x).toBeCloseTo(geometry!.x, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
        await page.evaluate(() => document.documentElement.clientWidth),
      );
    }
  });

  test(`${kind}: Tab and Shift+Tab select the next cell rather than the old label`, async ({ page }) => {
    await setMarkdown(page, value);
    const cells = page.locator('.milkdown-table-block').first().locator('td p');
    await cells.nth(0).click({ clickCount: 3 });
    await page.keyboard.press('Tab');
    await page.keyboard.type('53');
    await expect(cells).toHaveText(['Sales revenue', '53', '2', 'Costs', '8', '9']);
    await page.keyboard.press('Tab');
    await page.keyboard.type('64');
    await expect(cells).toHaveText(['Sales revenue', '53', '64', 'Costs', '8', '9']);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.type('75');
    await expect(cells).toHaveText(['Sales revenue', '75', '64', 'Costs', '8', '9']);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(cells).toHaveText(['Sales revenue', '53', '64', 'Costs', '8', '9']);
  });

  test(`${kind}: single clicks insert and delete at the clicked caret after repeated cell switches`, async ({
    page,
  }) => {
    await setMarkdown(page, value);
    const cells = page.locator('.milkdown-table-block').first().locator('td p');
    for (let round = 0; round < 3; round += 1) {
      for (const index of [1, 2]) {
        // Click the visible glyph, not the table-border insertion affordance.
        // The range is read only for geometry; selection uses native events.
        await cells.nth(index).scrollIntoViewIfNeeded();
        const point = await cells.nth(index).evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          const rect = range.getBoundingClientRect();
          return { x: rect.right - 1, y: rect.y + rect.height / 2 };
        });
        await page.mouse.click(point.x, point.y);
        await page.keyboard.type('7');
        await expect(cells).toHaveText([
          'Sales revenue',
          index === 1 ? '17' : '1',
          index === 2 ? '27' : '2',
          'Costs',
          '8',
          '9',
        ]);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(cells).toHaveText(['Sales revenue', '1', '2', 'Costs', '8', '9']);
        await page.keyboard.press('ControlOrMeta+Shift+z');
        await expect(cells.nth(index)).toHaveText(index === 1 ? '17' : '27');
        await page.keyboard.press('Backspace');
        await expect(cells).toHaveText(['Sales revenue', '1', '2', 'Costs', '8', '9']);
      }
    }
  });

  test(`${kind}: formatting and refocusing another cell preserve its content boundary`, async ({ page }) => {
    await setMarkdown(page, value);
    const cells = page.locator('.milkdown-table-block').first().locator('td p');
    await cells.nth(0).dblclick({ position: { x: 6, y: 10 }, delay: 80 });
    await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('Sales');
    const bubble = page.getByRole('toolbar', { name: '文本格式' });
    await expect(bubble).toBeVisible();
    await bubble.getByRole('button', { name: '加粗', exact: true }).click();
    await expect(cells.nth(0).locator('strong')).toHaveText('Sales');
    await replaceTableCell(page, cells.nth(2), '86');
    await expect(cells).toHaveText(['Sales revenue', '1', '86', 'Costs', '8', '9']);
    expect(await markdown(page)).toContain('**Sales** revenue');
    await expect(cells.nth(1).locator('strong')).toHaveCount(0);
    await expect(cells.nth(2).locator('strong')).toHaveCount(0);
    await expect(bubble).toBeHidden();
  });
}

test('an incomplete chart descriptor keeps its preview only until leaving that header or an external write', async ({
  page,
}) => {
  const value = '| :line:{"title":"Draft"} | Jan |\n| --- | --- |\n| Sales | 1 |';
  for (const boundary of ['cell', 'blur', 'external']) {
    await setMarkdown(page, value);
    const chart = page.locator('.cherry-table-chart');
    const descriptor = page.locator('.milkdown-table-block th p').first();
    await expect(chart.locator('svg')).toBeVisible();
    // Leave the column menu from the last edit and click inside the header text.
    await page.mouse.move(0, 0);
    await replaceTableCell(page, descriptor, ':bar:{', { x: 4, y: 4 });
    await expect(chart.locator('svg')).toBeVisible();
    expect(await markdown(page)).toContain(':bar:{');
    if (boundary === 'cell') {
      await page.locator('.milkdown-table-block td p').first().click();
    } else if (boundary === 'blur') {
      await page.evaluate(() =>
        (document.querySelector('[data-cherry-milkdown]')?.shadowRoot?.activeElement as HTMLElement | null)?.blur(),
      );
    } else {
      await setMarkdown(page, value.replace(':line:{"title":"Draft"}', 'Series'));
    }
    await expect(chart).toHaveCount(0);
    await expect(page.locator('.milkdown-table-block')).toBeVisible();
  }
});

test('lazy chart loading cannot move the focused table cell before its next keystroke', async ({ page }, info) => {
  let release = () => {};
  const loading = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route(/\/echarts(?:-[\w-]+)?\.js(?:\?|$)/, async (route) => {
    requests += 1;
    await loading;
    await route.continue();
  });
  try {
    await page.reload();
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    await expect.poll(() => requests).toBeGreaterThan(0);
    await setMarkdown(page, '| :line:{"title":"Lazy"} | Jan |\n| --- | --- |\n| Sales revenue | 1 |');
    const chart = page.locator('.cherry-table-chart');
    const paragraph = page.locator('.milkdown-table-block td p').first();
    await expect(chart.locator('> .cherry-table-chart__preview')).toBeVisible();
    await expect(chart.locator('svg')).toHaveCount(0);
    const before = await paragraph.boundingBox();
    const point = await paragraph.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const rect = range.getBoundingClientRect();
      return { x: rect.right - 1, y: rect.y + rect.height / 2 };
    });
    await page.mouse.click(point.x, point.y);
    release();
    await expect(chart.locator('svg')).toBeVisible();
    const after = await paragraph.boundingBox();
    await info.attach('lazy-chart-cell-geometry', {
      body: JSON.stringify({ before, after }),
      contentType: 'application/json',
    });
    expect(Math.abs(after!.y - before!.y)).toBeLessThan(2);
    await page.keyboard.type(' edited');
    await expect(paragraph).toHaveText('Sales revenue edited');
    await expect(page.locator('.milkdown-table-block td p').nth(1)).toHaveText('1');
  } finally {
    release();
    await page.unrouteAll({ behavior: 'wait' });
  }
});

test('explicit header alignment remains distinct from the native default through menu edits and reload', async ({
  page,
}) => {
  await setMarkdown(page, '| Default | Target | Other |\n| --- | --- | --- |\n| A | B | C |');
  const table = page.locator('.milkdown-table-block').first();
  const headers = table.locator('table.children th');
  await expect(headers.first()).toHaveCSS('text-align', 'center');
  expect(await headers.first().evaluate((element) => (element as HTMLElement).style.textAlign)).toBe('');
  for (const [index, alignment] of ['left', 'center', 'right'].entries()) {
    await headers.nth(1).hover();
    const handle = table.locator('[data-role="col-drag-handle"]');
    await expect(handle).toHaveAttribute('data-show', 'true');
    await handle.click();
    await expect(handle.locator('.button-group')).toHaveAttribute('data-show', 'true');
    await handle.getByRole('button').nth(index).click();
    await expect(headers.nth(1)).toHaveCSS('text-align', alignment);
    await expect(table.locator('td').nth(1)).toHaveCSS('text-align', alignment);
    await expect(headers.first()).toHaveCSS('text-align', 'center');
    expect(await headers.first().evaluate((element) => (element as HTMLElement).style.textAlign)).toBe('');
    const saved = await markdown(page);
    await setMarkdown(page, saved);
    await expect(headers.nth(1)).toHaveCSS('text-align', alignment);
    expect(await markdown(page)).toBe(saved);
  }
});

for (const axis of ['row', 'column'] as const) {
  test(`${axis} drag preview preserves grid geometry and commits an undoable reorder`, async ({ page }) => {
    const original = '| Series | Jan | Feb |\n| --- | --- | --- |\n| Alpha | 1 | 2 |\n| Beta | 8 | 9 |';
    await setMarkdown(page, original);
    const block = page.locator('.milkdown-table-block').first();
    const grid = block.locator('table.children');
    const cells = grid.locator('td p');
    const origin = axis === 'row' ? cells.first() : grid.locator('th').first();
    await origin.hover();
    const handle = block.locator(`[data-role="${axis === 'row' ? 'row' : 'col'}-drag-handle"]`);
    await expect(handle).toHaveAttribute('data-show', 'true');
    const target = axis === 'row' ? grid.locator('tr').last().locator('td').first() : grid.locator('th').last();
    const before = (await grid.boundingBox())!;
    const start = (await handle.boundingBox())!;
    const end = (await target.boundingBox())!;
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      axis === 'row' ? end.x + end.width / 2 : end.x + end.width - 4,
      axis === 'row' ? end.y + end.height - 4 : end.y + end.height / 2,
      { steps: 12 },
    );
    await expect(block.locator('.drag-preview')).toHaveAttribute('data-show', 'true');
    const during = (await grid.boundingBox())!;
    expect(during.y).toBeCloseTo(before.y, 1);
    expect(during.height).toBeCloseTo(before.height, 1);
    await page.mouse.up();
    const expected = axis === 'row' ? ['Beta', '8', '9', 'Alpha', '1', '2'] : ['1', '2', 'Alpha', '8', '9', 'Beta'];
    await expect(cells).toHaveText(expected);
    await expect(block.locator('.drag-preview')).toHaveAttribute('data-show', 'false');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(cells).toHaveText(['Alpha', '1', '2', 'Beta', '8', '9']);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(cells).toHaveText(expected);
    const saved = await markdown(page);
    await setMarkdown(page, saved);
    await expect(cells).toHaveText(expected);
    expect(await markdown(page)).toBe(saved);
  });
}

for (const destination of ['header', 'outside'] as const) {
  test(`row drag to ${destination} preserves the header and neighboring content`, async ({ page }) => {
    const original =
      'Before table\n\n| Series | Jan | Feb |\n| --- | --- | --- |\n| Alpha | 1 | 2 |\n| Beta | 8 | 9 |\n\nAfter table';
    await setMarkdown(page, original);
    const block = page.locator('.milkdown-table-block').first();
    const grid = block.locator('table.children');
    await grid
      .locator('td p')
      .nth(destination === 'header' ? 3 : 0)
      .hover();
    const handle = block.locator('[data-role="row-drag-handle"]');
    await expect(handle).toHaveAttribute('data-show', 'true');
    const start = (await handle.boundingBox())!;
    const target = destination === 'header' ? grid.locator('th').first() : page.locator('.ProseMirror > p').last();
    const end = (await target.boundingBox())!;
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
    await expect(block.locator('.drag-preview')).toHaveAttribute('data-show', 'true');
    await page.mouse.up();
    await expect(grid.locator('th')).toHaveText(['Series', 'Jan', 'Feb']);
    await expect(grid.locator('td p')).toHaveText(
      destination === 'header' ? ['Beta', '8', '9', 'Alpha', '1', '2'] : ['Alpha', '1', '2', 'Beta', '8', '9'],
    );
    await expect(page.locator('.ProseMirror > p').first()).toHaveText('Before table');
    await expect(page.locator('.ProseMirror > p').last()).toHaveText('After table');
  });
}
