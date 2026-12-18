import Cherry, { type CherryOptions } from '../..';

const Sentence = Cherry.createSyntaxHook('mention', 'sentence', {});
const Paragraph = Cherry.createSyntaxHook('block', 'paragraph', {});

export const options: CherryOptions = {
  engine: { customSyntax: { mention: Sentence, block: { syntaxClass: Paragraph } } },
};

// Existing subclasses and callers can override and forward the factory methods.
class Mention extends Sentence {
  rule() {
    return { reg: /^@/ };
  }

  makeHtml(text: string, render: (value: string) => string) {
    return render(text);
  }
}

const hook = new Mention({ config: {} });
const render = (text: string) => text.toUpperCase();
const args: Parameters<InstanceType<typeof Sentence>['makeHtml']> = ['@alice', render];
Sentence.prototype.makeHtml.call(hook, '@alice', render);
Sentence.prototype.makeHtml.apply(hook, args);
export const config = Paragraph.prototype.config;
