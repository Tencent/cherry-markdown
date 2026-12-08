import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { mountCherryChart } from '../src/cherry-echarts';
import { cherryChartLocale } from '../src/cherry-chart-locale';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { util } from 'echarts';

const table = { header: ['', 'Jan'], rows: [['Sales', '1']], colLength: 2, rowLength: 1 };
const option = { series: [{ type: 'line', data: [1] }] };
type ChartMountOptions = Parameters<typeof mountCherryChart>[1];
const cleanups: Array<() => void> = [];

function fixture() {
  const addListener = vi.spyOn(window, 'addEventListener');
  const removeListener = vi.spyOn(window, 'removeEventListener');
  const disconnectTheme = vi.spyOn(MutationObserver.prototype, 'disconnect');
  const root = document.body.appendChild(document.createElement('div'));
  root.className = 'cherry theme__default';
  const container = root.appendChild(document.createElement('div'));
  const sibling = container.appendChild(document.createElement('span'));
  sibling.textContent = 'Consumer content';
  const createChart = (element: HTMLElement) => {
    let disposed = false;
    let options: Record<string, unknown> = {};
    return {
      getDom: () => element,
      getOption: () => options,
      setOption: vi.fn((value: Record<string, unknown>, notMerge = false) => {
        if (notMerge) options = util.clone(value);
        else {
          // Theme deltas merge component arrays by index in ECharts. A mock
          // that replaces the whole option would incorrectly discard data.
          const patch = { ...value };
          for (const [key, entries] of Object.entries(patch)) {
            if (!Array.isArray(entries)) continue;
            const previous = Array.isArray(options[key]) ? options[key] : [options[key]];
            patch[key] = entries.map((entry, index) =>
              entry && typeof entry === 'object' ? util.merge(util.clone(previous[index] ?? {}), entry, true) : entry,
            );
          }
          options = util.merge(options, patch, true);
        }
      }),
      isDisposed: () => disposed,
      dispose: vi.fn(() => {
        disposed = true;
        registry.delete(element);
      }),
      resize: vi.fn(),
      clear: vi.fn(),
      on: vi.fn(),
      dispatchAction: vi.fn(),
    };
  };
  type Chart = ReturnType<typeof createChart>;
  const registry = new Map<HTMLElement, Chart>();
  const charts: Chart[] = [];
  const library = {
    util,
    getInstanceByDom: vi.fn((element: HTMLElement) => registry.get(element)),
    getMap: vi.fn(),
    registerMap: vi.fn(),
    init: vi.fn((element: HTMLElement) => {
      const chart = createChart(element);
      charts.push(chart);
      registry.set(element, chart);
      return chart;
    }),
  };
  const observers: Array<{ disconnect: ReturnType<typeof vi.fn>; notify(): void }> = [];
  vi.stubGlobal(
    'ResizeObserver',
    class implements ResizeObserver {
      disconnect = vi.fn();
      constructor(callback: ResizeObserverCallback) {
        observers.push({ notify: () => callback([], this), disconnect: this.disconnect });
      }
      observe() {}
      unobserve() {}
    },
  );
  const echarts = library as unknown as ChartMountOptions['echarts'];
  const mount = (settings: Partial<ChartMountOptions> = {}) => {
    const cleanup = mountCherryChart(container, { echarts, type: 'line', options: {}, table, ...settings });
    cleanups.push(cleanup);
    return cleanup;
  };
  return {
    root,
    container,
    sibling,
    library,
    echarts,
    mount,
    charts,
    registry,
    observers,
    addListener,
    removeListener,
    disconnectTheme,
  };
}

