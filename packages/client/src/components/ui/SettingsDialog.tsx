import { defineComponent, h, Teleport, Transition, ref, computed, watch } from 'vue';
import {
  useImageBedStore,
  usePreferencesStore,
  type ImageBedProvider,
  type ImageBedState,
  type UILocale,
} from '../../store';
import { LOCALE_OPTIONS, t } from '../../i18n';
import {
  CONTENT_FONT_SIZE_DEFAULT,
  CONTENT_FONT_SIZE_MAX,
  CONTENT_FONT_SIZE_MIN,
  FIXED_WIDTH_DEFAULT,
  FIXED_WIDTH_MAX,
  FIXED_WIDTH_MIN,
} from '../../store/modal/preferences';
import { testImageBedConnection } from '../composables/useImageBedUploader';
import './settings-dialog.css';

const getProviderOptions = (): Array<{ value: ImageBedProvider; label: string; hint: string }> => [
  { value: 'none', label: t('禁用（Base64 内联）'), hint: t('不使用图床，图片以 base64 内联到 markdown') },
  { value: 'picgo', label: 'PicGo Server', hint: t('本地运行 PicGo，通过 HTTP 接口上传') },
  { value: 'custom', label: t('自定义 HTTP 上传'), hint: t('任意支持 multipart/form-data 的上传接口') },
];

type TestResult = { ok: boolean; message: string } | null;

