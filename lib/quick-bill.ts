import type { Translator } from './i18n';

export const quickFills = [
  { label: 'Tailoring', price: 500 },
  { label: 'Alteration', price: 150 },
  { label: 'Packaging', price: 50 },
] as const;

export type QuickBillItem = string | typeof quickFills[number];

export function quickBillItemNames(item: QuickBillItem, t: Translator) {
  return typeof item === 'string'
    ? { name: item.trim(), displayName: item }
    : { name: item.label, displayName: t(item.label) };
}
