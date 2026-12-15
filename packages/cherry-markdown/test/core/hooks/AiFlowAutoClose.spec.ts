import { describe, expect, it, vi } from 'vite-plus/test';
import AiFlowAutoClose from '../../../src/core/hooks/AiFlowAutoClose';

type MediaType = 'img' | 'video' | 'audio';

interface AutoCloseOptions {
  emphasis?: boolean;
  image?: boolean;
  link?: boolean;
  flowSessionContext?: boolean;
  selfClosingRender?: (type: MediaType, content: string, url: string) => string;
}

function createAutoClose({
  emphasis = false,
  image = false,
  link = false,
  flowSessionContext = false,
  selfClosingRender,
}: AutoCloseOptions = {}) {
  const cherry = {
    options: {
      engine: {
        global: { flowSessionContext },
        syntax: {
          fontEmphasis: { selfClosing: emphasis },
          image: { selfClosing: image, selfClosingRender },
          link: { selfClosing: link },
        },
      },
    },
  };
  return new AiFlowAutoClose({ config: {}, cherry });
}

describe('core/hooks/AiFlowAutoClose', () => {
  it('leaves emphasis, media, and links unchanged when self-closing is disabled', () => {
    const hook = createAutoClose();

    expect(hook.$dealEmphasis('*unfinished')).toBe('*unfinished');
    expect(hook.dealMedia('![unfinished')).toBe('![unfinished');
    expect(hook.dealLink('[unfinished')).toBe('[unfinished');
  });

  it.each([
    ['*italic', '*italic*'],
    ['**strong', '**strong**'],
    ['***both', '***both***'],
    ['prefix *italic', 'prefix *italic*'],
    ['first line\n**second line', 'first line\n**second line**'],
  ])('closes unfinished emphasis in %s', (markdown, expected) => {
    const hook = createAutoClose({ emphasis: true });

    expect(hook.$dealEmphasis(markdown)).toBe(expected);
  });

  it('removes a trailing unmatched marker and preserves balanced emphasis', () => {
    const hook = createAutoClose({ emphasis: true });

    expect(hook.$dealEmphasis('text*')).toBe('text');
    expect(hook.$dealEmphasis('*closed*')).toBe('*closed*');
    expect(hook.$dealEmphasis('plain text')).toBe('plain text');
  });

  it('closes the innermost marker when two different emphasis markers are unfinished', () => {
    const hook = createAutoClose({ emphasis: true });

    expect(hook.$dealEmphasis('**strong *italic')).toBe('**strong *italic*');
  });

  it('does not treat an asterisk list marker as emphasis', () => {
    const hook = createAutoClose({ emphasis: true });

    expect(hook.$dealEmphasis('* list item')).toBe('* list item');
    expect(hook.$dealEmphasis('before\n* list item')).toBe('before\n* list item');
  });

  it('protects inline and block formula asterisks while closing surrounding emphasis', () => {
    const hook = createAutoClose({ emphasis: true });

    expect(hook.$dealEmphasis('formula ~Dx*y~D')).toBe('formula ~Dx*y~D');
    expect(hook.$dealEmphasis('formula ~D~Dx*y~D~D')).toBe('formula ~D~Dx*y~D~D');
    expect(hook.$dealEmphasis('*formula ~Dx*y~D')).toBe('*formula ~Dx*y~D*');
  });

  it.each([
    ['![alt text', '<img src></img>'],
    ['prefix ![alt text]', 'prefix <img src></img>'],
    ['!video[clip](https://video.example/file', '<video src></video>'],
    ['!audio[song](https://audio.example/file', '<audio src></audio>'],
  ])('renders an incomplete media placeholder for %s', (markdown, expected) => {
    const hook = createAutoClose({ image: true });

    expect(hook.dealMedia(markdown)).toBe(expected);
  });

  it('does not replace complete media or media-like text in the middle of a line', () => {
    const hook = createAutoClose({ image: true });

    expect(hook.dealMedia('![alt](image.png)')).toBe('![alt](image.png)');
    expect(hook.dealMedia('![alt] trailing')).toBe('![alt] trailing');
  });

  it.each([
    ['![', '<img src></img>'],
    ['![]', '<img src></img>'],
    ['![](', '<img src></img>'],
    ['![]()', '![]()'],
    ['![closed](image.png)\n!audio[stream', '![closed](image.png)\n<audio src></audio>'],
    ['prefix ![outer !video[inner', 'prefix <img src></img>'],
    ['!video[clip](https://example.com/\nnext', '<video src></video>'],
    ['!video[clip) name](https://example.com/\nnext', '<video src></video>'],
    ['![first](one\n!audio[second', '<img src></img>'],
    ['![first](one !video[clip) tail', '![first](one <video src></video>'],
    ['![closed](image.png)\nplain text', '![closed](image.png)\nplain text'],
    ['![label]\n', '![label]\n'],
  ])('preserves media suffix behavior in %s', (markdown, expected) => {
    const hook = createAutoClose({ image: true });

    expect(hook.dealMedia(markdown)).toBe(expected);
  });

  it.each([
    ['![alt', 'img', 'alt', ''],
    ['!video[clip]', 'video', 'clip', ']'],
    ['!audio[song](https://example.com/\nnext', 'audio', 'song', '](https://example.com/\nnext'],
  ])('preserves custom media renderer arguments for %s', (markdown, type, content, url) => {
    const render = vi.fn(() => '<span>custom media</span>');
    const hook = createAutoClose({ image: true, selfClosingRender: render });

    expect(hook.dealMedia(`prefix ${markdown}`)).toBe('prefix <span>custom media</span>');
    expect(render).toHaveBeenCalledExactlyOnceWith(type, content, url);
  });

  it('uses the default placeholder when the custom renderer returns an empty string', () => {
    const hook = createAutoClose({ image: true, selfClosingRender: () => '' });

    expect(hook.dealMedia('!video[clip')).toBe('<video src></video>');
  });

  it('does not call the custom renderer for complete media', () => {
    const render = vi.fn(() => '<span>custom media</span>');
    const hook = createAutoClose({ image: true, selfClosingRender: render });

    expect(hook.dealMedia('![alt](image.png)')).toBe('![alt](image.png)');
    expect(render).not.toHaveBeenCalled();
  });

  it.each([
    ['[label', '<a href="">label</a>'],
    ['prefix [label]', 'prefix <a href="">label</a>'],
    ['[label](https://example.com/path', '<a href="https://example.com/path">label</a>'],
  ])('closes an unfinished link in %s', (markdown, expected) => {
    const hook = createAutoClose({ link: true });

    expect(hook.dealLink(markdown)).toBe(expected);
  });

  it('does not replace complete links or bracket text followed by content', () => {
    const hook = createAutoClose({ link: true });

    expect(hook.dealLink('[label](https://example.com)')).toBe('[label](https://example.com)');
    expect(hook.dealLink('[label] trailing')).toBe('[label] trailing');
  });

  it.each([
    ['[', '<a href=""></a>'],
    ['[]', '<a href=""></a>'],
    ['[](', '<a href=""></a>'],
    ['[]()', '[]()'],
    ['[closed](https://example.com)\n[stream', '[closed](https://example.com)\n<a href="">stream</a>'],
    ['prefix [outer [inner', 'prefix <a href="">outer [inner</a>'],
    ['[outer [inner](url', '<a href="url">outer [inner</a>'],
    ['[label](https://example.com/\nnext', '<a href="https://example.com/\nnext">label</a>'],
    ['[label) name](url\nnext', '<a href="url\nnext">label) name</a>'],
    ['[first](one\n[second', '<a href="one\n[second">first</a>'],
    ['[first](one [second](two', '<a href="one [second](two">first</a>'],
    ['[first](one [second) tail', '[first](one <a href="">second) tail</a>'],
    ['[[closed] trailing [last', '[[closed] trailing <a href="">last</a>'],
    ['[label]\n', '[label]\n'],
  ])('preserves link suffix behavior in %s', (markdown, expected) => {
    const hook = createAutoClose({ link: true });

    expect(hook.dealLink(markdown)).toBe(expected);
  });

  it('keeps unsafe schemes blocked when the unfinished URL spans lines', () => {
    const hook = createAutoClose({ link: true });

    expect(hook.dealLink('[<unsafe>](java\nscript:alert')).toBe('<span>&lt;unsafe&gt;</span>');
  });

  it('escapes the unfinished link label and URL in their HTML contexts', () => {
    const hook = createAutoClose({ link: true });

    expect(hook.dealLink('[<b>"quoted"&](https://example.com/?a="b"&c=1')).toBe(
      '<a href="https://example.com/?a=&quot;b&quot;&amp;c=1">&lt;b&gt;&quot;quoted&quot;&amp;</a>',
    );
  });

  it('enables every self-closing rule in flow-session context', () => {
    const hook = createAutoClose({ flowSessionContext: true });

    expect(hook.$dealEmphasis('**stream')).toBe('**stream**');
    expect(hook.dealMedia('![image')).toBe('<img src></img>');
    expect(hook.dealLink('[link')).toBe('<a href="">link</a>');
  });

  it('moves the virtual cursor after completed syntax and preserves a trailing newline', () => {
    const hook = createAutoClose({ flowSessionContext: true });

    expect(hook.makeHtml('**streamCHERRYFLOWSESSIONCURSOR')).toBe('**stream**CHERRYFLOWSESSIONCURSOR');
    expect(hook.makeHtml('**closedCHERRYFLOWSESSIONCURSOR**')).toBe('**closed**CHERRYFLOWSESSIONCURSOR');
    expect(hook.makeHtml('[linkCHERRYFLOWSESSIONCURSOR\n')).toBe('<a href="">link</a>CHERRYFLOWSESSIONCURSOR\n');
  });

  it('preserves the cursor and newline after an unfinished URL across lines', () => {
    const hook = createAutoClose({ flowSessionContext: true });

    expect(hook.makeHtml('[link](https://example.com/\nnextCHERRYFLOWSESSIONCURSOR\n')).toBe(
      '<a href="https://example.com/\nnext">link</a>CHERRYFLOWSESSIONCURSOR\n',
    );
    expect(hook.makeHtml('before\n!audio[clipCHERRYFLOWSESSIONCURSOR\n')).toBe(
      'before\n<audio src></audio>CHERRYFLOWSESSIONCURSOR\n',
    );
  });

  it('keeps ordinary input stable when no cursor or unfinished syntax exists', () => {
    const hook = createAutoClose({ flowSessionContext: true });

    expect(hook.makeHtml('plain text')).toBe('plain text');
    expect(hook.makeHtml('plain text\n')).toBe('plain text\n');
  });
});