export default defineComponent({
  name: 'SettingsDialog',
  props: {
    visible: {
      type: Boolean,
      required: true,
    },
  },
  emits: {
    close: () => true,
  },
  setup(props, { emit }) {
    const store = useImageBedStore();
    const preferences = usePreferencesStore();

    // Local draft: only committed to store on "保存"; discarded on "取消"
    const draft = ref<ImageBedState>(cloneState(store.$state));
    // 专注模式 - 固定宽度草稿（px）；同样只在“保存”时提交
    const fixedWidthDraft = ref<number>(preferences.fixedWidthValue);
    const contentFontSizeDraft = ref<number>(preferences.contentFontSize);
    const explorerShowHiddenItemsDraft = ref<boolean>(preferences.explorerShowHiddenItems);
    const localeDraft = ref<UILocale>(preferences.locale);
    let localeBeforeOpen: UILocale = preferences.locale;

    // 每次弹窗打开时，用最新的 store 状态刷新草稿
    watch(
      () => props.visible,
      (v) => {
        if (v) {
          draft.value = cloneState(store.$state);
          fixedWidthDraft.value = preferences.fixedWidthValue;
          contentFontSizeDraft.value = preferences.contentFontSize;
          explorerShowHiddenItemsDraft.value = preferences.explorerShowHiddenItems;
          localeDraft.value = preferences.locale;
          localeBeforeOpen = preferences.locale;
          testResult.value = null;
        }
      },
    );

    const testing = ref(false);
    const testResult = ref<TestResult>(null);

    const canTest = computed(() => draft.value.provider === 'picgo' || draft.value.provider === 'custom');

    const handleTest = async (): Promise<void> => {
      if (!canTest.value) return;
      testing.value = true;
      testResult.value = null;
      try {
        testResult.value = await testImageBedConnection(draft.value.provider as 'picgo' | 'custom', draft.value);
      } finally {
        testing.value = false;
      }
    };

    const handleSave = (): void => {
      store.replaceAll(cloneState(draft.value));
      // 固定宽度：写回前需限制到合法范围内，store 内部也会再做一次 clamp
      const raw = Number(fixedWidthDraft.value);
      const px = Number.isFinite(raw) ? raw : FIXED_WIDTH_DEFAULT;
      preferences.setFixedWidthValue(Math.min(FIXED_WIDTH_MAX, Math.max(FIXED_WIDTH_MIN, Math.round(px))));
      const rawFontSize = Number(contentFontSizeDraft.value);
      const fontSize = Number.isFinite(rawFontSize) ? rawFontSize : CONTENT_FONT_SIZE_DEFAULT;
      preferences.setContentFontSize(
        Math.min(CONTENT_FONT_SIZE_MAX, Math.max(CONTENT_FONT_SIZE_MIN, Math.round(fontSize))),
      );
      preferences.setExplorerShowHiddenItems(explorerShowHiddenItemsDraft.value);
      if (preferences.locale !== localeDraft.value) {
        preferences.setLocale(localeDraft.value);
      }
      emit('close');
    };

    const handleCancel = (): void => {
      if (preferences.locale !== localeBeforeOpen) {
        preferences.setLocale(localeBeforeOpen);
        localeDraft.value = localeBeforeOpen;
      }
      emit('close');
    };

    const addHeader = (): void => {
      draft.value.custom.headers = [...draft.value.custom.headers, { key: '', value: '' }];
    };

    const removeHeader = (index: number): void => {
      draft.value.custom.headers = draft.value.custom.headers.filter((_, i) => i !== index);
    };

    return () =>
      h(Teleport, { to: 'body' }, [
        h(
          Transition,
          { name: 'dialog-fade' },
          {
            default: () =>
              props.visible
                ? h(
                    'div',
                    {
                      class: 'dialog-overlay',
                      onClick: (event: MouseEvent) => {
                        if (event.target === event.currentTarget) handleCancel();
                      },
                    },
                    [
                      h('div', { class: 'dialog-content settings-dialog' }, [
                        h('h3', { class: 'dialog-title' }, t('设置')),

                        // ==== 语言分节 ====
                        h('section', { class: 'settings-section' }, [
                          h('h4', { class: 'settings-section-title' }, t('语言')),
                          h('p', { class: 'settings-section-desc' }, t('界面显示语言。切换后立即生效。')),
                          h('div', { class: 'settings-form' }, [
                            h('div', { class: 'settings-field' }, [
                              h('span', { class: 'settings-field-label' }, t('语言')),
                              h(
                                'div',
                                { class: 'settings-radio-row' },
                                LOCALE_OPTIONS.map((opt) =>
                                  h('label', { class: 'settings-radio-item', key: opt.value }, [
                                    h('input', {
                                      type: 'radio',
                                      name: 'ui-locale',
                                      checked: localeDraft.value === opt.value,
                                      onChange: () => {
                                        localeDraft.value = opt.value;
                                        preferences.setLocale(opt.value);
                                      },
                                    }),
                                    h('span', opt.label),
                                  ]),
                                ),
                              ),
                            ]),
                          ]),
                        ]),

                        // ==== 专注模式分节 ====
                        h('section', { class: 'settings-section' }, [
                          h('h4', { class: 'settings-section-title' }, t('专注模式')),
                          h(
                            'p',
                            { class: 'settings-section-desc' },
                            t('专注模式下，正文采用居中固定宽度布局，便于阅读。可在下方自定义宽度，修改后立即生效。'),
                          ),
                          h('div', { class: 'settings-form' }, [
                            h('label', { class: 'settings-field' }, [
                              h('span', { class: 'settings-field-label' }, t('固定宽度（px）')),
                              h('input', {
                                class: 'settings-input',
                                type: 'number',
                                min: FIXED_WIDTH_MIN,
                                max: FIXED_WIDTH_MAX,
                                step: 20,
                                value: fixedWidthDraft.value,
                                placeholder: String(FIXED_WIDTH_DEFAULT),
                                onInput: (e: Event) => {
                                  const v = Number((e.target as HTMLInputElement).value);
                                  fixedWidthDraft.value = Number.isFinite(v) ? v : FIXED_WIDTH_DEFAULT;
                                },
                              }),
                              h(
                                'span',
                                { class: 'settings-field-hint' },
                                t(
                                  '建议范围 {min} – {max}，默认 {default}。仅在“固定宽度”模式下生效，100% 宽度不受影响。',
                                  {
                                    min: FIXED_WIDTH_MIN,
                                    max: FIXED_WIDTH_MAX,
                                    default: FIXED_WIDTH_DEFAULT,
                                  },
                                ),
                              ),
                            ]),
                          ]),
                        ]),

                        // ==== 字体分节 ====
                        h('section', { class: 'settings-section' }, [
                          h('h4', { class: 'settings-section-title' }, t('字体')),
                          h(
                            'p',
                            { class: 'settings-section-desc' },
                            t('调整编辑区、预览区和所见即所得编辑区的正文字号，保存后立即生效。'),
                          ),
                          h('div', { class: 'settings-form' }, [
                            h('label', { class: 'settings-field' }, [
                              h('span', { class: 'settings-field-label' }, t('正文字号（px）')),
                              h('input', {
                                class: 'settings-input',
                                type: 'number',
                                min: CONTENT_FONT_SIZE_MIN,
                                max: CONTENT_FONT_SIZE_MAX,
                                step: 1,
                                value: contentFontSizeDraft.value,
                                placeholder: String(CONTENT_FONT_SIZE_DEFAULT),
                                onInput: (e: Event) => {
                                  const v = Number((e.target as HTMLInputElement).value);
                                  contentFontSizeDraft.value = Number.isFinite(v) ? v : CONTENT_FONT_SIZE_DEFAULT;
                                },
                              }),
                              h(
                                'span',
                                { class: 'settings-field-hint' },
                                t(
                                  '建议范围 {min} – {max}，默认 {default}。仅影响正文内容，不改变工具栏与侧边栏字号。',
                                  {
                                    min: CONTENT_FONT_SIZE_MIN,
                                    max: CONTENT_FONT_SIZE_MAX,
                                    default: CONTENT_FONT_SIZE_DEFAULT,
                                  },
                                ),
                              ),
                            ]),
                          ]),
                        ]),

                        // ==== 资源管理器分节 ====
                        h('section', { class: 'settings-section' }, [
                          h('h4', { class: 'settings-section-title' }, t('资源管理器')),
                          h('p', { class: 'settings-section-desc' }, t('控制左侧资源管理器中文件和目录的展示方式。')),
                          h('div', { class: 'settings-form' }, [
                            h('div', { class: 'settings-field' }, [
                              h('span', { class: 'settings-field-label' }, t('是否展示隐藏文件/目录')),
                              h('div', { class: 'settings-radio-row' }, [
                                h('label', { class: 'settings-radio-item' }, [
                                  h('input', {
                                    type: 'radio',
                                    name: 'explorer-show-hidden-items',
                                    checked: explorerShowHiddenItemsDraft.value,
                                    onChange: () => {
                                      explorerShowHiddenItemsDraft.value = true;
                                    },
                                  }),
                                  h('span', t('是')),
                                ]),
                                h('label', { class: 'settings-radio-item' }, [
                                  h('input', {
                                    type: 'radio',
                                    name: 'explorer-show-hidden-items',
                                    checked: !explorerShowHiddenItemsDraft.value,
                                    onChange: () => {
                                      explorerShowHiddenItemsDraft.value = false;
                                    },
                                  }),
                                  h('span', t('否')),
                                ]),
                              ]),
                            ]),
                          ]),
                        ]),

                        // ==== 图床设置分节 ====
                        h('section', { class: 'settings-section' }, [
                          h('h4', { class: 'settings-section-title' }, t('图床')),
                          h(
                            'p',
                            { class: 'settings-section-desc' },
                            t('选择上传图片时使用的图床。修改后立即生效，无需重启。'),
                          ),

                          // Provider radio group
                          h(
                            'div',
                            { class: 'settings-provider-list' },
                            getProviderOptions().map((opt) =>
                              h(
                                'label',
                                {
                                  class: ['settings-provider-item', { active: draft.value.provider === opt.value }],
                                },
                                [
                                  h('input', {
                                    type: 'radio',
                                    name: 'image-bed-provider',
                                    value: opt.value,
                                    checked: draft.value.provider === opt.value,
                                    onChange: () => {
                                      draft.value.provider = opt.value;
                                      testResult.value = null;
                                    },
                                  }),
                                  h('div', { class: 'settings-provider-text' }, [
                                    h('div', { class: 'settings-provider-label' }, opt.label),
                                    h('div', { class: 'settings-provider-hint' }, opt.hint),
                                  ]),
                                ],
                              ),
                            ),
                          ),

                          // PicGo config
                          draft.value.provider === 'picgo'
                            ? h('div', { class: 'settings-form' }, [
                                h('label', { class: 'settings-field' }, [
                                  h('span', { class: 'settings-field-label' }, t('PicGo Server 上传地址')),
                                  h('input', {
                                    class: 'settings-input',
                                    type: 'text',
                                    value: draft.value.picgo.url,
                                    placeholder: 'http://127.0.0.1:36677/upload',
                                    onInput: (e: Event) => {
                                      draft.value.picgo.url = (e.target as HTMLInputElement).value;
                                    },
                                  }),
                                  h(
                                    'span',
                                    { class: 'settings-field-hint' },
                                    t('本地需先启动 PicGo 桌面客户端并在 "PicGo Server" 设置中打开监听。'),
                                  ),
                                ]),
                              ])
                            : null,

                          // Custom uploader config
                          draft.value.provider === 'custom'
                            ? h('div', { class: 'settings-form' }, [
                                h('label', { class: 'settings-field' }, [
                                  h('span', { class: 'settings-field-label' }, t('上传 URL')),
                                  h('input', {
                                    class: 'settings-input',
                                    type: 'text',
                                    value: draft.value.custom.url,
                                    placeholder: 'https://your-server.com/upload',
                                    onInput: (e: Event) => {
                                      draft.value.custom.url = (e.target as HTMLInputElement).value;
                                    },
                                  }),
                                ]),
                                h('label', { class: 'settings-field' }, [
                                  h('span', { class: 'settings-field-label' }, t('表单字段名')),
                                  h('input', {
                                    class: 'settings-input',
                                    type: 'text',
                                    value: draft.value.custom.fieldName,
                                    placeholder: 'file',
                                    onInput: (e: Event) => {
                                      draft.value.custom.fieldName = (e.target as HTMLInputElement).value;
                                    },
                                  }),
                                  h(
                                    'span',
                                    { class: 'settings-field-hint' },
                                    t('multipart/form-data 中承载文件的字段名，多数服务为 file / image。'),
                                  ),
                                ]),
                                h('label', { class: 'settings-field' }, [
                                  h('span', { class: 'settings-field-label' }, t('响应 URL 字段路径')),
                                  h('input', {
                                    class: 'settings-input',
                                    type: 'text',
                                    value: draft.value.custom.responseUrlPath,
                                    placeholder: 'data.url',
                                    onInput: (e: Event) => {
                                      draft.value.custom.responseUrlPath = (e.target as HTMLInputElement).value;
                                    },
                                  }),
                                  h(
                                    'span',
                                    { class: 'settings-field-hint' },
                                    t('响应为 JSON 时，用点号路径提取最终图片 URL，例如 data.url、result.0.url。'),
                                  ),
                                ]),
                                h('div', { class: 'settings-field' }, [
                                  h('div', { class: 'settings-headers-header' }, [
                                    h('span', { class: 'settings-field-label' }, t('自定义请求头')),
                                    h(
                                      'button',
                                      {
                                        class: 'settings-btn-mini',
                                        type: 'button',
                                        onClick: addHeader,
                                      },
                                      t('+ 添加'),
                                    ),
                                  ]),
                                  ...draft.value.custom.headers.map((header, index) =>
                                    h('div', { class: 'settings-header-row', key: index }, [
                                      h('input', {
                                        class: 'settings-input',
                                        type: 'text',
                                        value: header.key,
                                        placeholder: t('Header 名，如 Authorization'),
                                        onInput: (e: Event) => {
                                          draft.value.custom.headers[index].key = (e.target as HTMLInputElement).value;
                                        },
                                      }),
                                      h('input', {
                                        class: 'settings-input',
                                        type: 'text',
                                        value: header.value,
                                        placeholder: t('Header 值'),
                                        onInput: (e: Event) => {
                                          draft.value.custom.headers[index].value = (
                                            e.target as HTMLInputElement
                                          ).value;
                                        },
                                      }),
                                      h(
                                        'button',
                                        {
                                          class: 'settings-btn-mini danger',
                                          type: 'button',
                                          onClick: () => removeHeader(index),
                                        },
                                        t('删除'),
                                      ),
                                    ]),
                                  ),
                                ]),
                              ])
                            : null,

                          // Test connection block
                          canTest.value
                            ? h('div', { class: 'settings-test-row' }, [
                                h(
                                  'button',
                                  {
                                    class: 'btn btn-secondary',
                                    type: 'button',
                                    disabled: testing.value,
                                    onClick: handleTest,
                                  },
                                  testing.value ? t('测试中…') : t('测试连接'),
                                ),
                                testResult.value
                                  ? h(
                                      'span',
                                      {
                                        class: ['settings-test-result', testResult.value.ok ? 'ok' : 'err'],
                                      },
                                      testResult.value.message,
                                    )
                                  : null,
                              ])
                            : null,
                        ]),

                        // ==== 底部操作按钮 ====
                        h('div', { class: 'dialog-actions' }, [
                          h('button', { class: 'btn btn-primary', onClick: handleSave }, t('保存')),
                          h('button', { class: 'btn btn-secondary', onClick: handleCancel }, t('取消')),
                        ]),
                      ]),
                    ],
                  )
                : null,
          },
        ),
      ]);
  },
});

function cloneState(state: ImageBedState): ImageBedState {
  return {
    provider: state.provider,
    picgo: { ...state.picgo },
    custom: {
      url: state.custom.url,
      fieldName: state.custom.fieldName,
      responseUrlPath: state.custom.responseUrlPath,
      headers: state.custom.headers.map((h) => ({ ...h })),
    },
  };
}
