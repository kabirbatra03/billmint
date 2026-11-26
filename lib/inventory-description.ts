import type { Category } from '../constants/catalog';

type ProductCategory = Exclude<Category, 'All'>;

export type InventoryDescription = {
  name: string;
  category?: ProductCategory;
  sku?: string;
  costPrice?: number;
  sellingPrice?: number;
  mrp?: number;
  quantity?: number;
  sizes: { name: string; quantity?: number }[];
};

const categoryPatterns: [ProductCategory, RegExp][] = [
  ['Kurtis', /\bkurt(?:is?|as?)\b/i],
  ['Sarees', /\b(?:sarees?|saris?)\b/i],
  ['Sets', /\bsets?\b/i],
  ['Dupattas', /\bdupattas?\b/i],
  ['Shirts', /\bshirts?\b/i],
  ['Other', /^other$/i],
];

const amount = String.raw`(\d+(?:,\d{2,3})*(?:\.\d{1,2})?)(?!\d|[.,]\d)`;
const currency = String.raw`(?:₹|rs\.?\s*)`;
const priceLabel = String.raw`cost(?:\s+price)?|selling\s+price|selling|sell|mrp|price`;
const purchasePriceLabel = String.raw`(?:bought|purchased?)\s+at`;
const labelledPrice = new RegExp([
  String.raw`\b(${priceLabel}|${purchasePriceLabel})\b(?:\s+(?:at|of|for))?\s*[:=]?\s*(?:${currency})?\s*${amount}(?:\s+each\b)?`,
  String.raw`(?:\bat\s+)?${currency}\s*${amount}\s*(${priceLabel})\b`,
].join('|'), 'i');
const size = String.raw`(?:XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|free\s+size)\b`;
const sizeEntry = String.raw`${size}(?:\s*[:=]\s*(\d+)\b)?`;

function priceValue(raw?: string) {
  const value = raw === undefined ? NaN : Number(raw.replace(/,/g, ''));
  return Number.isFinite(value) ? value : undefined;
}

function stockValue(raw?: string) {
  const value = raw === undefined ? NaN : Number(raw.replace(/,/g, ''));
  return Number.isSafeInteger(value) ? value : undefined;
}

export function parseInventoryDescription(input: string): InventoryDescription | null {
  let rest = input.trim().replace(/^[“"‘']|[”"’']$/g, '');
  const take = (pattern: RegExp) => {
    const found = pattern.exec(rest);
    if (found) rest = rest.slice(0, found.index) + ' ; ' + rest.slice(found.index + found[0].length);
    return found;
  };
  const sku = take(/\bsku\s*[:=#]?\s*([a-z0-9][a-z0-9._/-]*[a-z0-9]|[a-z0-9])\b/i)?.[1];
  const explicitCategory = take(/\bcategory\s*[:=]?\s*(kurtis?|sarees?|saris?|sets?|dupattas?|shirts?|other)\b/i)?.[1];
  let costPrice: number | undefined;
  let mrp: number | undefined;
  let sellingPrice: number | undefined;
  let genericPrice: number | undefined;
  for (let match = take(labelledPrice); match; match = take(labelledPrice)) {
    const [, prefix, afterLabel, beforeLabel, suffix] = match;
    const label = (prefix ?? suffix).toLowerCase();
    const price = priceValue(afterLabel ?? beforeLabel);
    if (/^(?:cost\b|bought\b|purchased?\b)/.test(label)) costPrice ??= price;
    else if (label === 'mrp') mrp ??= price;
    else if (label === 'price') genericPrice ??= price;
    else sellingPrice ??= price;
  }
  sellingPrice ??= genericPrice ?? priceValue(take(new RegExp(String.raw`(?:\bat\s+)?${currency}\s*${amount}(?:\s+each\b)?`, 'i'))?.[1]);

  const sizeText = take(new RegExp(String.raw`\b(?:in\s+)?sizes?\b\s*[:=]?\s*(${sizeEntry}(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*/\s*|\s+)${sizeEntry})*)`, 'i'))?.[1];
  take(/\b(?:in\s+)?all\s+sizes\b/i);
  const sizes = new Map<string, number | undefined>();
  for (const match of sizeText?.matchAll(new RegExp(String.raw`(${size})(?:\s*[:=]\s*(\d+)\b)?`, 'gi')) ?? []) {
    const name = match[1].toUpperCase().replace(/\s+/g, ' ');
    const quantity = stockValue(match[2]);
    if (!sizes.has(name) || quantity !== undefined) sizes.set(name, quantity);
  }

  const counted = take(/\b(?:qty|quantity|stock)\s*[:=]?\s*(\d+(?:,\d{2,3})*)(?!\d|[.,]\d)(?:\s*(?:pcs|pieces|units)\b)?(?:\s+(each|per\s+size)\b)?/i) ??
    take(/\b(\d+(?:,\d{2,3})*)(?!\d|[.,]\d)\s+(?:pcs|pieces|units)\b(?:\s+(each|per\s+size)\b)?/i);
  const leading = take(/^(?:add|purchased|bought|restock)\s+(?:(\d+(?:,\d{2,3})*)(?!\d|[.,]\d)\s+)?/i);
  const countedQuantity = stockValue(counted?.[1] ?? leading?.[1]);
  const perSize = counted?.[2] ? countedQuantity : undefined;
  const quantity = perSize !== undefined && sizes.size > 0 ? undefined : countedQuantity;
  const name = rest.replace(/\s*[,;]+\s*/g, ' ').trim().replace(/\.$/, '').trimEnd().replace(/\s+/g, ' ');
  if (!/[a-z0-9]/i.test(name)) return null;
  const category = categoryPatterns.find(([, pattern]) => pattern.test(explicitCategory ?? name))?.[0];

  return {
    name, category, sku, costPrice, sellingPrice: sellingPrice ?? mrp, mrp, quantity,
    sizes: [...sizes].map(([name, count]) => ({ name, quantity: count ?? perSize ?? (sizes.size === 1 ? quantity : undefined) })),
  };
}
