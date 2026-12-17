import Cherry, { SyntaxHookBase, type CherryOptions } from '../..';

class Manual extends SyntaxHookBase {
  prefix(): string {
    return this.RULE.begin;
  }
}

const Sentence = Cherry.createSyntaxHook('mention', 'sentence', {
  rule({ config } = {}) {
    // @ts-expect-error The base constructor is still computing RULE.
    void this.RULE;
    return { reg: new RegExp(config ? config.pattern : '@') };
  },
  makeHtml(markdown) {
    // @ts-expect-error Only paragraph hooks have a cache.
    this.pushCache(markdown);
    return markdown;
  },
});
const Paragraph = Cherry.createSyntaxHook('block', Cherry.constants.HOOKS_TYPE_LIST.PAR, {
  needCache: true,
  makeHtml(markdown, render) {
    return this.needCache ? render(markdown).html : markdown;
  },
});

export const options: CherryOptions = {
  engine: {
    // @ts-expect-error Misspelled built-in syntax keys must still be rejected.
    syntax: { lnik: { target: '_blank' } },
    customSyntax: { mention: Sentence, block: { syntaxClass: Paragraph }, manual: Manual },
  },
};

class Child extends Sentence {}
new Child({ config: {} }).getName();

const hook = new Paragraph({ config: { prefix: '@', enabled: true } });
const sentence = new Sentence();
const render = (markdown: string) => ({ sign: '', html: markdown });
sentence.beforeMakeHtml('text', undefined, options);
sentence.makeHtml('text', (markdown) => ({ sign: '', html: markdown.toUpperCase() }));
sentence.afterMakeHtml('text', render, options);
hook.beforeMakeHtml('text', render, options);
hook.makeHtml('text', render, options, 'extra');
hook.afterMakeHtml('text', { before: 'blockquote' }, options);

export const prefix: string = hook.config.prefix;
export const enabled: boolean = hook.config.enabled;
// @ts-expect-error Preserve the supplied config keys.
void hook.config.unknown;
export const disabled: false = new Sentence({ config: false }).config;

declare const optional: { config?: { prefix: string } };
// @ts-expect-error The caller may omit config.
void new Sentence(optional).config.prefix;
// @ts-expect-error No config was supplied.
void new Sentence().config.prefix;

export const type: 'paragraph' = Paragraph.HOOK_TYPE;
export const cacheKey: string = Paragraph.allocateCacheKey();
export const needsCache: boolean = new Paragraph().needCache;

// @ts-expect-error Sentence hooks do not accept paragraph cache options.
Cherry.createSyntaxHook('invalid', 'sentence', { needCache: true });
// @ts-expect-error Only the supported hook types can be registered.
Cherry.createSyntaxHook('invalid', 'block', {});
// @ts-expect-error Rendering hooks must return text.
Cherry.createSyntaxHook('invalid', 'sentence', { makeHtml: () => 42 });
