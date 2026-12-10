import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import Editor from '../../../src/Editor';
import WordCount from '../../../src/toolbars/hooks/WordCount';
import { createMenuContext } from '../../helpers/menu';

const storageKey = 'cherry-wordCountState';

function mountWordCount(markdown?: string) {
  vi.useFakeTimers();
  const context = createMenuContext();
  Object.assign(context.editor, {
    wordCount: (type: number) =>
      markdown === undefined
        ? { characters: 4, words: 1, lines: 1 }
        : Editor.prototype.wordCount.call({ $cherry: { getMarkdown: () => markdown } }, type),
  });
  const counter = new WordCount(context.cherry as never);
  const button = document.createElement('button');
  counter.afterInit(button);
  vi.advanceTimersByTime(10);
  return { counter, button };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.removeItem(storageKey);
});

describe('word count preferences', () => {
  it('renders and switches modes when storage is unavailable', () => {
    const blocked = () => {
      throw new DOMException('Storage is unavailable', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });

    const { counter, button } = mountWordCount();
    expect(button.textContent).toBe('wordCount');
    expect(counter.onClick('unchanged')).toBe('unchanged');
    expect(button.textContent).toContain('wordCountC 4');
  });

  it('uses the default button label when the stored mode is invalid', () => {
    localStorage.setItem(storageKey, '7');
    const { button } = mountWordCount();
    expect(button.textContent).toBe('wordCount');
  });

  it('restores a valid mode and persists subsequent changes', () => {
    localStorage.setItem(storageKey, '1');
    const { counter, button } = mountWordCount();
    expect(button.textContent).toContain('wordCountC 4');
    counter.onClick('unchanged');
    expect(localStorage.getItem(storageKey)).toBe('2');
  });
});

describe('word count lines', () => {
  it.each([
    ['first\n\n  \nlast\n', 5],
    ['first\r\n\r\nlast', 3],
    ['', 1],
  ])('shows the actual number of lines in %j', (markdown, lines) => {
    localStorage.setItem(storageKey, '1');
    const { button } = mountWordCount(markdown);
    expect(button.textContent).toContain(`wordCountL ${lines}`);
  });
});
