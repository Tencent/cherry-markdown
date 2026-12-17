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

new Sentence().getName();
export const config = new Paragraph({ config: {} }).config;

export const type: 'paragraph' = Paragraph.HOOK_TYPE;
export const cacheKey: string = Paragraph.allocateCacheKey();
export const needsCache: boolean = new Paragraph().needCache;

// @ts-expect-error Sentence hooks do not accept paragraph cache options.
Cherry.createSyntaxHook('invalid', 'sentence', { needCache: true });
// @ts-expect-error Only the supported hook types can be registered.
Cherry.createSyntaxHook('invalid', 'block', {});
// @ts-expect-error Rendering hooks must return text.
Cherry.createSyntaxHook('invalid', 'sentence', { makeHtml: () => 42 });
