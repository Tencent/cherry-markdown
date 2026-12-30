import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import MermaidCodeEngine from '../../src/addons/cherry-code-block-mermaid-plugin';
import PlantUMLCodeEngine from '../../src/addons/cherry-code-block-plantuml-plugin';
import CherryEngine from '../../src/index.engine.core';
import { escapeHTMLSpecialChar } from '../../src/utils/sanitize';

function appendMeasuredSvg(container: HTMLElement, graphId: string) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = graphId;
  svg.innerHTML = '<text>Build to Deploy</text>';
  Object.defineProperty(svg, 'getBBox', {
    value: () => ({ x: 0, y: 0, width: 320, height: 180 }),
  });
  container.appendChild(svg);
}

const MERMAID_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><text>Build to Deploy</text></svg>';

afterEach(() => {
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('addons/combined Markdown rendering', () => {
  it('renders Mermaid and PlantUML alongside core Markdown syntax in one document', () => {
    vi.stubGlobal('BUILD_ENV', 'production');
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const options = {
      engine: {
        syntax: {
          plantuml: { baseUrl: 'https://plantuml.example.com/server' },
        },
      },
    };
    const initialize = vi.fn();
    const render = vi.fn((graphId: string, _source: string, callback: (svg: string) => void, canvas: HTMLElement) => {
      appendMeasuredSvg(canvas, graphId);
      callback(MERMAID_SVG);
    });

    MermaidCodeEngine.install(options, { mermaidAPI: { initialize, render } });
    PlantUMLCodeEngine.install(options, {});
    const engine = new CherryEngine(options);
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml(`
# Release diagrams

The **build** is ready.[^status]

\`\`\`mermaid
graph TD; Build-->Deploy
\`\`\`

\`\`\`plantuml
@startuml
Build -> Deploy
@enduml
\`\`\`

$$
x = 1
$$

- [x] published

[^status]: Diagram status
`);

    const mermaid = container.querySelector('figure[data-type="mermaid"]');
    const plantuml = container.querySelector('[data-type="plantuml"] img');

    expect(container.querySelector('h1')?.textContent).toBe('Release diagrams');
    expect(container.querySelector('p strong')?.textContent).toBe('build');
    expect(mermaid?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 320 180');
    expect(mermaid?.textContent).toContain('Build to Deploy');
    expect(plantuml?.getAttribute('src')).toMatch(/^https:\/\/plantuml\.example\.com\/server\/svg\//);
    expect(container.querySelector('.Cherry-Math')?.getAttribute('data-content')).toBe('x%20%3D%201');
    expect(container.querySelector('li.check-list-item .ch-icon-check')).not.toBeNull();
    expect(container.querySelector('.one-footnote')?.textContent).toContain('Diagram status');
    expect(initialize).toHaveBeenCalledOnce();
    expect(render).toHaveBeenCalledOnce();
  });

  it.each([
    ['dollar signs', 'Sales in $', 'Price $', '$100', 'Price $'],
    ['tildes', '~Data', '~Data', '~5', '~Data'],
    ['a formula', 'Cost of $a$', '$x$', '5', '$x$'],
    ['inline code', 'Sales', '`a$b`', '5', 'a$b'],
    ['an escaped pipe', 'Sales', String.raw`x\|y`, '5', 'x|y'],
  ])('passes chart data with %s to the chart and keeps it in the HTML', (_name, title, header, cell, headerText) => {
    vi.stubGlobal('BUILD_ENV', 'production');
    const render = vi.fn(
      (_type: string, options: object, table: object) =>
        `<div class="chart" data-options="${escapeHTMLSpecialChar(JSON.stringify(options))}" data-table="${escapeHTMLSpecialChar(JSON.stringify(table))}"></div>`,
    );
    const engine = new CherryEngine({
      engine: {
        syntax: {
          table: {
            enableChart: true,
            chartRenderEngine: class {
              render = render;
            },
          },
        },
      },
    });
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml(
      `| :bar: {"title":"${title}"} | ${header} |\n| --- | --- |\n| A | ${cell} |\n`,
    );
    const options = { title };
    const table = { header: ['', headerText], rows: [['A', cell]], colLength: 2, rowLength: 1 };

    expect(render.mock.calls[0].slice(1, 3)).toEqual([options, table]);
    const chart = container.querySelector<HTMLElement>('.chart');
    expect(JSON.parse(chart?.dataset.options ?? '')).toEqual(options);
    expect(JSON.parse(chart?.dataset.table ?? '')).toEqual(table);
    expect(container.querySelectorAll('.cherry-table-wrapper')).toHaveLength(1);
  });

  it('keeps an uninstalled Mermaid fence as readable code while rendering adjacent Markdown', () => {
    vi.stubGlobal('BUILD_ENV', 'production');
    const engine = new CherryEngine({
      engine: {
        syntax: {
          header: { anchorStyle: 'none' },
        },
      },
    });
    const container = document.createElement('div');
    container.innerHTML = engine.makeHtml('## Fallback\n\n```mermaid\ngraph TD; A-->B\n```\n\nAfter the diagram.');
    const codeBlock = container.querySelector('[data-type="codeBlock"][data-lang="mermaid"]');

    expect(container.querySelector('h2')?.textContent).toBe('Fallback');
    expect(container.querySelector('figure[data-type="mermaid"]')).toBeNull();
    expect(codeBlock?.querySelector('pre.language-mermaid')).not.toBeNull();
    expect(codeBlock?.textContent).toContain('graph TD; A-->B');
    expect(container.querySelectorAll('p[data-type="p"]')).toHaveLength(1);
    expect(container.querySelector('p[data-type="p"]')?.textContent).toBe('After the diagram.');
  });
});
