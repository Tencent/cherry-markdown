// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { renderResult } from '@/adapters/cherry/renderResult';

it('renders heading levels and preserves Cherry code highlighting without active content', () => {
  const root = document.createElement('div');
  root.innerHTML = renderResult(
    '# Heading\n\n## Section\n\n```js\nconst n = 42;\n```\n\n![image](https://example.test) [link](https://example.test) <img src="x" onerror="bad()">',
  );
  expect(root.querySelector('h1')?.textContent).toBe('Heading');
  expect(root.querySelector('h2')?.textContent).toBe('Section');
  expect(root.querySelector('[data-type="codeBlock"] .token.keyword')?.textContent).toBe('const');
  expect(root.querySelector('img,script,[src],[href],[onerror]')).toBeNull();
});
