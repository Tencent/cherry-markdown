import { expect, markdown, setMarkdown, test } from './fixtures';

const cases = [
  { name: 'document properties', selector: '.cherry-source-node--cherry_frontmatter .cherry-source-node__source', toggle: '.cherry-source-node--cherry_frontmatter button', before: '---\ntitle: Before\n---', after: '---\ntitle: Remote\n---', value: '---\ntitle: Remote\n---', prepend: true },
  { name: 'formula source', selector: '.cherry-math__source code', toggle: '.cherry-math--block .cherry-embed__controls button', before: '$$\nx+1\n$$', after: '$$\nx+2\n$$', value: 'x+2' },
  { name: 'panel title', selector: '.cherry-compound__title', before: '::: warning Before\nBody\n:::', after: '::: warning Remote\nBody\n:::', value: 'Remote' },
  { name: 'disclosure title', selector: '.cherry-compound-item__label', before: '+++ Before\nBody\n+++', after: '+++ Remote\nBody\n+++', value: 'Remote' },
];

for (const fixture of cases) {
  test(`focused ${fixture.name} accepts model updates without replaying its old draft on blur`, { tag: '@smoke' }, async ({ page }) => {
    await page.goto('/test.html');
    await page.waitForFunction(() => Boolean(window.milkdownEditor));
    const manual = (await markdown(page)).trimEnd();
    const documentFor = (value: string) => fixture.prepend
      ? `${value}\n\n${manual}\n\nAfter ownership`
      : `${manual}\n\n${value}\n\nAfter ownership`;
    await setMarkdown(page, documentFor(fixture.before));
    if (fixture.toggle) await page.locator(fixture.toggle).last().click();
    const input = page.locator(fixture.selector).last();
    await input.click();
    await expect(input).toBeFocused();
    await input.evaluate((element) => { (element as HTMLElement).dataset.acceptanceOwner = 'retained'; });
    const incoming = documentFor(fixture.after);
    await setMarkdown(page, incoming);
    const value = () => input.evaluate((element) => element instanceof HTMLInputElement ? element.value : element.textContent);
    await expect.poll(value).toBe(fixture.value);
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('data-acceptance-owner', 'retained');
    expect(await markdown(page)).toBe(incoming);
    await page.getByText('After ownership', { exact: true }).click();
    expect(await markdown(page)).toBe(incoming);
    expect(await value()).toBe(fixture.value);
  });
}
