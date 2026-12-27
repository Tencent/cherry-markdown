import Cherry from 'cherry-markdown';
import type { CherryOptions } from 'cherry-markdown/types/cherry';
import type { CherryEditorInstance } from '../editorTypes';
import type { EditorMode } from '../../store';
import { buildThemeList, DEFAULT_THEME } from '../../services/theme';
import { t, getUILocale } from '../../i18n';
import { createImageBedFileUpload, createImageBedOnPaste } from './upload';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { pinyin } from 'pinyin';
import * as echarts from 'echarts';

const createPlaceholder = () => document.createTextNode(t('editor.placeholder'));

export function createCherry(defaultModel: EditorMode, openImage: (target: HTMLImageElement) => boolean) {
  const config: CherryOptions = {
    id: 'markdown-editor',
    locale: getUILocale(),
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
    editor: {
      defaultModel,
      maxUrlLength: 200,
      codemirror: { autofocus: false, placeholder: createPlaceholder },
    },
    toolbars: {
      toolbar: [
        'bold',
        {
          italic: ['italic', 'strikethrough', 'underline', 'sub', 'sup', 'ruby'],
        },
        'size',
        'color',
        '|',
        'header',
        { ol: ['ol', 'ul', 'checklist'] },
        'panel',
        'align',
        'timeline',
        'detail',
        '|',
        {
          insert: ['image', 'link', 'hr', 'br', 'code', 'quote', 'toc', 'table', 'detail'],
        },
        'formula',
        'graph',
        'proTable',
        '|',
        'search',
        'shortcutKey',
      ],
      bubble: ['bold', 'italic', 'underline', 'strikethrough', 'sub', 'sup', 'quote', 'ruby', '|', 'size', 'color'],
      sidebar: false,
      float: false,
      toc: {
        updateLocationHash: false,
        defaultModel: 'pure',
      },
      config: {
        mapTable: {
          sourceUrl: ['https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json', '/data/china.json'],
        },
      },
    },
    previewer: {
      dom: false,
      className: 'cherry-markdown',
      enablePreviewerBubble: true,
      floatWhenClosePreviewer: false,
      lazyLoadImg: {
        loadingImgPath: '',
        maxNumPerTime: 2,
        noLoadImgNum: 5,
        autoLoadImgNum: 5,
        maxTryTimesPerSrc: 2,
      },
    },
    callback: {
      fileUpload: createImageBedFileUpload(),
      // Cherry 运行时接受 { mdText }，声明文件仍将粘贴回调的参数标注为 string。
      onPaste: createImageBedOnPaste() as unknown as NonNullable<CherryOptions['callback']>['onPaste'],
      changeString2Pinyin: (text: string) =>
        pinyin(text, { style: pinyin.STYLE_TONE, heteronym: false }).flat().join(' '),
      onClickPreview({ target }: MouseEvent) {
        if (target instanceof HTMLImageElement && openImage(target)) return false;
      },
    },
    nameSpace: 'cherry',
    themeSettings: {
      themeList: buildThemeList(),
      mainTheme: DEFAULT_THEME,
      codeBlockTheme: 'twilight',
      inlineCodeTheme: 'red',
    },
    autoScrollByCursor: true,
    forceAppend: false,
  };
  return new Cherry(config) as unknown as CherryEditorInstance;
}

export function applyCherryLocale(editor: CherryEditorInstance) {
  const locale = getUILocale();
  const { options } = editor;
  if (options) {
    options.locale = locale;
    if (options.themeSettings) options.themeSettings.themeList = buildThemeList();
  }
  // setLocale 重建目录时只移除了旧 DOM，旧实例的延迟刷新和滚动监听仍需释放。
  const previousToc = editor.toc;
  editor.setLocale?.(locale);
  if (previousToc && previousToc !== editor.toc) previousToc.destroy();

  const placeholder = editor.wrapperDom?.querySelector('.cm-placeholder');
  if (placeholder) placeholder.textContent = t('editor.placeholder');
}
