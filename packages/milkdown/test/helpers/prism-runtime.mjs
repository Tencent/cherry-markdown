import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext, SourceTextModule } from 'node:vm';

// Exercise the actual published ESM without a DOM, WorkerGlobalScope or Node
// global. Packed consumers must not need Cherry's build plugins at runtime.
const context = createContext({ console });
assert.equal(
  runInContext('[typeof window, typeof WorkerGlobalScope, typeof global].join()', context),
  'undefined,undefined,undefined',
);
const file = process.argv[2];
const module = new SourceTextModule(readFileSync(file, 'utf8'), { context });
await module.link((specifier) => {
  throw new Error(`Unexpected Prism runtime dependency: ${specifier}`);
});
await module.evaluate();
const { tokenizeCode } = module.namespace;
function hasToken(tokens, type) {
  if (Array.isArray(tokens)) return tokens.some((token) => hasToken(token, type));
  return typeof tokens !== 'string' && (tokens.type === type || hasToken(tokens.content, type));
}
for (const [alias, language] of [
  ['unknown-language', 'javascript'],
  ['constructor', 'javascript'],
  ['extend', 'javascript'],
  ['', 'javascript'],
  ['ts', 'typescript'],
  ['py', 'python'],
  ['shell', 'bash'],
  ['yml', 'yaml'],
]) {
  assert.deepEqual(tokenizeCode('const value = 1;', alias), tokenizeCode('const value = 1;', language), alias);
}
for (const [language, source, expected] of [
  ['typescript', 'const answer: number = 42;', 'builtin'],
  ['json', '{"answer":42}', 'property'],
  ['python', 'print("hello")', 'keyword'],
  ['tsx', 'const view = <div>Hello</div>;', 'tag'],
  ['javascript', 'const view = html`<div>Hello</div>`;', 'tag'],
  ['csharp', '/// <summary>Hello</summary>', 'doc-comment'],
]) {
  assert.ok(hasToken(tokenizeCode(source, language), expected), `${language}: ${expected}`);
}
console.log('Verified standalone Prism languages, aliases and dependent extensions without browser/Node globals.');
