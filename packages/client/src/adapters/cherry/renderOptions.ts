import type { CherryOptions } from 'cherry-markdown/types/cherry';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import * as echarts from 'echarts';
import { ref } from 'vue';

export const codeAppearance = ref({ theme: 'twilight', wrap: true });

export function renderOptions() {
  return {
    externals: { katex, echarts },
    engine: {
      syntax: {
        link: {
          target: '_blank',
          rel: '',
        },
        autoLink: {
          target: '_blank',
          rel: '',
          enableShortLink: true,
          shortLinkLength: 20,
        },
        table: {
          enableChart: true,
          selfClosing: true,
        },
        codeBlock: {
          wrap: true,
          lineNumber: true,
          copyCode: true,
          editCode: true,
          changeLang: true,
          expandCode: true,
          selfClosing: true,
          mermaid: {
            svg2img: false,
            showSourceToolbar: true,
          },
          indentedCodeBlock: false,
        },
        emoji: {
          useUnicode: true,
        },
        fontEmphasis: {
          allowWhitespace: false,
          selfClosing: false,
        },
        strikethrough: {
          needWhitespace: false,
        },
        mathBlock: {
          engine: 'katex',
          src: '',
        },
        inlineMath: {
          engine: 'katex',
          src: '',
        },
        toc: {
          allowMultiToc: false,
          showAutoNumber: false,
        },
        header: {
          anchorStyle: 'none',
        },
      },
    },
  } satisfies CherryOptions;
}
