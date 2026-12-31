import { expect, it, vi } from 'vite-plus/test';
import FormulaHandler from '../../src/utils/formulaUtilsHandler';
import { copyToClip } from '../../src/utils/copy';

vi.mock('../../src/utils/copy', () => ({ copyToClip: vi.fn() }));

it.each([
  ['latex', 'x^2'],
  ['$', '$x^2$'],
  ['$$', '$$\nx^2\n$$'],
  ['\\', '\\x^2'],
])('copies the rendered formula with %s', (name, expected) => {
  const target = document.createElement('span');
  target.className = 'Cherry-InlineMath';
  target.dataset.formulaSource = encodeURIComponent('x^2');
  const wrapperDom = document.createElement('div');
  const cherry = { wrapperDom };
  const handler = new FormulaHandler(
    'click',
    target,
    wrapperDom,
    wrapperDom,
    cherry as ConstructorParameters<typeof FormulaHandler>[4],
  );
  handler.showBubble(1, 1);
  const button = Array.from(wrapperDom.querySelectorAll('button')).find((item) => item.dataset.name === name);
  button!.click();
  expect(copyToClip).toHaveBeenLastCalledWith(expected);
});
