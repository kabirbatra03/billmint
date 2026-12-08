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
const currency = String.raw`(?:₹|\b(?:rs\.?|inr|rupees?\b))`;
const stockUnit = String.raw`(?:pcs|pieces|units|nos)\b|qty\b(?!\s*[:=]?\s*\d)`;
const perSizeCount = String.raw`(?:each(?:[-\s]+size)?|per[-\s]+size)\b`;
const stockAmount = String.raw`(\d+(?:,\d{2,3})*)(?!\d|[.,]\d)`;
const barePriceAmount = String.raw`${amount}(?!\s*(?:${stockUnit}|(?:each|per)[-\s]+size\b))`;
const priceEnding = String.raw`(?:\s+rupees?\b)?(?:\s+each\b)?`;
const currencyPrice = String.raw`${currency}\s*${amount}(?:\s+each\b(?![-\s]+sizes?\b))?`;
const priceLabel = String.raw`cost(?:\s+price)?|selling\s+price|selling|sell|mrp|price`;
const purchasePriceLabel = String.raw`(?:bought|purchased?)\s+at`;
const prefixPrice = new RegExp(String.raw`\b(${priceLabel}|${purchasePriceLabel})\b(?:\s+(?:at|of|for))?\s*([-:=])?\s*(?:${currencyPrice}|${barePriceAmount}${priceEnding})`, 'gi');
const suffixPrice = new RegExp(String.raw`(?:\bat\s+)?${currencyPrice}\s*(${priceLabel})\b`, 'gi');
const unlabelledCurrencyPrice = new RegExp(String.raw`(?:\bat\s+)?${currencyPrice}`, 'i');
const spokenSizes: Record<string, string> = {
  'extra small': 'XS', small: 'S', medium: 'M', large: 'L', 'extra large': 'XL',
  'x large': 'XL', 'double extra large': 'XXL', 'xx large': 'XXL', 'triple extra large': 'XXXL',
};
const spokenSize = Object.keys(spokenSizes).map((label) => label.replaceAll(' ', String.raw`[-\s]+`)).join('|');
const size = String.raw`(?:${spokenSize}|XXXS|XXS|XS|S|M|L|XL|XXL|XXXL|[2-6]XL|free\s+size)\b`;
const sizeEntry = String.raw`${size}(?:\s*[:=]\s*(\d+)\b)?`;
const entryVerb = String.raw`(?:(?:(?:i(?:'ve|’ve|\s+have)?|we(?:'ve|’ve|\s+have)?)\s+)?(?:just\s+)?(?:purchased|bought|got|received|added|restocked)|add|restock)`;
const quantityLabel = String.raw`qty|quantity|stock`;
const smallNumbers = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen',
];
const tens = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const oneToNine = smallNumbers.slice(1, 10).join('|');
const tensAndUnits = String.raw`(?:${tens.join('|')})(?:[-\s]+(?:${oneToNine})\b)?\b`;
const belowHundred = String.raw`(?:${tensAndUnits}|${smallNumbers.join('|')})\b`;
const belowThousand = String.raw`(?:(?:${oneToNine})\s+hundred\b(?:(?:\s+and)?\s+${belowHundred})?|${belowHundred})`;
const spokenNumber = String.raw`(?:${belowThousand}\s+thousand\b(?:(?:\s+and)?\s+${belowThousand})?|(?:${oneToNine})\s+${tensAndUnits}|${belowThousand})`;

function spokenNumberValue(words: string): number {
  const parts = words.toLowerCase().split(/[-\s]+/);
  const leadingUnit = smallNumbers.indexOf(parts[0]);
  if (leadingUnit > 0 && leadingUnit < 10 && tens.includes(parts[1])) {
    return leadingUnit * 100 + spokenNumberValue(parts.slice(1).join(' '));
  }
  let total = 0;
  let group = 0;
  for (const word of parts) {
    if (word === 'hundred') group *= 100;
    else if (word === 'thousand') { total += group * 1000; group = 0; }
    else if (word !== 'and') {
      const small = smallNumbers.indexOf(word);
      group += small === -1 ? (tens.indexOf(word) + 2) * 10 : small;
    }
  }
  return total + group;
}

function normalizeSpokenNumbers(input: string) {
  const labelledNumber = new RegExp(String.raw`(^${entryVerb}\s+|\b(?:${priceLabel}|${purchasePriceLabel}|${quantityLabel})\b(?:\s+(?:at|of|for))?\s*[-:=]?\s*(?:${currency}\s*)?)(${spokenNumber})(?!-\p{L})`, 'giu');
  return input.replace(labelledNumber, (_, prefix: string, words: string) => prefix + spokenNumberValue(words));
}

function priceValue(raw?: string) {
  const value = raw === undefined ? NaN : Number(raw.replace(/,/g, ''));
  return Number.isFinite(value) ? value : undefined;
}

function stockValue(raw?: string) {
  const value = raw === undefined ? NaN : Number(raw.replace(/,/g, ''));
  return Number.isSafeInteger(value) ? value : undefined;
}

