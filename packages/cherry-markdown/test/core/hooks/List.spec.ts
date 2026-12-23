import List from '../../../src/core/hooks/List';
import { hashHex } from '../../../src/utils/hash';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

interface ListConfig {
  indentSpace?: number;
  listNested?: boolean;
}

const sentenceMake = (text: string) => ({ html: text });

function createList(config?: ListConfig) {
  const hook = new List({ config });
  Object.defineProperty(hook, '$engine', {
    value: { hash: (text: string) => hashHex(text) },
  });
  return hook;
}

function renderList(markdown: string, config?: ListConfig) {
  const hook = createList(config);
  return hook.restoreCache(hook.makeHtml(markdown, sentenceMake));
}

const cases: string[] = [];
cases[0] = `
- 1
- 2
  - 2.1
  - 2.2
- 3
  + 3.1
- 4
  * 4.2
`;

cases[1] = `
- 1
  - 2
       - 2.1
    - 2.2
 - 3
          + 3.1
 - 4
* 4.2
`;

cases[2] = `
- 1
1. test

- 1.1
   - 1.1.2
       - blank
  - 1.2
 - 2
          + blank
      - 2.1
	* 2.2
 1. test
   2. 2
`;

cases[3] = `
1. test
	2. test
1. test
   一. test
   1. test
   
   
   a. test
- test
`;

cases[4] = `
- [ ] checklist 1
- test
  - [x] checklist 2
 - [ ] checklist 3
 - test
      - [ ] checklist 4
`;

describe('core/hooks/list', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  it('list hook', () => {
    const listHook = createList({ indentSpace: 2 });

    cases.forEach((item) => {
      listHook.makeHtml(item, sentenceMake);
      expect(listHook.cache.get(listHook.sign)?.content).toMatchSnapshot();
    });
  });

  it('attaches the first item to the root regardless of the configured indent', () => {
    const html = renderList('- first\n    - nested\n- last', { indentSpace: 4, listNested: false });
    const root = document.createElement('div');
    root.innerHTML = html;
    expect(root.querySelectorAll('ul > li')).toHaveLength(3);
    expect(root.querySelector('li > ul > li')?.textContent).toBe('nested');
  });

  it('nests a same-level list when listNested changes the marker type', () => {
    const html = renderList('- parent\n1. ordered child', { indentSpace: 2, listNested: true });
    const container = document.createElement('div');
    container.innerHTML = html;

    expect(container.querySelectorAll(':scope > ul')).toHaveLength(1);
    expect(container.querySelector('ul > li > ol > li')?.textContent).toBe('ordered child');
  });

  it('returns no subtree HTML for a leaf', () => {
    const hook = createList({ indentSpace: 2 });
    hook.buildTree('- leaf');

    expect(hook.renderTree(1, sentenceMake)).toBe('');
  });

  it('builds split lists once and reuses unchanged sections across block updates', () => {
    const list = createList({ indentSpace: 2 });
    const build = vi.spyOn(list, 'buildTree');
    const render = vi.spyOn(list, 'renderTree');
    const sentence = vi.fn(sentenceMake);
    const read = (sign: string) => {
      const block = `~~C2I${sign}_L1$`;
      const input = `- [x] 中文🐱\n\n ${block}\n\n- B\n\n ${block}\n- C\n`;
      const html = list.restoreCache(list.makeHtml(input, sentence));
      expect(html.split(block)).toHaveLength(3);
      expect(html.match(/<ul /g)).toHaveLength(3);
      return html;
    };

    const first = read('first');
    expect(build).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledTimes(3);
    expect(sentence).toHaveBeenCalled();
    sentence.mockClear();
    render.mockClear();
    expect(read('next')).toBe(first.replaceAll('~~C2Ifirst_L1$', '~~C2Inext_L1$'));
    expect(build).toHaveBeenCalledTimes(2);
    expect(render).not.toHaveBeenCalled();
    expect(sentence).not.toHaveBeenCalled();
  });

  it('reuses the rendered line count for inline and indented cached blocks', () => {
    const list = createList({ indentSpace: 2 });
    const input = '- a\n- b ~~C2I!inline_L0$\n\n  ~~C2Iblock_L1$\n- c\n';
    const first = list.makeHtml(input, sentenceMake);
    expect(first).toContain('_L4$');
    expect(list.makeHtml(input, sentenceMake)).toBe(first);
    expect(list.restoreCache(first)).toContain('data-lines="4"');
  });
});
