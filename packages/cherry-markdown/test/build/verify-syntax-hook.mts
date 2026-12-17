import Cherry, { type CherryOptions } from '../..';

const Sentence = Cherry.createSyntaxHook('mention', 'sentence', {});
const Paragraph = Cherry.createSyntaxHook('block', 'paragraph', {});

export const options: CherryOptions = {
  engine: { customSyntax: { mention: Sentence, block: { syntaxClass: Paragraph } } },
};
