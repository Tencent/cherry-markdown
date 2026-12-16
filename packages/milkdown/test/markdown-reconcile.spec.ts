import { describe, expect, it, vi } from 'vite-plus/test';
import { reconcileSerializedMarkdown } from '../src/markdown-reconcile';

describe('source reconciliation', () => {
  it('rejects a unique textual match when it refers to a different document block', () => {
    const matchesDocument = vi.fn(() => false);
    expect(
      reconcileSerializedMarkdown('raw repeated', 'normalized repeated', 'normalized changed', matchesDocument),
    ).toBe('normalized changed');
    expect(matchesDocument).toHaveBeenCalledWith('raw changed');
  });

  it('does not reparse unchanged source or already canonical source', () => {
    const matchesDocument = vi.fn();
    expect(reconcileSerializedMarkdown('Original', 'Canonical', 'Canonical', matchesDocument)).toBe('Original');
    expect(reconcileSerializedMarkdown('Canonical', 'Canonical', 'Changed', matchesDocument)).toBe('Changed');
    expect(matchesDocument).not.toHaveBeenCalled();
  });

  it('preserves source and undo when serialization moves a footnote past the edited paragraph', () => {
    const definition = '[^note]: Definition\n\n';
    const original = `* Unchanged\n\n${definition}Last paragraph`;
    const previous = `- Unchanged\n\nLast paragraph\n\n${definition}`;
    const edited = original + ' updated';
    const next = previous.replace('Last paragraph', 'Last paragraph updated');

    expect(reconcileSerializedMarkdown(original, previous, next, (candidate) => candidate === edited)).toBe(edited);
    expect(reconcileSerializedMarkdown(edited, next, previous, (candidate) => candidate === original)).toBe(original);
  });
});
