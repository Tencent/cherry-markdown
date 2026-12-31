import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import Image from '../../../src/core/hooks/Image';
import image, { imageChanges, parseAlt } from '../../../src/utils/image';
import UrlCache from '../../../src/UrlCache';

interface ImageConfig {
  videoWrapper?: (url: string, type: string, html: string) => string;
}

function createImage(
  config: ImageConfig = {},
  beforeImageMounted?: (srcProp: string, source: string) => { srcProp?: string; src?: string },
) {
  const urlProcessor = vi.fn((url: string, type: string) => `${type}/${url}`);
  const hook = new Image({ config, globalConfig: {} });
  Object.defineProperty(hook, '$engine', {
    value: {
      urlProcessor,
      $cherry: {
        options: {
          callback: beforeImageMounted ? { beforeImageMounted } : {},
        },
      },
    },
  });
  return { hook, urlProcessor };
}

function render(hook: Image, markdown: string) {
  return UrlCache.restoreAll(hook.makeHtml(markdown));
}

describe('core/hooks/Image', () => {
  beforeEach(() => {
    vi.stubGlobal('BUILD_ENV', 'production');
    UrlCache.clear();
  });

  it('uses the same directive boundaries for rendering, layout state and source edits', () => {
    const prefix = '猫🐈 \\#B `#left` #Blue ';
    const raw = `${prefix}#20px#auto#S#right`;
    const parsed = parseAlt(raw);
    expect(parsed.text).toBe(prefix);
    expect(parsed.start).toBe(prefix.length);
    expect(parsed.ranges.map(({ from, to }) => raw.slice(from, to))).toEqual(['#20px', '#auto', '#S', '#right']);
    expect(image.layoutState(raw)).toEqual({ alignment: 'right', border: false, shadow: true, radius: false });
    expect(imageChanges(raw, { size: '#60%' })[0]).toMatchObject({ from: prefix.length, insert: '#60%' });
    const { hook } = createImage();
    const html = render(hook, '![猫 #20px#auto#S#right](cat.png)');
    expect(html).toContain('width:20px;height:auto;');
    expect(html).toContain('cherry-img-deco-shadow cherry-img-align-right');
  });

  it('renders image source, alt text, and title through the URL processor', () => {
    const { hook, urlProcessor } = createImage();
    const html = render(hook, 'before ![A < B](https://example.com/a%20b.png "A title") after');

    expect(html).toContain('before <img src="image/https://example.com/a%20b.png"');
    expect(html).toContain('alt="A &lt; B"');
    expect(html).toContain('title="A title"');
    expect(html).toContain('/> after');
    expect(urlProcessor).toHaveBeenCalledWith('https://example.com/a%20b.png', 'image');
  });

  it('keeps descriptive hashtags separate from layout directives', () => {
    const { hook } = createImage();
    const alt = 'dog#Blue#RIGHT#Shadow#leftover#100pxwide#right-aligned#left中文#B猫#100px宽';
    expect(render(hook, `![${alt}](image.png)`)).not.toMatch(/cherry-img-(deco|align)|width:100px/);
  });

  it('recognizes adjacent layout directives after a descriptive hashtag', () => {
    const { hook } = createImage();
    const html = render(hook, '![dog#centered#left#B#100px#200px](image.png)');
    expect(html).toContain('cherry-img-align-left');
    expect(html).toContain('cherry-img-deco-border');
    expect(html).toContain('width:100px;height:200px;');
  });

  it('renders size, decoration, alignment, and explicit attributes', () => {
    const { hook } = createImage();
    const html = render(
      hook,
      '![preview #300px #200px #border #shadow #radius #center](image.png){loading=lazy width=50 data-name=a&b}',
    );

    expect(html).toContain('style="width:300px;height:200px;');
    expect(html).toContain('border:1px solid #888888');
    expect(html).toContain('box-shadow:0 2px 15px -5px');
    expect(html).toContain('border-radius: 15px');
    expect(html).toContain('transform:translateX(-50%)');
    expect(html).toContain('cherry-img-deco-border');
    expect(html).toContain('cherry-img-deco-shadow');
    expect(html).toContain('cherry-img-deco-radius');
    expect(html).toContain('cherry-img-align-center');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('width="50"');
    expect(html).toContain('data-name="a&amp;b"');
  });

  it('allows beforeImageMounted to replace the source attribute and URL', () => {
    const beforeImageMounted = vi.fn(() => ({ srcProp: 'data-src', src: 'lazy image.png' }));
    const { hook, urlProcessor } = createImage({}, beforeImageMounted);
    const html = render(hook, '![lazy](original.png)');

    expect(beforeImageMounted).toHaveBeenCalledWith('src', 'original.png');
    expect(urlProcessor).toHaveBeenCalledWith('lazy image.png', 'image');
    expect(html).toContain('data-src="image/lazy%20image.png"');
    expect(html).not.toContain(' src=');
  });

  it('falls back to the original source values when the mount callback returns an empty result', () => {
    const { hook } = createImage({}, () => ({}));

    expect(render(hook, '![fallback](original.png)')).toContain('src="image/original.png"');
  });

  it('leaves unresolved image references and escaped image syntax unchanged', () => {
    const { hook } = createImage();

    expect(render(hook, '![missing][reference]')).toBe('![missing][reference]');
    expect(render(hook, '\\![escaped](image.png)')).toBe('\\![escaped](image.png)');
    expect(render(hook, 'plain text')).toBe('plain text');
  });

  it('保留单行描述中右括号之后的嵌套图片文字和标题', () => {
    const { hook } = createImage();
    const html = render(hook, '![a [b] ![c] d](photo(1).png "caption")');
    expect(html).toContain('alt="a [b] ![c] d"');
    expect(html).toContain('title="caption"');
  });

  it('renders empty image alt text without adding optional attributes', () => {
    const { hook } = createImage();
    const html = render(hook, '![](image.png)');

    expect(html).toContain('alt=""');
    expect(html).not.toContain(' title=');
    expect(html).not.toContain(' style=');
    expect(html).not.toContain(' class=');
  });

  it.each(['video', 'audio'])('renders %s media with controls, title, and escaped alt text', (type) => {
    const { hook, urlProcessor } = createImage();
    const html = render(hook, `!${type}[A < B](media%20file.mp4 "Media title")`);

    expect(html).toContain(`<${type} src="${type}/media%20file.mp4"`);
    expect(html).toContain('title="&quot;Media title&quot;"');
    expect(html).toContain('controls="controls">A &lt; B');
    expect(html).toContain(`</${type}>`);
    expect(urlProcessor).toHaveBeenCalledWith('media%20file.mp4', type);
  });

  it('renders video poster and wrapper configuration', () => {
    const videoWrapper = vi.fn(
      (url: string, type: string, html: string) => `<figure data-url="${url}" data-type="${type}">${html}</figure>`,
    );
    const { hook } = createImage({ videoWrapper });
    const html = render(hook, '!video[Demo #400px #right](movie.mp4){poster=poster image.jpg}');

    expect(videoWrapper).toHaveBeenCalledWith('movie.mp4', 'video', expect.stringContaining('<video'));
    expect(html).toContain('<figure data-url="movie.mp4" data-type="video">');
    expect(html).toContain('poster="poster%20image.jpg"');
    expect(html).toContain('style="width:400px;');
    expect(html).toContain('cherry-img-align-right');
  });

  it('renders media with empty alt text and no wrapper', () => {
    const { hook } = createImage();
    const html = render(hook, '!audio[](sound.mp3)');

    expect(html).toContain('<audio src="audio/sound.mp3"');
    expect(html).toContain('controls="controls"></audio>');
    expect(html).not.toContain('title=');
  });

  it('renders an image whose alt text wraps onto the next line', () => {
    const { hook } = createImage();
    const html = render(hook, '![a fun cartoon logo made of glob\ncharacters](logo.png)');

    expect(html).toContain('<img src="image/logo.png"');
    expect(html).toContain('alt="a fun cartoon logo made of glob characters"');
    expect(html).not.toContain('\n');
  });

  it('renders a wrapped-alt image inside a link and wrapped-alt media', () => {
    const { hook } = createImage();
    const badge = render(hook, '[![npm\n  version](badge.svg)](https://example.com)');
    const video = render(hook, '!video[a short\ndemo](movie.mp4)');

    expect(badge).toMatch(/^\[<img src="image\/badge\.svg"/);
    expect(badge).toContain('alt="npm version"');
    expect(badge).toContain('](https://example.com)');
    expect(video).toContain('<video src="video/movie.mp4"');
    expect(video).toContain('controls="controls">a short demo</video>');
  });

  it('does not join alt text across a blank line, more than three lines, or brackets', () => {
    const { hook } = createImage();

    expect(render(hook, '![alt\n\ntext](a.png)')).toBe('![alt\n\ntext](a.png)');
    expect(render(hook, '![a\nb\nc\nd](a.png)')).toBe('![a\nb\nc\nd](a.png)');
    expect(render(hook, '![a [b]\nc](a.png)')).toBe('![a [b]\nc](a.png)');
  });

  it('leaves unsupported and unresolved media syntax unchanged', () => {
    const { hook } = createImage();

    expect(hook.toMediaHtml('!file[a](b)', '', 'file', 'a', 'b', '', '', '', '')).toBe('!file[a](b)');
    expect(hook.replaceToHtml('video', '!video[a][ref]', '', 'a', undefined, '', '')).toBe('!video[a][ref]');
  });
});
