import { InputNumber } from 'tdesign-vue-next/es/input-number';
import { defineComponent, onMounted, ref, useId } from 'vue';
import { t } from '../../../i18n';

export default defineComponent({
  name: 'SettingsNumberField',
  props: {
    label: { type: String, required: true },
    value: { type: Number, required: true },
    min: { type: Number, required: true },
    max: { type: Number, required: true },
    initial: { type: Number, required: true },
    disabled: Boolean,
  },
  emits: { change: (_value: number) => true },
  setup(props, { emit }) {
    const id = useId();
    const field = ref<HTMLElement>();
    onMounted(() => {
      // TDesign 将 id 透传给外层容器，直接包裹 label 会关联到第一个减号按钮。
      const input = field.value?.querySelector('input');
      if (input) {
        input.id = id;
        input.setAttribute('aria-describedby', `${id}-hint`);
      }
    });
    return () => (
      <div ref={field} class="settings-field settings-size">
        <label for={id}>{props.label}</label>
        <InputNumber
          min={props.min}
          max={props.max}
          disabled={props.disabled}
          value={props.value}
          placeholder={String(props.initial)}
          onChange={(value) => emit('change', Number(value))}
        />
        <small id={`${id}-hint`}>
          {t('settings.rangeHint', { min: props.min, max: props.max, default: props.initial })}
        </small>
      </div>
    );
  },
});
