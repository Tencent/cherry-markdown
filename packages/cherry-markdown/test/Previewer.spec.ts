import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import Engine from '../src/Engine';
import CherryEngine from '../src/index.engine.core';
import { createPreviewer } from './helpers/previewer';

type EngineOptions = ConstructorParameters<typeof CherryEngine>[0];

function createEngine(options: EngineOptions = {}): Engine {
  return new CherryEngine(options);
}

describe('Previewer rendering pipeline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('BUILD_ENV', 'production');
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('mounts final CherryEngine HTML into the real preview DOM', () => {
    const engine = createEngine();
    const { previewer, previewerDom, highlightLine } = createPreviewer();
    const afterUpdate = vi.fn();
    previewer.registerAfterUpdate(afterUpdate);

    previewer.update(engine.makeHtml('# Title\n\nParagraph with **strong** text.\n\n- first\n- second'));

    expect(previewerDom.querySelector('h1')?.textContent).toBe('Title');
    expect(previewerDom.querySelector('p strong')?.textContent).toBe('strong');
    expect([...previewerDom.querySelectorAll('li')].map((item) => item.textContent)).toEqual(['first', 'second']);
    expect(previewerDom.querySelectorAll(':scope > [data-sign]')).toHaveLength(3);
    expect(afterUpdate).toHaveBeenCalledOnce();
    expect(highlightLine).toHaveBeenCalledWith(0);
    expect(Reflect.get(previewer, 'applyingDomChanges')).toBe(true);

    vi.advanceTimersByTime(50);
    expect(Reflect.get(previewer, 'applyingDomChanges')).toBe(false);
  });

  it('incrementally inserts, updates, and deletes rendered blocks', () => {
    const engine = createEngine();
    const { previewer, previewerDom } = createPreviewer();

    previewer.update(engine.makeHtml('# Before\n\nOld paragraph'));
    expect(previewerDom.querySelectorAll(':scope > [data-sign]')).toHaveLength(2);

    previewer.update(engine.makeHtml('# After\n\n- replacement\n\n> quoted'));

    expect(previewerDom.querySelector('h1')?.textContent).toBe('After');
    expect(previewerDom.querySelector('p')?.textContent).not.toContain('Old paragraph');
    expect(previewerDom.querySelector('li')?.textContent).toBe('replacement');
    expect(previewerDom.querySelector('blockquote')?.textContent).toContain('quoted');
    expect(previewerDom.querySelectorAll(':scope > [data-sign]')).toHaveLength(3);
  });

  it('renders an SVG streamed inside an HTML container at every split point', () => {
    const engine = createEngine({ engine: { global: { flowSessionContext: true } } });
    const source =
      '<div align="center">\n<svg width="100" height="100"><circle cx="50" cy="50" r="40" fill="green"/></svg>\n</div>';
    const full = engine.makeHtml(source);
    const { previewer, previewerDom } = createPreviewer();

    for (let split = 1; split < source.length; split++) {
      previewer.update('');
      previewer.update(engine.makeHtml(source.slice(0, split)));
      if (source.slice(0, split).includes('/>')) {
        expect(previewerDom.querySelector('svg circle[fill="green"]')).not.toBeNull();
      }
      previewer.update(full);
      expect(previewerDom.querySelectorAll('svg circle[fill="green"]'), `split at ${split}`).toHaveLength(1);
    }
  });

  it.each([
    ['## Title', 'h2', 'Title'],
    ['- Apple\n- Banana', 'li:last-child', 'Banana'],
    ['> Quote', 'blockquote', 'Quote'],
    ['| A | B |\n|---|---|\n| 1 | 2 |', 'tbody td:last-child', '2'],
    ['```js\nconst n = 1\n```', 'pre code', 'const n = 1'],
  ])('keeps %s up to date as the HTML container streams', (content, selector, text) => {
    const engine = createEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    const source = `<div align="center">\n${content}\n</div>`;
    for (let end = 1; end <= source.length; end++) {
      previewer.update(engine.makeHtml(source.slice(0, end)));
    }
    expect(previewerDom.querySelector(selector)?.textContent?.trim()).toBe(text);
  });

  it('updates both paragraphs without assuming a particular HTML wrapper', () => {
    const engine = createEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    const source = '<div align="center">\nfirst\n\nsecond\n</div>';
    for (let end = 1; end <= source.length; end++) {
      previewer.update(engine.makeHtml(source.slice(0, end)));
    }
    expect(previewerDom.textContent?.replace(/\s/g, '')).toBe('firstsecond');
  });

  it('tracks nested blocks independently of the parent tag and preserves duplicate signatures', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (keys: string[]) =>
      previewer.update(
        `<blockquote data-sign="outer">${keys.map((key) => `<p data-sign="${key}">${key}</p>`).join('')}</blockquote>`,
      );
    render(['a', 'a', 'b']);
    render(['a', 'b', 'a']);
    expect(previewerDom.textContent).toBe('aba');
    render(['a', 'b']);
    expect(previewerDom.textContent).toBe('ab');
    expect(previewerDom.firstElementChild?.getAttribute('data-sign')).toBe('outer');
  });

  it.each([
    ['<pre>', '</pre>'],
    ['<table><tr><td>', '</td></tr></table>'],
  ])('streams a heading under %s', (start, end) => {
    const engine = createEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    const source = `${start}\n<div align="center">\n## Hello\n</div>\n${end}`;
    for (let i = 1; i <= source.length; i++) previewer.update(engine.makeHtml(source.slice(0, i)));
    expect(previewerDom.querySelector('h2')?.textContent).toBe('Hello');
  });

  it('updates when a signed block moves out of a signed parent without changing signature order', () => {
    const { previewer, previewerDom } = createPreviewer();
    const child = '<p data-sign="child">Content</p>';
    const render = (nested: boolean) => {
      const section = `<section data-sign="stable">${nested ? child : ''}</section>`;
      previewer.update(`<blockquote data-sign="outer">${section}${nested ? '' : child}</blockquote>`);
    };
    render(true);
    expect(previewerDom.querySelector('section > p')).not.toBeNull();
    render(false);
    expect(previewerDom.querySelector('blockquote > p')?.textContent).toBe('Content');
    render(true);
    expect(previewerDom.querySelector('section > p')?.textContent).toBe('Content');
  });

  it('updates a nested heading when the outer signed heading is unchanged', () => {
    const engine = createEngine({ engine: { global: { flowSessionContext: true } } });
    const { previewer, previewerDom } = createPreviewer();
    const render = (title: string) =>
      previewer.update(engine.makeHtml(`<table>\n---\n<div>\n## ${title}\n</div>\n</table>`));
    render('Alpha');
    expect(previewerDom.textContent?.trim()).toBe('Alpha');
    render('Beta');
    expect(previewerDom.textContent?.trim()).toBe('Beta');
  });

  it.each([
    '<blockquote data-sign="root" data-cm-atomic="true">',
    '<blockquote data-sign="root"><section data-cm-atomic="true">',
  ])('leaves runtime children of %s alone when the next block changes', (start) => {
    const { previewer, previewerDom } = createPreviewer();
    const end = start.includes('section') ? '</section></blockquote>' : '</blockquote>';
    const render = (tail: string) => previewer.update(`${start}${end}<p data-sign="${tail}">${tail}</p>`);
    render('old');
    const widget = document.createElement('span');
    widget.dataset.sign = 'runtime';
    previewerDom.querySelector('[data-cm-atomic]')?.appendChild(widget);
    render('new');
    expect(previewerDom.contains(widget)).toBe(true);
    expect(previewerDom.lastElementChild?.textContent).toBe('new');
  });

  it('ignores an atomic host outside the preview when comparing signed descendants', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.parentElement!.setAttribute('data-cm-atomic', 'true');
    const render = (tail: string) =>
      previewer.update(
        '<div data-sign="root"><section data-sign="drawing"><svg><circle/></svg></section></div>' +
          `<p data-sign="${tail}">${tail}</p>`,
      );
    render('first');
    const drawing = previewerDom.querySelector('svg');
    expect(drawing).not.toBeNull();
    render('second');
    expect(previewerDom.querySelector('svg')).toBe(drawing);
    expect(previewerDom.lastElementChild?.textContent).toBe('second');
  });

  it('updates signed siblings inside the same block while leaving plugin content alone', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (tail: string) =>
      previewer.update(
        '<div data-sign="root"><span data-sign="plugin" data-cm-atomic="true"></span>' +
          `<p data-sign="${tail}">${tail}</p></div>`,
      );
    render('first');
    const plugin = previewerDom.querySelector('[data-cm-atomic]')!;
    plugin.innerHTML = '<i data-sign="runtime">mounted</i>';
    const patch = vi.spyOn(previewer, '$updateDom');
    render('first');
    expect(patch).not.toHaveBeenCalled();
    render('second');
    expect(previewerDom.querySelector('p')?.textContent).toBe('second');
    expect(previewerDom.querySelector('[data-cm-atomic]')).toBe(plugin);
    expect(plugin.textContent).toBe('mounted');
  });

  it.each(['21', '2', '3', '312', '132', ''])(
    'does not transfer plugin state when 12 changes to %s inside a stable block',
    (order) => {
      const { previewer, previewerDom } = createPreviewer();
      const render = (ids: string) =>
        previewer.update(
          `<div data-sign="root">${Array.from(ids, (id) => `<span data-cm-atomic="true" data-sign="${id}"></span>`).join('')}</div><p data-sign="tail">tail</p>`,
        );
      render('12');
      const tail = previewerDom.lastElementChild;
      previewerDom.querySelectorAll('span').forEach((host) => {
        const input = host.appendChild(document.createElement('input'));
        input.value = host.dataset.sign!;
      });
      render(order);
      const hosts = Array.from(previewerDom.querySelectorAll('span'));
      expect(hosts.map((host) => host.dataset.sign).join('')).toBe(order);
      for (const host of hosts) {
        const input = host.querySelector('input');
        if (input) expect(input.value).toBe(host.dataset.sign);
      }
      expect(previewerDom.lastElementChild).toBe(tail);
    },
  );

  it('keeps live inputs with their parent when adjacent children change together', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (value: string) =>
      previewer.update(
        ['a', 'b', 'c']
          .map(
            (id) =>
              `<div data-sign="${id}"><span data-cm-atomic="true" data-sign="widget-${id}"></span><p data-sign="${value}-${id}">${value}</p></div>`,
          )
          .join(''),
      );
    render('old');
    const inputs = Array.from(previewerDom.querySelectorAll('span'), (host, i) => {
      const input = document.createElement('input');
      input.value = String(i);
      return host.appendChild(input);
    });
    render('new');
    expect(previewerDom.textContent).toBe('newnewnew');
    inputs.forEach((input, i) => {
      expect(previewerDom.children[i].querySelector('input')).toBe(input);
      expect(input.value).toBe(String(i));
    });
  });

  it('keeps exact matches when duplicate parent signs gain or lose a sibling', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (ids: string[]) =>
      previewer.update(ids.map((id) => `<div data-sign="same"><p data-sign="${id}">${id}</p></div>`).join(''));
    render(['a', 'b']);
    const [a, b] = Array.from(previewerDom.children);
    render(['x', 'a', 'b']);
    expect(previewerDom.children[1]).toBe(a);
    expect(previewerDom.children[2]).toBe(b);
    render(['b']);
    expect(previewerDom.firstElementChild).toBe(b);
  });

  it.each(['xab', 'xAb', 'Axb', 'aBx', 'xaB', 'xAB', 'AxB', 'ABx', 'AB'])(
    'keeps signed plugin inputs with repeated parent signs during %s',
    (order) => {
      const { previewer, previewerDom } = createPreviewer();
      // 大写表示正文更新，x 为新插入的块。
      const render = (ids: string) =>
        previewer.update(
          Array.from(
            ids,
            (id) =>
              `<div data-sign="same"><span data-cm-atomic="true" data-sign="widget-${id.toLowerCase()}"></span><p data-sign="${id}">${id}</p></div>`,
          ).join(''),
        );
      render('ab');
      const parents = Array.from(previewerDom.children);
      const inputs = parents.map((parent, index) => {
        const input = document.createElement('input');
        input.value = 'ab'[index];
        return parent.firstElementChild!.appendChild(input);
      });
      document.body.appendChild(previewerDom.parentElement!);
      inputs[0].focus();
      render(order);
      expect(previewerDom.textContent).toBe(order);
      inputs.forEach((input, i) => {
        const node = previewerDom.children[order.toLowerCase().indexOf('ab'[i])];
        expect(node).toBe(parents[i]);
        expect(node.querySelector('input')).toBe(input);
        expect(input.value).toBe('ab'[i]);
      });
      if (order.includes('x')) expect(previewerDom.children[order.indexOf('x')].querySelector('input')).toBeNull();
      expect(document.activeElement).toBe(inputs[0]);
      previewerDom.parentElement!.remove();
    },
  );

  it('keeps the original input when only one side has duplicate parent signs', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (order: string) =>
      previewer.update(
        `${Array.from(
          order,
          (key) =>
            `<div data-sign="same"><span data-sign="widget-${key.toLowerCase()}" data-cm-atomic="true"></span><p data-sign="${key}">${key}</p></div>`,
        ).join('')}<div data-sign="unique"><p data-sign="tail">tail</p></div>`,
      );
    render('a');
    const [a, tail] = Array.from(previewerDom.children);
    const input = a.firstElementChild!.appendChild(document.createElement('input'));
    input.value = 'saved';
    render('xA');
    expect(previewerDom.firstElementChild!.querySelector('input')).toBeNull();
    expect(previewerDom.children[1]).toBe(a);
    expect(previewerDom.textContent).toBe('xAtail');
    render('a');
    expect(previewerDom.firstElementChild).toBe(a);
    expect(a.querySelector('input')).toBe(input);
    expect(input.value).toBe('saved');
    expect(previewerDom.lastElementChild).toBe(tail);
    expect(previewerDom.textContent).toBe('atail');
  });

  it.each(['div', 'section'])('respects live atomic boundaries on %s across updates', (tag) => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (text: string) =>
      `<div data-sign="root"><section><main>${`<b data-sign="${text}">${text}</b>`.repeat(100)}</main></section></div>`;
    previewer.update(render('first'));
    const node = previewerDom.querySelector(tag)!;
    node.setAttribute('data-cm-atomic', 'true');
    const read = vi.spyOn(node, 'getAttribute');
    previewer.update(render('second').replace(`<${tag}`, `<${tag} data-cm-atomic="true"`));
    expect(read.mock.calls.filter(([attr]) => attr === 'data-cm-atomic')).toHaveLength(1);
    expect(previewerDom.textContent).toBe('first'.repeat(100));
    node.removeAttribute('data-cm-atomic');
    previewer.update(render('second'));
    expect(previewerDom.textContent).toBe('second'.repeat(100));
  });

  it.each(['xb', 'ax', 'x'])('does not transfer input values after changing parent identities to %s', (ids) => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (s: string) =>
      previewer.update(
        Array.from(
          s,
          (id) => `<div data-sign="${id}"><span data-cm-atomic="true" data-sign="widget-${id}"></span></div>`,
        ).join(''),
      );
    render('ab');
    previewerDom.querySelectorAll('span').forEach((el, i) => {
      el.appendChild(document.createElement('input')).value = 'ab'[i];
    });
    render(ids);
    expect(previewerDom.children).toHaveLength(ids.length);
    Array.from(previewerDom.children).forEach((el, i) => {
      expect(el.getAttribute('data-sign')).toBe(ids[i]);
      expect(el.querySelector('input')?.value).toBe(ids[i] === 'x' ? undefined : ids[i]);
    });
  });

  it('keeps a stable plugin when only its parent signature changes', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (id: string) =>
      previewer.update(
        `<div data-sign="${id}"><span data-cm-atomic="true" data-sign="widget"></span><p>${id}</p></div>`,
      );
    render('before');
    const input = previewerDom.querySelector('span')!.appendChild(document.createElement('input'));
    input.value = 'saved';
    render('after');
    expect(previewerDom.querySelector('input')).toBe(input);
    expect(input.value).toBe('saved');
    expect(previewerDom.textContent).toBe('after');
  });

  it('tracks nested changes below a stable signed child and preserves unchanged drawings', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (content: string, tail = 'x') =>
      previewer.update(
        `<div data-type="div" data-sign="outer"><section data-sign="stable"><div>${content}</div></section></div><p data-sign="${tail}">${tail}</p>`,
      );
    const a = '<div data-sign="a"><svg><circle/></svg></div>';
    const b = '<h2 data-sign="b">Title</h2>';
    render(a + b);
    const svg = previewerDom.querySelector('svg');
    expect(svg).not.toBeNull();
    render(a + b, 'y');
    expect(previewerDom.querySelector('svg')).toBe(svg);
    render(b + a);
    expect(previewerDom.querySelector('h2 + div svg')).not.toBeNull();
    render(b);
    expect(previewerDom.querySelector('svg')).toBeNull();
    expect(previewerDom.firstElementChild?.getAttribute('data-sign')).toBe('outer');
  });

  it('tracks child block order and removal without changing container signs or replacing unchanged SVGs', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (blocks: string, tail = 'after') =>
      previewer.update(`<div data-type="div" data-sign="outer">${blocks}</div><p data-sign="${tail}">${tail}</p>`);
    const drawing = '<div data-sign="drawing"><svg><circle/></svg></div>';
    const heading = '<h2 data-sign="title">Title</h2>';
    render(drawing + heading);
    const svg = previewerDom.querySelector('svg');
    render(drawing + heading, 'changed');
    expect(previewerDom.querySelector('svg')).toBe(svg);
    render(heading + drawing);
    expect(previewerDom.querySelector('h2 + div svg')).not.toBeNull();
    render(heading);
    expect(previewerDom.querySelector('svg')).toBeNull();
    expect(previewerDom.firstElementChild?.getAttribute('data-sign')).toBe('outer');
  });

  it('reuses unchanged block DOM while updating adjacent content', () => {
    const engine = createEngine();
    const { previewer, previewerDom } = createPreviewer();

    previewer.update(engine.makeHtml('# Stable\n\nFirst paragraph'));
    const originalHeading = previewerDom.querySelector('h1');
    const originalParagraph = previewerDom.querySelector('p');

    previewer.update(engine.makeHtml('# Stable\n\nSecond paragraph'));

    expect(previewerDom.querySelector('h1')).toBe(originalHeading);
    expect(previewerDom.querySelector('p')).toBe(originalParagraph);
    expect(previewerDom.querySelector('p')?.textContent).toBe('Second paragraph');
  });

  it('clears existing blocks when the editor is in select-all replacement mode', () => {
    const engine = createEngine();
    const { previewer, previewerDom } = createPreviewer();

    previewer.update(engine.makeHtml('# Existing'));
    Reflect.set(previewer, 'editor', { selectAll: true });
    previewer.update(engine.makeHtml('Replacement'));

    expect(previewerDom.querySelector('h1')).toBeNull();
    expect(previewerDom.textContent).toBe('Replacement');
    expect(previewerDom.children).toHaveLength(1);
  });

  it('caches hidden updates and restores original image sources when read', () => {
    const { previewer, previewerDom, lazyLoadImg } = createPreviewer();
    previewerDom.classList.add('cherry-previewer--hidden');

    previewer.update('<p data-sign="image"><img src="photo.png" alt="photo"></p>');

    expect(previewerDom.children).toHaveLength(0);
    expect(previewer.options.previewerCache.htmlChanged).toBe(true);
    expect(previewer.options.previewerCache.html).toContain('data-src="photo.png"');
    expect(previewer.getValue(false)).toContain('src="photo.png"');
    expect(lazyLoadImg.changeSrc2DataSrc).toHaveBeenCalledOnce();
    expect(lazyLoadImg.changeDataSrc2Src).toHaveBeenCalledOnce();
  });

  it('wraps visible output with the configured code themes', () => {
    const { previewer } = createPreviewer();
    previewer.refresh('<p>content</p>');

    expect(previewer.getValue()).toBe(
      '<div data-inline-code-theme="red" data-code-block-theme="dark"><p>content</p></div>',
    );
    expect(previewer.getValue(false)).toBe('<p>content</p>');
  });

  it('supports mobile preview containers and falls back when the wrapper is absent', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewer.refresh('<p>mobile content</p>');

    previewer.changePreviewToMobile(true);
    expect(previewer.getDomContainer().className).toBe('cherry-mobile-previewer-content');
    expect(previewer.getDomContainer().textContent).toBe('mobile content');

    previewerDom.querySelector('.cherry-mobile-previewer-content')?.remove();
    expect(previewer.getDomContainer()).toBe(previewerDom);
  });

  it('returns from destroyed updates without touching lazy loading or callbacks', () => {
    const { previewer, previewerDom, lazyLoadImg, highlightLine } = createPreviewer();
    Reflect.set(previewer, 'isDestroyed', true);

    previewer.update('<p data-sign="ignored">ignored</p>');
    previewer.afterUpdate();

    expect(previewerDom.children).toHaveLength(0);
    expect(lazyLoadImg.changeSrc2DataSrc).not.toHaveBeenCalled();
    expect(highlightLine).not.toHaveBeenCalled();
  });

  it('uses an element fallback when DOMParser is unavailable', () => {
    const { previewer, previewerDom } = createPreviewer();
    const originalParser = window.DOMParser;
    Reflect.set(window, 'DOMParser', undefined);

    try {
      previewer.update('<p data-sign="fallback" data-lines="1">fallback parser</p>');
      expect(previewerDom.textContent).toBe('fallback parser');
    } finally {
      Reflect.set(window, 'DOMParser', originalParser);
    }
  });

  it('exposes the root DOM and unwraps mobile preview mode', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewer.refresh('<p>desktop</p>');

    const paragraph = previewerDom.firstElementChild;
    const root = previewerDom.parentElement;
    const peer = document.createElement('div');
    root.appendChild(peer);

    expect(previewer.getDom()).toBe(previewerDom);
    previewer.changePreviewToMobile();
    expect(previewer.getDomContainer().firstElementChild).toBe(paragraph);
    previewer.changePreviewToMobile();
    expect(previewer.getDomContainer().firstElementChild).toBe(paragraph);
    previewer.changePreviewToMobile(false);
    previewer.changePreviewToMobile(false);

    expect(previewer.getDomContainer()).toBe(previewerDom);
    expect(root.contains(previewerDom)).toBe(true);
    expect(root.contains(peer)).toBe(true);
    expect(previewerDom.firstElementChild).toBe(paragraph);
    expect(previewerDom.innerHTML).toBe('<p>desktop</p>');
  });
});

