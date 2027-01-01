import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  commitNativeInput,
  createEditableLabel,
  createNodeAction,
  isNativeInputCommit,
  syncNativeInputValue,
} from '../src/wysiwyg/node-view-utils.js';

afterEach(() => document.body.replaceChildren());

describe('native input ownership', () => {
  it('retains a canonicalized local draft and caret across unchanged model updates', () => {
    let input: HTMLInputElement;
    input = createEditableLabel(
      '',
      'Before',
      '',
      false,
      (draft) => {
        const value = draft.trim();
        syncNativeInputValue(input, value);
      },
      () => {},
      new window.AbortController().signal,
    );
    document.body.append(input);
    input.focus();
    input.value = ' Remote ';
    input.setSelectionRange(3, 3);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    syncNativeInputValue(input, 'Remote');
    expect(input.value).toBe(' Remote ');
    expect(input.selectionStart).toBe(3);
    input.blur();
    expect(input.value).toBe('Remote');
  });

  it('accepts incoming labels while focused and never commits an old draft on blur', () => {
    const commit = vi.fn((value: string) => value);
    const input = createEditableLabel('', 'Before', '', false, commit, () => {}, new window.AbortController().signal);
    document.body.append(input);
    input.focus();
    syncNativeInputValue(input, 'Remote');
    expect(input.value).toBe('Remote');
    expect(document.activeElement).toBe(input);
    input.blur();
    expect(input.value).toBe('Remote');
    expect(commit).not.toHaveBeenCalled();
  });

  it('applies the same model boundary to source text inside a Shadow Root', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const source = document.createElement('code');
    source.contentEditable = 'true';
    source.tabIndex = 0;
    root.append(source);
    syncNativeInputValue(source, 'x');
    source.focus();
    source.textContent = 'x + 1 ';
    commitNativeInput(source, () => syncNativeInputValue(source, 'x + 1'));
    syncNativeInputValue(source, 'x + 1');
    expect(source.textContent).toBe('x + 1 ');
    syncNativeInputValue(source, 'y + 2');
    expect(source.textContent).toBe('y + 2');
    expect(root.activeElement).toBe(source);
  });

  it('releases retained input and action handlers when their view lifetime ends', () => {
    const lifetime = new window.AbortController();
    const commit = vi.fn();
    const historyBoundary = vi.fn();
    const action = vi.fn();
    const input = createEditableLabel('', 'Before', '', false, commit, historyBoundary, lifetime.signal);
    const button = createNodeAction('Action', 'Action', action, false, lifetime.signal);
    document.body.append(input, button);
    input.value = 'After';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('focus'));
    button.click();
    lifetime.abort();
    lifetime.abort();
    input.remove();
    button.remove();

    input.value = 'Retired draft';
    for (const type of ['input', 'focus', 'blur']) input.dispatchEvent(new Event(type));
    button.click();
    const down = new MouseEvent('mousedown', { cancelable: true });
    button.dispatchEvent(down);
    const pointer = vi.fn();
    input.addEventListener('pointerdown', pointer);
    input.dispatchEvent(new Event('pointerdown'));

    expect(commit).toHaveBeenCalledExactlyOnceWith('After');
    expect(historyBoundary).toHaveBeenCalledOnce();
    expect(action).toHaveBeenCalledOnce();
    expect(input.value).toBe('Retired draft');
    expect(down.defaultPrevented).toBe(false);
    expect(pointer).toHaveBeenCalledOnce();
  });

  it('scopes nested commits to their input without blocking another focused owner', () => {
    const first = document.createElement('input');
    const second = document.createElement('input');
    document.body.append(first, second);
    syncNativeInputValue(first, 'First');
    syncNativeInputValue(second, 'Second');
    second.focus();
    commitNativeInput(first, () => {
      commitNativeInput(first, () => expect(isNativeInputCommit(first)).toBe(true));
      expect(isNativeInputCommit(first)).toBe(true);
      expect(isNativeInputCommit(second)).toBe(false);
      syncNativeInputValue(second, 'Remote');
    });
    expect(isNativeInputCommit(first)).toBe(false);
    expect(second.value).toBe('Remote');
    expect(document.activeElement).toBe(second);
  });

  it('releases ownership when a commit throws so later model updates can recover', () => {
    const input = document.createElement('input');
    document.body.append(input);
    syncNativeInputValue(input, 'Before');
    input.focus();
    expect(() =>
      commitNativeInput(input, () => {
        throw new Error('Rejected');
      }),
    ).toThrow('Rejected');
    expect(isNativeInputCommit(input)).toBe(false);
    syncNativeInputValue(input, 'Recovered');
    expect(input.value).toBe('Recovered');
  });
});
