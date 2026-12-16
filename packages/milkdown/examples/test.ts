/// <reference types="vite/client" />
import { cherryMilkdown } from '@cherry-markdown/milkdown';
import CherryEngine from 'cherry-markdown/dist/cherry-markdown.engine.core.esm.js';
import basicMd from '../../../examples/assets/markdown/index.md?raw';
import { createDemoOptions } from './demo-options';
import './react/styles.css';
import 'mathlive/fonts.css';

const params = new URLSearchParams(location.search);
let oracle: InstanceType<typeof CherryEngine> | undefined;
window.renderNativeMarkdown = (source: string) => (oracle ??= new CherryEngine({})).makeHtml(source);
if (params.has('native-preview')) await import('cherry-markdown/dist/cherry-markdown.css');
try {
  window.milkdownEditor = await cherryMilkdown({
    root: '#markdown',
    value: params.get('value') ?? basicMd,
    ...createDemoOptions(params),
    onError(error, phase) {
      if (phase === 'create') {
        const message = document.createElement('p');
        message.setAttribute('role', 'alert');
        message.textContent = String(error);
        document.body.append(message);
      }
    },
  });
} catch (error) {
  console.error(error);
}
