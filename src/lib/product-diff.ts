// Field-level diff between a saved product and the edits about to replace it,
// so an edit-save can show the vendor exactly what changes before committing.

import type { Product } from '@/types/db';
import { formatPaise } from './format';

/** One changed field, rendered as "label: from → to". */
export type ProductChange = { label: string; from: string; to: string };

/** The save payload shape produced by the Add-Item form (edit mode). */
export type ProductDraft = {
  name: string;
  category: string | null;
  options: { name: string; values: string[] }[];
  unit: string;
  cost_paise: number;
  sell_paise: number;
  low_stock_threshold: number;
  gst_rate: number;
  variants: { attributes: Record<string, string>; label?: string | null; qty: number; sell_paise?: number | null }[];
  /** Base64 photo, set only when the vendor picked a NEW one. */
  image?: string;
};

const NONE = '—';

/** Stable identity for a variant across the saved product and the draft. */
const keyOf = (attributes: Record<string, string>) =>
  Object.keys(attributes)
    .sort()
    .map((k) => `${k}=${attributes[k]}`)
    .join('|');

const variantName = (attributes: Record<string, string>, label?: string | null) =>
  label?.trim() || Object.values(attributes).join(' · ') || 'Stock';

const push = (out: ProductChange[], label: string, from: string, to: string) => {
  if (from !== to) out.push({ label, from, to });
};

/**
 * Compare a saved product against the edits about to be written. Returns one
 * entry per changed field, in reading order (identity, then money, then the
 * option dimensions, then per-variant stock and price). An empty array means
 * the form matches what is already stored.
 */
export function diffProduct(original: Product, draft: ProductDraft): ProductChange[] {
  const out: ProductChange[] = [];

  push(out, 'Name', original.name, draft.name);
  push(out, 'Category', original.category || NONE, draft.category || NONE);
  push(out, 'Unit', original.unit, draft.unit);
  push(out, 'Cost price', formatPaise(original.cost_paise), formatPaise(draft.cost_paise));
  push(out, 'Selling price', formatPaise(original.sell_paise), formatPaise(draft.sell_paise));
  push(out, 'Low stock below', String(original.low_stock_threshold), String(draft.low_stock_threshold));
  push(out, 'GST rate', `${original.gst_rate}%`, `${draft.gst_rate}%`);

  // Option dimensions, by name — covers added, removed, and re-valued options.
  const oldOptions = new Map(original.options.map((o) => [o.name, o.values]));
  const newOptions = new Map(draft.options.map((o) => [o.name, o.values]));
  for (const name of new Set([...oldOptions.keys(), ...newOptions.keys()])) {
    push(out, name, oldOptions.get(name)?.join(', ') || NONE, newOptions.get(name)?.join(', ') || NONE);
  }

  // Per-variant stock and price override. A variant the edit drops reads as
  // "Removed"; a newly created combination reads from "—".
  const oldVariants = new Map(original.variants.map((v) => [keyOf(v.attributes), v]));
  const newVariants = new Map(draft.variants.map((v) => [keyOf(v.attributes), v]));
  for (const key of new Set([...oldVariants.keys(), ...newVariants.keys()])) {
    const before = oldVariants.get(key);
    const after = newVariants.get(key);
    const name = variantName(after?.attributes ?? before!.attributes, after?.label ?? before?.label);

    push(out, `Stock · ${name}`, before ? String(before.qty) : NONE, after ? String(after.qty) : 'Removed');

    // Compare the override itself, not the resolved price: a null means "use
    // the item price", so moving that default is reported once, on its own row,
    // instead of again under every inheriting variant.
    const overrideOf = (paise: number | null | undefined) =>
      paise == null ? 'Same as item price' : formatPaise(paise);
    if (before && after) push(out, `Price · ${name}`, overrideOf(before.sell_paise), overrideOf(after.sell_paise));
  }

  if (draft.image) out.push({ label: 'Photo', from: original.image_uri ? 'Current photo' : NONE, to: 'New photo' });

  return out;
}