function* matchLabelledPrices(input: string) {
  const explicitLabels = new Set<number>();
  const candidates = Array.from(input.matchAll(prefixPrice), match => {
    const [text, label, separator, markedAmount, bareAmount] = match;
    const start = match.index;
    if (separator) explicitLabels.add(start);
    return { start, end: start + text.length, label, raw: markedAmount ?? bareAmount, forward: true, hasCurrency: markedAmount !== undefined };
  });
  for (const match of input.matchAll(suffixPrice)) {
    const [text, raw, label] = match;
    const start = match.index;
    const end = start + text.length;
    if (!explicitLabels.has(end - label.length)) candidates.push({ start, end, label, raw, forward: false, hasCurrency: true });
  }
  candidates.sort((a, b) => a.start - b.start);

  const currencyWeight = candidates.length + 1;
  const pairWeight = currencyWeight ** 2;
  const best = new Array<number>(candidates.length + 1).fill(0);
  const chosen = new Map<number, number>();
  for (let i = candidates.length - 1; i >= 0; i--) {
    const { end, forward, hasCurrency } = candidates[i];
    let next = i + 1;
    while (next < candidates.length && candidates[next].start < end) next++;
    const score = pairWeight + Number(hasCurrency) * currencyWeight + Number(forward) + best[next];
    best[i] = Math.max(score, best[i + 1]);
    if (score === best[i]) chosen.set(i, next);
  }

  for (let i = 0; i < candidates.length;) {
    const next = chosen.get(i);
    if (next === undefined) {
      i++;
    } else {
      yield candidates[i];
      i = next;
    }
  }
}

export function parseInventoryDescription(input: string): InventoryDescription | null {
  let rest = input.trim().replace(/^[“"‘']|[”"’']$/g, '');
  const take = (pattern: RegExp) => {
    const found = pattern.exec(rest);
    if (found) rest = rest.slice(0, found.index) + ' ; ' + rest.slice(found.index + found[0].length);
    return found;
  };
  const sku = take(/\bsku\s*[:=#]?\s*([a-z0-9][a-z0-9._/-]*[a-z0-9]|[a-z0-9])\b/i)?.[1];
  rest = normalizeSpokenNumbers(rest);
  const explicitCategory = take(/\bcategory\s*[:=]?\s*(kurtis?|sarees?|saris?|sets?|dupattas?|shirts?|other)\b/i)?.[1];
  let costPrice: number | undefined;
  let mrp: number | undefined;
  let sellingPrice: number | undefined;
  let genericPrice: number | undefined;
  let priceEnd = 0;
  const unlabelledParts: string[] = [];
  for (const { start, end, label: matchedLabel, raw } of matchLabelledPrices(rest)) {
    unlabelledParts.push(rest.slice(priceEnd, start));
    priceEnd = end;
    const label = matchedLabel.toLowerCase();
    const price = priceValue(raw);
    if (/^(?:cost\b|bought\b|purchased?\b)/.test(label)) costPrice ??= price;
    else if (label === 'mrp') mrp ??= price;
    else if (label === 'price') genericPrice ??= price;
    else sellingPrice ??= price;
  }
  rest = [...unlabelledParts, rest.slice(priceEnd)].join(' ; ');
  let unlabelledPrice: number | undefined;
  for (let match = take(unlabelledCurrencyPrice); match; match = take(unlabelledCurrencyPrice)) {
    unlabelledPrice ??= priceValue(match[1]);
  }
  sellingPrice ??= genericPrice ?? unlabelledPrice;

  const sizeText = take(new RegExp(String.raw`(?:;\s*(?:each|per)[-\s]+|\b(?:in\s+)?)sizes?\b\s*[:=]?\s*(${sizeEntry}(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*/\s*|\s+)${sizeEntry})*)`, 'i'))?.[1];
  take(/\b(?:in\s+)?all\s+sizes\b/i);
  const sizes = new Map<string, number | undefined>();
  for (const match of sizeText?.matchAll(new RegExp(String.raw`(${size})(?:\s*[:=]\s*(\d+)\b)?`, 'gi')) ?? []) {
    const label = match[1].toLowerCase().replace(/[-\s]+/g, ' ');
    const name = spokenSizes[label] ?? label.toUpperCase();
    const quantity = stockValue(match[2]);
    if (!sizes.has(name) || quantity !== undefined) sizes.set(name, quantity);
  }

  const counted = take(new RegExp(String.raw`\b(?:${quantityLabel})\s*[:=]?\s*${stockAmount}(?:\s*(?:${stockUnit}))?(?:\s+(${perSizeCount}))?`, 'i')) ??
    take(new RegExp(String.raw`\b${stockAmount}\s+(?:(?:${stockUnit})(?:\s+(${perSizeCount})|\s+of\b)?|((?:each|per)[-\s]+size)\b)`, 'i'));
  const leading = take(new RegExp(String.raw`^${entryVerb}\b(?:\s+${stockAmount}(?=\s|[,;:.!?]|$)(?:\s+of\b)?)?\s*`, 'i'));
  const countedQuantity = stockValue(counted?.[1] ?? leading?.[1]);
  const perSize = counted?.[2] || counted?.[3] ? countedQuantity : undefined;
  const quantity = perSize !== undefined && sizes.size > 0 ? undefined : countedQuantity;
  const name = rest.replace(/;\s*(?:each|per)[-\s]+sizes?\b/gi, ';')
    .replace(/;\s*(?:and|with)\s*(?=;|$)/gi, ';')
    .replace(/\s*[,;]+\s*/g, ' ').trim().replace(/[.!?]+$/, '').trimEnd().replace(/\s+/g, ' ');
  if (!/[a-z0-9]/i.test(name)) return null;
  const category = categoryPatterns.find(([, pattern]) => pattern.test(explicitCategory ?? name))?.[0];

  return {
    name, category, sku, costPrice, sellingPrice: sellingPrice ?? mrp, mrp, quantity,
    sizes: [...sizes].map(([name, count]) => ({ name, quantity: count ?? perSize ?? (sizes.size === 1 ? quantity : undefined) })),
  };
}