afterEach(() => {
  cleanups
    .splice(0)
    .reverse()
    .forEach((cleanup) => cleanup());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Cherry chart mounting boundary', () => {
  it('applies the current theme when a table chart is created after a theme switch', () => {
    const { root, mount, charts } = fixture();
    root.className = 'cherry theme__dark';
    root.style.setProperty('--base-font-color', '#ced4da');
    mount();
    expect(charts[0].setOption).toHaveBeenCalledWith(
      expect.objectContaining({
        xAxis: [expect.objectContaining({ axisLabel: expect.objectContaining({ color: '#ced4da' }) })],
        yAxis: [expect.objectContaining({ axisLabel: expect.objectContaining({ color: '#ced4da' }) })],
      }),
      false,
      true,
    );
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(charts).toHaveLength(2);
    expect(charts[1].setOption).toHaveBeenCalledWith(
      expect.objectContaining({
        xAxis: [expect.objectContaining({ axisLabel: expect.objectContaining({ color: '#ced4da' }) })],
        yAxis: [expect.objectContaining({ axisLabel: expect.objectContaining({ color: '#ced4da' }) })],
      }),
      false,
      true,
    );
  });

  it('derives chart messages from Cherry instead of a second translation table', () => {
    expect(() =>
      execFileSync(process.execPath, [resolve(import.meta.dirname, '../scripts/sync-chart-locale.mjs'), '--check']),
    ).not.toThrow();
    expect(Object.keys(cherryChartLocale).length).toBeGreaterThan(0);
  });
  it.each(['table', 'codeblock'])('owns only its %s mount and releases it once', (kind) => {
    const { container, sibling, library, mount, charts, registry, observers } = fixture();
    const controller = new AbortController();
    const cleanup = mount({
      ...(kind === 'codeblock' ? { type: 'codeblock', options: option, table: undefined } : {}),
      signal: controller.signal,
    });
    const chartRoot = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
    expect(library.init).toHaveBeenCalledTimes(1);
    expect(library.init).toHaveBeenCalledWith(
      chartRoot,
      null,
      expect.objectContaining({ renderer: 'svg', width: undefined, height: undefined }),
    );
    expect(chartRoot.getAttribute('part')).toBe('chart');
    if (kind === 'table') expect(JSON.parse(chartRoot.dataset.tableData!)).toEqual(table);
    expect(charts[0].setOption).toHaveBeenCalledWith(
      expect.objectContaining({ series: [expect.objectContaining({ type: 'line', data: [1] })] }),
      true,
    );
    controller.abort();
    cleanup();
    cleanup();
    expect(charts[0].dispose).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild).toBe(sibling);
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(library.init).toHaveBeenCalledTimes(1);
  });

  it.each(['table', 'codeblock'])('does not mount an already cancelled %s revision', (kind) => {
    const { container, sibling, mount, library, observers } = fixture();
    const controller = new AbortController();
    controller.abort();
    mount({
      ...(kind === 'codeblock' ? { type: 'codeblock', options: option, table: undefined } : {}),
      signal: controller.signal,
    })();
    expect(library.init).not.toHaveBeenCalled();
    expect(observers).toHaveLength(0);
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild).toBe(sibling);
  });

  it.each(['table', 'codeblock'])('coalesces %s layout bursts and cancels pending resize on teardown', (kind) => {
    vi.useFakeTimers();
    const { mount, charts, observers } = fixture();
    const cleanup = mount(kind === 'codeblock' ? { type: 'codeblock', options: option, table: undefined } : {});
    for (let frame = 0; frame < 24; frame++) {
      observers[0].notify();
      vi.advanceTimersByTime(16);
    }
    expect(charts[0].resize).not.toHaveBeenCalled();
    // An export may replace the chart while a resize is pending.
    window.dispatchEvent(new Event('cherry:export:done'));
    vi.advanceTimersByTime(100);
    expect(charts[0].resize).not.toHaveBeenCalled();
    expect(charts[1].resize).toHaveBeenCalledOnce();
    observers[0].notify();
    cleanup();
    vi.advanceTimersByTime(100);
    expect(charts[1].resize).toHaveBeenCalledOnce();
  });

  it.each(['table', 'codeblock'])(
    'resizes and disposes the current %s instance after export rebuilds',
    async (kind) => {
      const { mount, charts, registry, observers, library, addListener, removeListener, disconnectTheme } = fixture();
      const cleanup = mount(kind === 'codeblock' ? { type: 'codeblock', options: option, table: undefined } : {});
      for (let revision = 1; revision <= 3; revision += 1) {
        window.dispatchEvent(new Event('cherry:export:done'));
        expect(charts).toHaveLength(revision + 1);
        expect(charts[revision - 1].isDisposed()).toBe(true);
        expect(charts[revision].setOption).toHaveBeenCalledWith(
          expect.objectContaining({ series: [expect.objectContaining({ type: 'line', data: [1] })] }),
          true,
        );
        observers[0].notify();
        await vi.waitFor(() => expect(charts[revision].resize).toHaveBeenCalledTimes(1));
      }
      cleanup();
      cleanup();
      expect(registry.size).toBe(0);
      charts.forEach((chart) => expect(chart.dispose).toHaveBeenCalledTimes(1));
      window.dispatchEvent(new Event('cherry:export:done'));
      expect(library.init).toHaveBeenCalledTimes(4);
      observers[0].notify();
      expect(charts[3].resize).toHaveBeenCalledTimes(1);
      expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
      expect(disconnectTheme).toHaveBeenCalledTimes(1);
      addListener.mock.calls
        .filter(([name]) => name === 'cherry:export:done')
        .forEach(([name, handler]) => expect(removeListener).toHaveBeenCalledWith(name, handler));
    },
  );

  it.each(['table', 'codeblock'])(
    'transforms a fresh %s option on every rebuild, including after theme changes',
    async (kind) => {
      const { container, root, mount, registry } = fixture();
      const code = { title: { text: 'Original' }, series: [{ type: 'line', data: [1] }] };
      let increment = 10;
      const transformOption: NonNullable<ChartMountOptions['transformOption']> = vi.fn((options) => {
        const series = Array.isArray(options.series) ? options.series[0] : options.series;
        if (series?.type === 'line') series.data = [Number(series.data?.[0]) + increment];
        return kind === 'table' ? options : undefined;
      });
      mount({
        ...(kind === 'codeblock'
          ? { type: 'codeblock', options: code, table: undefined }
          : { options: { title: 'Original' } }),
        transformOption,
      });
      const element = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
      const current = () => registry.get(element)!;
      const expectData = (value: number) =>
        expect(current().setOption).toHaveBeenCalledWith(
          expect.objectContaining({
            title: expect.objectContaining({ text: 'Original' }),
            series: [expect.objectContaining({ type: 'line', data: [value] })],
          }),
          true,
        );
      expectData(11);
      if (kind === 'table') expect(JSON.parse(element.dataset.tableData!)).toEqual(table);
      root.classList.replace('theme__default', 'theme__dark');
      await Promise.resolve();
      expect(transformOption).toHaveBeenCalledTimes(1);
      expect(
        current()
          .setOption.mock.calls.slice(1)
          .every(([value]) => !JSON.stringify(value).includes('"data"')),
      ).toBe(true);
      increment = 20;
      window.dispatchEvent(new Event('cherry:export:done'));
      expectData(21);
      window.dispatchEvent(new Event('cherry:export:done'));
      expectData(21);
      expect(transformOption).toHaveBeenCalledTimes(3);
      expect(code.series[0].data).toEqual([1]);
      if (kind === 'table') {
        expect(current().getOption().tooltip).toEqual(expect.objectContaining({ formatter: expect.any(Function) }));
      }
    },
  );

  it.each(['table', 'codeblock'])(
    'reports a failed %s transform while retaining the last option and source',
    (kind) => {
      const { container, mount, registry } = fixture();
      const error = new Error('Business data unavailable');
      let fail = false;
      const source = { title: { text: 'Kept' }, series: [{ type: 'line', data: [1] }] };
      const onError = vi.fn(() => {
        throw new Error('Reporter failed');
      });
      const cleanup = mount({
        ...(kind === 'codeblock' ? { type: 'codeblock', options: source, table: undefined } : {}),
        onError,
        transformOption: (options) => {
          if (fail) throw error;
          const series = Array.isArray(options.series) ? options.series[0] : options.series;
          if (series?.type === 'line') series.data = [17];
        },
      });
      const element = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
      const originalDataset = element.dataset.tableData;
      registry.get(element)!.setOption.mockClear();
      fail = true;
      window.dispatchEvent(new Event('cherry:export:done'));
      expect(onError).toHaveBeenCalledExactlyOnceWith(error);
      expect(registry.get(element)!.setOption).toHaveBeenCalledWith(
        expect.objectContaining({
          series: [expect.objectContaining({ data: [17] })],
        }),
        true,
      );
      expect(source.series[0].data).toEqual([1]);
      expect(element.dataset.tableData).toBe(originalDataset);
      cleanup();
      window.dispatchEvent(new Event('cherry:export:done'));
      expect(onError).toHaveBeenCalledTimes(1);
    },
  );

  it('lets the initial transform failure reach the renderer boundary exactly once', () => {
    const { mount, container, sibling, registry } = fixture();
    const error = new Error('Initial transform failed');
    const onError = vi.fn();
    expect(() =>
      mount({
        transformOption: () => {
          throw error;
        },
        onError,
      }),
    ).toThrow(error);
    expect(onError).not.toHaveBeenCalled();
    expect(registry.size).toBe(0);
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild).toBe(sibling);
  });

  it('cleans an instance whose initial setOption fails before Cherry tracks it', () => {
    const { mount, library, charts, registry, container, sibling } = fixture();
    const init = library.init.getMockImplementation()!;
    library.init.mockImplementationOnce((element) => {
      const chart = init(element);
      chart.setOption.mockImplementationOnce(() => {
        throw new Error('Invalid options');
      });
      return chart;
    });
    expect(() => mount()).toThrow('Invalid options');
    expect(charts[0].dispose).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
    expect(container.firstElementChild).toBe(sibling);
    expect(container.children).toHaveLength(1);
  });

  it('keeps another mount alive when one chart is destroyed', () => {
    const { root, mount, echarts, charts, registry } = fixture();
    const other = root.appendChild(document.createElement('div'));
    const cleanup = mount();
    const cleanupOther = mountCherryChart(other, { echarts, type: 'line', options: {}, table });
    cleanups.push(cleanupOther);
    cleanup();
    expect(registry.size).toBe(1);
    expect(charts[1].isDisposed()).toBe(false);
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(charts).toHaveLength(3);
    expect(charts[2].isDisposed()).toBe(false);
    cleanupOther();
    expect(registry.size).toBe(0);
  });

  it.each([0, 1])('keeps the sibling chart alive when mount %i is removed after a shared export', (removed) => {
    const { root, container, mount, echarts, registry } = fixture();
    const other = root.appendChild(document.createElement('div'));
    const cleanupFirst = mount();
    const cleanupSecond = mountCherryChart(other, { echarts, type: 'line', options: {}, table });
    cleanups.push(cleanupSecond);
    const mounts = [
      container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!,
      other.firstElementChild as HTMLElement,
    ];
    const release = [cleanupFirst, cleanupSecond];
    window.dispatchEvent(new Event('cherry:export:done'));
    const survivor = registry.get(mounts[1 - removed])!;
    release[removed]();
    expect(survivor.isDisposed()).toBe(false);
    expect(registry.get(mounts[1 - removed])).toBe(survivor);
    expect(registry.size).toBe(1);
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(registry.get(mounts[1 - removed])?.isDisposed()).toBe(false);
    release[1 - removed]();
    expect(registry.size).toBe(0);
  });

  it('cancels pending map requests, including export rebuilds, on explicit cleanup', async () => {
    const { mount, library, registry } = fixture();
    const pending: Array<{ signal: AbortSignal; resolve(value: Response): void }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((resolve) => pending.push({ signal: init.signal!, resolve })),
      ),
    );
    const onError = vi.fn();
    const transformOption = vi.fn(() => {
      throw new Error('Cancelled map');
    });
    const cleanup = mount({ type: 'map', options: { mapDataSource: 'china' }, onError, transformOption });
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(pending).toHaveLength(1);
    cleanup();
    expect(registry.size).toBe(0);
    pending.forEach(({ signal, resolve }) => {
      expect(signal.aborted).toBe(true);
      resolve(new Response(JSON.stringify({ type: 'FeatureCollection', features: [] })));
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(library.registerMap).not.toHaveBeenCalled();
    expect(transformOption).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(library.init).toHaveBeenCalledTimes(2);
  });

  it('does not require ResizeObserver to release a chart', () => {
    const { mount, charts, registry } = fixture();
    vi.stubGlobal('ResizeObserver', undefined);
    const cleanup = mount();
    cleanup();
    expect(charts[0].dispose).toHaveBeenCalledTimes(1);
    expect(registry.size).toBe(0);
  });

  it('uses the injected map registry without modifying a different global ECharts', async () => {
    const { mount, library, charts } = fixture();
    const globalLibrary = { getMap: vi.fn(), registerMap: vi.fn() };
    vi.stubGlobal('echarts', globalLibrary);
    const maps = new Set<string>();
    library.getMap.mockImplementation((name) => (maps.has(name) ? {} : undefined));
    library.registerMap.mockImplementation((name) => {
      maps.add(name);
    });
    const data = { type: 'FeatureCollection', features: [] };
    const fetchMap = vi.fn().mockResolvedValue({ ok: true, json: async () => data });
    vi.stubGlobal('fetch', fetchMap);
    mount({
      type: 'map',
      options: { mapDataSource: 'china' },
      table: {
        header: ['Province', 'Value'],
        rows: [['北京', '10']],
        colLength: 2,
        rowLength: 1,
      },
    });
    await vi.waitFor(() =>
      expect(charts[0].getOption().series).toEqual([
        expect.objectContaining({ type: 'map', map: 'china', data: [{ name: '北京市', value: 10 }] }),
      ]),
    );
    expect(library.registerMap).toHaveBeenCalledWith('china', data);
    expect(globalLibrary.getMap).not.toHaveBeenCalled();
    expect(globalLibrary.registerMap).not.toHaveBeenCalled();
    expect(Reflect.get(window, 'echarts')).toBe(globalLibrary);
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(fetchMap).toHaveBeenCalledTimes(1);
  });

  it('transforms map data when the deferred map resolves and again on export', async () => {
    const { container, mount, library, registry } = fixture();
    library.registerMap.mockImplementation(() => library.getMap.mockReturnValue({}));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: 'FeatureCollection', features: [] }) }),
    );
    const transformOption: NonNullable<ChartMountOptions['transformOption']> = vi.fn((options) => {
      const series = Array.isArray(options.series) ? options.series[0] : options.series;
      if (series?.type === 'map') series.data = [{ name: '北京市', value: 42 }];
    });
    mount({
      type: 'map',
      options: { mapDataSource: 'china' },
      table: { header: ['Province', 'Value'], rows: [['北京', '10']], colLength: 2, rowLength: 1 },
      transformOption,
    });
    expect(transformOption).not.toHaveBeenCalled();
    const element = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
    const expectData = () => {
      expect(registry.get(element)?.getOption().series).toEqual([
        expect.objectContaining({ type: 'map', map: 'china', data: [{ name: '北京市', value: 42 }] }),
      ]);
    };
    await vi.waitFor(expectData);
    window.dispatchEvent(new Event('cherry:export:done'));
    expectData();
    expect(transformOption).toHaveBeenCalledTimes(2);
  });

  it('reports a deferred first map transform failure and retries without refetching', async () => {
    const { container, mount, library, registry } = fixture();
    library.registerMap.mockImplementation(() => library.getMap.mockReturnValue({}));
    const fetchMap = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ type: 'FeatureCollection', features: [] }) });
    vi.stubGlobal('fetch', fetchMap);
    const error = new Error('Map transform failed');
    let failing = true;
    const onError = vi.fn(() => {
      throw new Error('Reporter failed');
    });
    mount({
      type: 'map',
      options: { mapDataSource: 'china' },
      onError,
      transformOption(value) {
        if (failing) throw error;
        return value;
      },
    });
    const element = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
    await vi.waitFor(() => expect(element.dataset.mapStatus).toBe('failed'));
    expect(onError).toHaveBeenCalledExactlyOnceWith(error);
    const status = registry.get(element)!.getOption();
    expect(status.title).toEqual(expect.objectContaining({ text: cherryChartLocale.mapChartError }));
    const retry = status.graphic as { style: { text: string }; onclick(): void };
    expect(retry.style.text).toBe(cherryChartLocale.mapChartRetry);
    failing = false;
    retry.onclick();
    expect(element.dataset.mapStatus).toBe('success');
    expect(registry.get(element)!.getOption().series).toEqual([expect.objectContaining({ type: 'map' })]);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(fetchMap).toHaveBeenCalledTimes(1);
  });

  it('does not repaint a deferred map when the error callback releases its mount', async () => {
    const { container, mount, library, charts, registry } = fixture();
    library.registerMap.mockImplementation(() => library.getMap.mockReturnValue({}));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ type: 'FeatureCollection', features: [] }) }),
    );
    const error = new Error('Map transform failed');
    const onError = vi.fn(() => cleanup());
    const cleanup: () => void = mount({
      type: 'map',
      options: { mapDataSource: 'china' },
      onError,
      transformOption() {
        throw error;
      },
    });
    const element = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
    await vi.waitFor(() => expect(onError).toHaveBeenCalledExactlyOnceWith(error));
    expect(registry.size).toBe(0);
    expect(container.contains(element)).toBe(false);
    expect(
      charts[0].setOption.mock.calls.some(
        ([value]) => (value.title as { text?: string } | undefined)?.text === cherryChartLocale.mapChartError,
      ),
    ).toBe(false);
  });

  it('tries fallback map sources and retries failures with the same owned cancellation signal', async () => {
    const { container, mount, library } = fixture();
    const fetchMap = vi.fn().mockRejectedValue(new Error('Network unavailable'));
    vi.stubGlobal('fetch', fetchMap);
    mount({ type: 'map', options: { mapDataSource: 'china' } });
    const chartRoot = container.querySelector<HTMLElement>('.cherry-echarts-wrapper')!;
    await vi.waitFor(() => expect(chartRoot.dataset.mapStatus).toBe('failed'));
    expect(fetchMap).toHaveBeenCalledTimes(3);
    const chart = library.getInstanceByDom(chartRoot)!;
    const retry = (chart.getOption().graphic as { onclick(): void }).onclick;
    fetchMap.mockResolvedValue({ ok: true, json: async () => ({ type: 'FeatureCollection', features: [] }) });
    library.registerMap.mockImplementation(() => {
      library.getMap.mockReturnValue({});
    });
    retry();
    await vi.waitFor(() => expect(chartRoot.dataset.mapStatus).toBe('success'));
    expect(fetchMap).toHaveBeenCalledTimes(4);
    expect(fetchMap.mock.calls[0][1].signal).toBe(fetchMap.mock.calls[3][1].signal);
  });

  it('keeps map cancellation independent between sibling mounts after export', async () => {
    const { root, mount, echarts, library } = fixture();
    const pending: Array<{ signal: AbortSignal; resolve(value: Response): void }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((resolve) => pending.push({ signal: init.signal!, resolve })),
      ),
    );
    const settings = { type: 'map', options: { mapDataSource: 'china' } };
    const cleanupFirst = mount(settings);
    const other = root.appendChild(document.createElement('div'));
    const cleanupSecond = mountCherryChart(other, { echarts, table, ...settings });
    cleanups.push(cleanupSecond);
    window.dispatchEvent(new Event('cherry:export:done'));
    expect(pending).toHaveLength(2);
    expect(pending[0].signal).not.toBe(pending[1].signal);
    cleanupFirst();
    expect(pending.map(({ signal }) => signal.aborted)).toEqual([true, false]);
    cleanupSecond();
    pending.forEach(({ signal, resolve }) => {
      expect(signal.aborted).toBe(true);
      resolve(new Response(JSON.stringify({ type: 'FeatureCollection', features: [] })));
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(library.registerMap).not.toHaveBeenCalled();
  });
});
