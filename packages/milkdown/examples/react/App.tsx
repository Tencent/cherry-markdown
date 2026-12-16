import { useEffect, useRef, useState } from 'react';
import { cherryMilkdown, type CherryMilkdownInstance } from '@cherry-markdown/milkdown';
import { createDemoOptions } from '../demo-options';
import basicMd from '../../../../examples/assets/markdown/index.md?raw';

declare global {
  interface Window {
    milkdownEditor?: CherryMilkdownInstance;
  }
}

export default function App() {
  const root = useRef<HTMLDivElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let disposed = false;
    let instance: CherryMilkdownInstance | undefined;
    const host = root.current!;
    const params = new URLSearchParams(window.location.search);
    const oracleStyles = params.has('native-preview')
      ? import('cherry-markdown/dist/cherry-markdown.css')
      : Promise.resolve();
    void oracleStyles
      .then(() => {
        if (disposed) return;
        return cherryMilkdown({
          root: host,
          value: basicMd,
          ...createDemoOptions(params),
          onError: (cause, phase) => {
            // Renderer failures are already isolated and displayed by their node.
            // Only a failed editor boot should replace the whole demo surface.
            if (phase === 'create') setError(String(cause));
          },
        });
      })
      .then((editor) => {
        if (!editor) return;
        if (disposed) return editor.destroy();
        instance = editor;
        window.milkdownEditor = editor;
      })
      .catch((cause: unknown) => {
        if (!disposed) setError(String(cause));
      });

    return () => {
      disposed = true;
      delete window.milkdownEditor;
      void instance?.destroy();
    };
  }, []);

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div ref={root} id="markdown" />
    </>
  );
}