describe('Previewer virtual DOM helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('converts HTML attributes and atomic nodes for virtual-dom', () => {
    const { previewer } = createPreviewer();
    const source = document.createElement('section');
    source.className = 'panel';
    source.id = 'panel-id';
    source.setAttribute('contenteditable', 'false');
    source.setAttribute('open', '');
    source.setAttribute('width', 'calc(100% - 2px)');
    source.setAttribute('height', '20');
    source.setAttribute('style', 'color: red');
    source.setAttribute('rowspan', '2');
    source.setAttribute('colspan', '3');
    source.setAttribute('data-sign', 'stable');
    source.setAttribute('aria-label', 'Panel');
    source.innerHTML = '<strong>child</strong>';

    const converted = previewer.$html2H(source);
    expect(converted.tagName).toBe('SECTION');
    expect(converted.properties.className).toBe('panel');
    expect(converted.properties.contentEditable).toBe('false');
    expect(converted.properties.open).toBe(true);
    expect(converted.properties.style.cssText).toContain('width:calc(100% - 2px)');
    expect(converted.properties.style.cssText).toContain('color: red');
    expect(converted.properties.height).toBe('20');
    expect(converted.properties.dataset).toMatchObject({ sign: 'stable', rowSpan: '2', colSpan: '3' });
    expect(converted.children).toHaveLength(1);

    source.setAttribute('data-cm-atomic', 'true');
    expect(previewer.$html2H(source).children).toHaveLength(0);
    expect(previewer.$html2H(source.firstChild?.firstChild)).toBe('child');
    expect(previewer.$html2H(undefined).tagName).toBe('SPAN');
    expect(previewer.$getAttrsForH(null)).toEqual({});
  });

  it('creates a style collection when style is the first styled attribute', () => {
    const { previewer } = createPreviewer();
    const source = document.createElement('div');
    source.setAttribute('style', 'display: block');

    expect(previewer.$getAttrsForH(source.attributes).style).toEqual({ cssText: 'display: block' });
  });

  it('patches text, classes, datasets, and child elements in place', () => {
    const { previewer } = createPreviewer();
    const oldDom = document.createElement('div');
    oldDom.className = 'before';
    oldDom.dataset.sign = 'before';
    oldDom.innerHTML = '<span>old</span>';
    const newDom = document.createElement('div');
    newDom.className = 'after';
    newDom.dataset.sign = 'after';
    newDom.innerHTML = '<strong>new</strong>';

    const patched = previewer.$updateDom(newDom, oldDom);

    expect(patched).toBe(oldDom);
    expect(oldDom.className).toBe('after');
    expect(oldDom.dataset.sign).toBe('after');
    expect(oldDom.querySelector('strong')?.textContent).toBe('new');
    expect(oldDom.querySelector('span')).toBeNull();
  });

  it('collects top-level signs and resolves later matching hashes', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML = [
      '<p data-sign="abcdefghijkl-one">one</p>',
      '<div>unsigned</div>',
      '<p data-sign="abcdefghijkl-two">two</p>',
    ].join('');

    const signData = previewer.$getSignData(previewerDom);

    expect(signData.map((item) => item.sign)).toEqual(['abcdefghijkl-one', 'abcdefghijkl-two']);
    expect(signData[0].dom).toBe(previewerDom.firstElementChild);
    expect(previewer.hasNewSign(signData, 'abcdefghijkl-current', 0)).toEqual({
      index: 1,
      sign: 'abcdefghijkl-current',
    });
    expect(previewer.hasNewSign([], 'missing', 0)).toBe(false);
    expect(previewer.hasNewSign(signData, 'different', 0)).toBeUndefined();
  });

  it('inserts before a reused suffix when a nested block also changes', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (title: string, extra = '') =>
      previewer.update(
        `<div data-sign="root"><h2 data-sign="${title}">${title}</h2></div>${extra}<p data-sign="end">end</p>`,
      );
    render('old');
    const suffix = previewerDom.lastElementChild;
    render('new', '<p data-sign="added">added</p>');
    expect(Array.from(previewerDom.children, (node) => node.textContent)).toEqual(['new', 'added', 'end']);
    expect(previewerDom.lastElementChild).toBe(suffix);
  });

  it('does not collect nested keys from unchanged blocks on either side of a change', () => {
    const { previewer, previewerDom } = createPreviewer();
    const side = '<div data-sign="a"><b data-sign="b"></b></div>'.repeat(20);
    const render = (s: string) => previewer.update(side + s + side);
    render('');
    const first = previewerDom.firstElementChild;
    const last = previewerDom.lastElementChild;
    const query = vi.spyOn(Element.prototype, 'querySelectorAll');
    render('<p data-sign="x">x</p>');
    render('<p data-sign="y">y</p>');
    expect(previewerDom.children[20].textContent).toBe('y');
    render('');
    expect(query.mock.calls.filter(([selector]) => String(selector).includes('[data-sign]'))).toHaveLength(0);
    expect(previewerDom.firstElementChild).toBe(first);
    expect(previewerDom.lastElementChild).toBe(last);
    expect(previewerDom.children).toHaveLength(40);
  });

  it('ignores signed descendants of unsigned roots and resets depth across siblings', () => {
    const { previewer, previewerDom } = createPreviewer();
    const render = (value: string) =>
      previewer.update(
        '<div data-sign="a"><span data-sign="child">keep</span></div>' +
          `<aside><p data-sign="${value}">ignored</p></aside>` +
          `<div data-sign="b"><section><p data-sign="${value}">${value}</p></section></div>`,
      );
    render('first');
    const patch = vi.spyOn(previewer, '$updateDom');
    render('second');
    expect(patch).toHaveBeenCalledTimes(1);
    expect(previewerDom.textContent).toBe('keepsecond');
  });

  it('does not confuse a literal signature with an encoded descendant path', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewer.update('<div data-sign="a|1:1:b">before</div>');
    previewer.update('<div data-sign="a"><span data-sign="b">after</span></div>');
    expect(previewerDom.textContent).toBe('after');
  });

  it('reads live signatures again after a refresh or external replacement', () => {
    const { previewer, previewerDom } = createPreviewer();
    const html = '<div data-sign="a"><span data-sign="b">current</span></div>';
    previewer.update(html);
    previewer.refresh('<div data-sign="a"><span data-sign="c">stale</span></div>');
    previewer.update(html);
    expect(previewerDom.textContent).toBe('current');
    previewerDom.firstElementChild!.innerHTML = '<span data-sign="d">other</span>';
    previewer.update(html);
    expect(previewerDom.textContent).toBe('current');
  });

  it('detects signed nesting and bounded indexes', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML = '<section data-sign="outer"><span id="nested"></span></section><p id="top"></p>';
    const nested = previewerDom.querySelector('#nested');
    const top = previewerDom.querySelector('#top');
    const detached = document.createElement('span');

    expect(previewer.$testChild(nested)).toBe(false);
    expect(previewer.$testChild(top)).toBe(true);
    expect(previewer.$testChild(detached)).toBe(true);
    expect(previewer.testMaxIndex(2, [1, 3])).toBe(true);
    expect(previewer.testMaxIndex(4, [1, 3])).toBe(false);
    expect(previewer.testMaxIndex(0, null)).toBe(false);
  });

  it('recurses through unsigned wrappers when checking signed ownership', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML = '<div><section><span id="deep"></span></section></div>';

    expect(previewer.$testChild(previewerDom.querySelector('#deep'))).toBe(true);
  });

  it('inserts a new block before an existing block and deletes all blocks', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML = '<p data-sign="old" data-lines="1">old</p>';
    const oldDom = previewerDom.firstElementChild;
    const newDom = document.createElement('h2');
    newDom.dataset.sign = 'new';
    newDom.textContent = 'new';

    previewer.$dealWithMyersDiffResult(
      [{ type: 'insert', oldIndex: 0, newIndex: 0 }],
      [{ sign: 'old', dom: oldDom }],
      [{ sign: 'new', dom: newDom }],
      previewerDom,
    );
    expect([...previewerDom.children].map((item) => item.textContent)).toEqual(['new', 'old']);

    const oldHtmlList = previewer.$getSignData(previewerDom);
    previewer.$dealUpdate(previewerDom, oldHtmlList, []);
    expect(previewerDom.children).toHaveLength(0);
  });

  it('updates table chart metadata while preserving the chart wrapper instance', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML = [
      '<div class="cherry-table-wrapper" data-sign="old" data-lines="2">',
      '<div class="cherry-table-figure"><div id="old-chart" class="cherry-echarts-wrapper" data-table-data="old" data-chart-type="bar" data-chart-options="old"></div></div>',
      '<table class="cherry-table"><tbody><tr><td>old cell</td></tr></tbody></table>',
      '</div>',
    ].join('');
    const oldDom = previewerDom.firstElementChild;
    const oldChart = oldDom?.querySelector('.cherry-echarts-wrapper');
    const holder = document.createElement('div');
    holder.innerHTML = [
      '<div class="cherry-table-wrapper" data-sign="new" data-lines="3">',
      '<div class="cherry-table-figure"><div id="new-chart" class="cherry-echarts-wrapper" data-table-data="new" data-chart-type="line" data-chart-options="updated"></div></div>',
      '<table class="cherry-table"><tbody><tr><td>new cell</td></tr></tbody></table>',
      '</div>',
    ].join('');
    const newDom = holder.firstElementChild;

    previewer.$dealWithMyersDiffResult(
      [{ type: 'update', oldIndex: 0, newIndex: 0 }],
      [{ sign: 'old', dom: oldDom }],
      [{ sign: 'new', dom: newDom }],
      previewerDom,
    );

    expect(previewerDom.firstElementChild).toBe(oldDom);
    expect(oldDom?.querySelector('.cherry-echarts-wrapper')).toBe(oldChart);
    expect(oldChart?.id).toBe('new-chart');
    expect(oldChart?.getAttribute('data-table-data')).toBe('new');
    expect(oldChart?.getAttribute('data-chart-type')).toBe('line');
    expect(oldChart?.getAttribute('data-chart-options')).toBe('updated');
    expect(oldDom?.getAttribute('data-sign')).toBe('new');
    expect(oldDom?.querySelector('.cherry-table')?.textContent).toBe('new cell');
  });

  it('updates code chart metadata without replacing the rendered chart', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML =
      '<figure data-type="echarts" data-sign="old" data-lines="2"><div class="cherry-echarts-codeblock-wrapper">rendered chart</div></figure>';
    const oldDom = previewerDom.firstElementChild;
    const holder = document.createElement('div');
    holder.innerHTML =
      '<figure data-type="echarts" data-sign="new" data-lines="4"><div class="cherry-echarts-codeblock-wrapper">new placeholder</div></figure>';
    const newDom = holder.firstElementChild;

    previewer.$dealWithMyersDiffResult(
      [{ type: 'update', oldIndex: 0, newIndex: 0 }],
      [{ sign: 'old', dom: oldDom }],
      [{ sign: 'new', dom: newDom }],
      previewerDom,
    );

    expect(previewerDom.firstElementChild).toBe(oldDom);
    expect(oldDom?.getAttribute('data-sign')).toBe('new');
    expect(oldDom?.getAttribute('data-lines')).toBe('4');
    expect(oldDom?.textContent).toBe('rendered chart');
  });

  it('replaces SVG blocks instead of virtual-dom patching them', () => {
    const { previewer, previewerDom } = createPreviewer();
    previewerDom.innerHTML = '<div data-sign="old"><span>old</span></div>';
    const oldDom = previewerDom.firstElementChild;
    const holder = document.createElement('div');
    holder.innerHTML = '<div data-sign="new"><svg><text>new diagram</text></svg></div>';
    const newDom = holder.firstElementChild;

    previewer.$dealWithMyersDiffResult(
      [{ type: 'update', oldIndex: 0, newIndex: 0 }],
      [{ sign: 'old', dom: oldDom }],
      [{ sign: 'new', dom: newDom }],
      previewerDom,
    );

    expect(previewerDom.firstElementChild).toBe(newDom);
    expect(previewerDom.querySelector('svg text')?.textContent).toBe('new diagram');
  });
});
