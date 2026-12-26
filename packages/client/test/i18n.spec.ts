import { computed } from 'vue';
import { afterEach, expect, it } from 'vitest';
import { getUILocale, setUILocale, t, type MessageKey } from '../src/i18n';
import en, { singular } from '../src/locales/en_US';
import zh from '../src/locales/zh_CN';

const initialLocale = getUILocale();
afterEach(() => setUILocale(initialLocale));

it('keeps both catalogs and interpolation parameters in sync', () => {
  const params = (message: string) => message.match(/\{\w+\}/g)?.sort() ?? [];
  expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
  for (const key of Object.keys(zh) as MessageKey[]) {
    expect(params(en[key]), key).toEqual(params(zh[key]));
    const one = singular[key];
    if (one) expect(params(one), key).toEqual(params(zh[key]));
  }
});

it('updates existing labels on preview and rollback', () => {
  setUILocale('zh_CN');
  const label = computed(() => t('common.settings'));
  expect(label.value).toBe('设置');
  setUILocale('en_US');
  expect(label.value).toBe('Settings');
  setUILocale('zh_CN');
  expect(label.value).toBe('设置');
});

it('handles singular, zero and literal placeholder-like text in paths', () => {
  setUILocale('en_US');
  expect(t('status.lines', { count: 1 })).toBe('1 line');
  expect(t('status.lines', { count: 0 })).toBe('0 lines');
  expect(t('history.path', { path: 'dir/{path}/$&.md' })).toBe('File: dir/{path}/$&.md');
});
