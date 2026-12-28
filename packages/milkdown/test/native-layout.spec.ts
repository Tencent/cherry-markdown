import { describe, expect, it } from 'vite-plus/test';
import {
  imageAltText,
  imageLayoutState,
  readMermaidLayout,
  replaceImageAltText,
  updateImageLayout,
  updateMermaidLayout,
} from '../src/native-layout';

describe('native Cherry layout directives', () => {
  it('uses the same Unicode boundaries when reading and toggling image directives', () => {
    const text = '狗#left中文#100px宽#B猫';
    const alt = text + '#100px#B#left';
    expect(imageAltText(alt)).toBe(text);
    expect(imageLayoutState(text)).toMatchObject({ border: false, alignment: '' });
    expect(imageLayoutState(alt)).toMatchObject({ border: true, alignment: 'left' });
    const cleared = updateImageLayout(alt, { type: 'border' });
    expect(cleared).toBe(text + '#100px#left');
    expect(updateImageLayout(cleared, { type: 'border' })).toBe(text + '#100px#left#B');
  });

  it('preserves literal hashtags and the original spacing when the description is unchanged', () => {
    const alt = 'dog#Blue#RIGHT #100px #B #right';
    expect(imageAltText(alt)).toBe('dog#Blue#RIGHT');
    expect(replaceImageAltText(alt, imageAltText(alt))).toBe(alt);
    expect(updateImageLayout(alt, { type: 'left' })).toBe('dog#Blue#RIGHT #100px #B #left');
  });

  it('updates image size without losing decorations or alignment', () => {
    expect(updateImageLayout('dog#100px#80px#B#S#center', { width: 160, height: 120 })).toBe(
      'dog#160px#120px#B#S#center',
    );
    expect(updateImageLayout('dog#B#center', { type: 'border' })).toBe('dog#center');
    expect(updateImageLayout('dog#S#center', { type: 'right' })).toBe('dog#S#right');
    expect(imageAltText('dog#160px#120px#B#center')).toBe('dog');
    expect(replaceImageAltText('dog#160px#120px#B#center', 'updated dog')).toBe('updated dog#160px#120px#B#center');
    expect(updateImageLayout('dog', { width: '60%', height: 'auto' })).toBe('dog#60%#auto');
    expect(imageLayoutState('dog#60%#auto#B#S#float-left')).toEqual({
      alignment: 'float-left',
      border: true,
      shadow: true,
      radius: false,
    });
  });

  it('preserves escaped and inline code directives when editing image layout', () => {
    const alt = 'dog \\#B \\#left \\#100px `#S`';
    expect(imageLayoutState(alt)).toEqual({ alignment: '', border: false, shadow: false, radius: false });
    expect(imageAltText(alt + '#R')).toBe(alt);
    expect(replaceImageAltText(alt + '#R', 'cat')).toBe('cat#R');
    expect(updateImageLayout(alt + '#B', { type: 'border' })).toBe(alt);
    expect(updateImageLayout('x #B#Blue', { type: 'border' })).toBe('x #Blue');
    expect(updateImageLayout('x \\ #B', { type: 'border' })).toBe('x \\ ');
    expect(imageAltText('x \\ #B')).toBe('x \\ ');
    expect(replaceImageAltText('x #B', 'x \\')).toBe('x \\ #B');
    expect(updateImageLayout('x #B 说明 #S', { type: 'border' })).toBe('x 说明 #S');
  });

  it('updates only the Mermaid fence layout and preserves source', () => {
    const source = '```mermaid #100px #center\ngraph LR\nA-->B\n```';
    expect(readMermaidLayout(source)).toEqual({ width: '100px', height: '', alignment: 'center' });
    expect(updateMermaidLayout(source, { width: 240, height: 160 })).toBe(
      '```mermaid #240px #160px #center\ngraph LR\nA-->B\n```',
    );
    expect(updateMermaidLayout(source, { type: 'float-right' })).toBe(
      '```mermaid #100px #float-right\ngraph LR\nA-->B\n```',
    );
  });
});
