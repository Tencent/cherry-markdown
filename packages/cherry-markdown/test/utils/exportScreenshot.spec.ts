import { afterEach, describe, expect, it, vi } from 'vitest';
import html2canvas from 'html2canvas';
import { exportScreenShot } from '../../src/utils/export';

vi.mock('html2canvas', () => ({ default: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  document.body.style.overflow = '';
  document.body.replaceChildren();
});

describe('exportScreenShot', () => {
  it('restores the page and reports an error when image rendering fails', async () => {
    const preview = document.createElement('div');
    document.body.appendChild(preview);
    document.body.style.overflow = 'hidden';
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const reportError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = new Error('Could not render preview');
    vi.mocked(html2canvas).mockRejectedValueOnce(error);

    exportScreenShot(preview, 'preview');
    expect(document.querySelector('.cherry-export-wrapper')).not.toBeNull();

    await vi.waitFor(() => {
      expect(document.querySelector('.cherry-export-wrapper')).toBeNull();
      expect(document.body.style.overflow).toBe('hidden');
      expect(reportError).toHaveBeenCalledWith('Failed to export a screenshot:', error);
    });
  });
});
