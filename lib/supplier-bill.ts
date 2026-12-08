import { roundMoney } from './money';

export type BillTextFragment = { text: string; x: number; y: number; height: number };
export type SupplierBillItem = { name: string; quantity: number; unitCost: number; gstRate?: number; unit?: 'dozen' };
export const MAX_SUPPLIER_BILL_ROWS = 100;

export function supplierBillNameKey(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isSupplierBillGstRate(rate: unknown): rate is number {
  return typeof rate === 'number' && rate >= 0 && rate <= 100 && roundMoney(rate) === rate;
}

export function dozenStockValues(quantity: number, unitCost: number, stockUnit: 'piece' | 'dozen') {
  return stockUnit === 'piece'
    ? { quantity: quantity * 12, unitCost: roundMoney(unitCost / 12) }
    : { quantity, unitCost };
}

export function dozenStockUnit(variantId: string | null | undefined, catalogUnit: unknown, confirmedUnit?: 'piece' | 'dozen') {
  if (variantId === undefined) return undefined;
  return variantId === null || catalogUnit === 'pcs' ? 'piece' : confirmedUnit;
}

export function billTextFromFragments(fragments: BillTextFragment[]): string {
  const lines: { anchor: BillTextFragment; parts: BillTextFragment[] }[] = [];
  for (const fragment of [...fragments].sort((a, b) => a.y + a.height / 2 - b.y - b.height / 2)) {
    const line = lines.at(-1);
    const anchor = line?.anchor;
    if (anchor &&
      Math.abs(fragment.y + fragment.height / 2 - anchor.y - anchor.height / 2) <=
        Math.min(fragment.height, anchor.height) * 0.55) {
      line.parts.push(fragment);
    } else {
      lines.push({ anchor: fragment, parts: [fragment] });
    }
  }
  return lines.map(({ parts }) => parts.sort((a, b) => a.x - b.x).map(({ text }) => text).join(' ')).join('\n');
}

const description = /\b(?:item\s*(?:name|description)|product\s*(?:name|description)|description(?:\s+of\s+goods)?|particulars|product|item)\b/i;
const headers = /\b(HSN(?:\s*\/\s*SAC)?|SAC|QTY|QUANTITY|UOM|UNIT\s+PRICE|UNIT\s+COST|RATE|PRICE|UNIT|DISC(?:OUNT)?|TAXABLE(?:\s+VALUE)?|[CSI]?GST(?:\s*%)?|TAX\s*%|(?:NET|TOTAL)\s+AMOUNT|AMOUNT|TOTAL|VALUE)(?!\w)/gi;
const footer = /^(?:sub[\s-]*total|grand\s+total|total\b|round\s*off|(?:net|balance)\s+(?:amount|payable|due)|tax\s+(?:summary|amount)|amount\s+in\s+words|terms\b)/i;
const nonItem = /^(?:tax invoice|invoice\b|bill\s*(?:to|no\b)|ship\s+to|gstin\b|[CSI]?GST\b|phone\b|date\b|[-=]+$)/i;
const dozens = /^(?:doz|dozens?)\.?$/i;
const units = '(?:PCS?|NOS?|EA|UNITS?|BOX(?:ES)?|PKTS?|PACKS?|KGS?|GMS?|LTRS?|BOTTLES?|BAGS?|CTNS?|DOZ(?:ENS?)?\\.?|SETS?)';
const unitToken = new RegExp(`^${units}$`, 'i');
const attachedUnit = new RegExp(`(\\d)${units}$`, 'i');
const amountToken = /^(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?%?$/i;

function parseNumber(token: string) {
  if (!/\d/.test(token)) return null;
  const match = token.replace(/[oO]/g, '0').match(amountToken);
  if (!match) return null;
  const value = Number(match[1].replace(/,/g, '') + (match[2] ? '.' + match[2] : ''));
  return Number.isFinite(value) ? value : null;
}

function findHeader(line: string) {
  const label = description.exec(line);
  if (!label) return null;
  const columns = [...line.slice(label.index + label[0].length).matchAll(headers)]
    .map(([field]) => field.toUpperCase());
  const qty = columns.findIndex((field) => field === 'QTY' || field === 'QUANTITY');
  const cost = columns.findIndex((field) => /^(?:UNIT\s+(?:PRICE|COST)|RATE|PRICE)$/.test(field));
  if (qty < 0 || cost <= qty) return null;
  const total = columns.some((field) => /^(?:DISC|TAX|[CSI]?GST)/.test(field)) ? -1 :
    columns.findIndex((field) => /^(?:(?:NET|TOTAL)\s+AMOUNT|AMOUNT|TOTAL|VALUE)$/.test(field));
  return {
    qty,
    cost,
    columns,
    total,
    serial: /(?:\b(?:s\.?\s*(?:no|n)|sr\.?|sl\.?|no\.?)\s*\.?|#)\s*$/i.test(line.slice(0, label.index)),
  };
}

function tokensForRow(line: string) {
  return line.replace(/(?:₹|\b(?:rs\.?|inr))\s+(?=\d)/gi, (prefix) => prefix.trim())
    .replace(/(\d)\s*\.\s+(?=[\doO])/g, '$1.')
    .replace(/(\d)\s+%/g, '$1%')
    .trim().split(/\s+/);
}

function takeQuantity(tokens: string[]) {
  const unit = unitToken.test(tokens.at(-1) ?? '') ? tokens.pop() : undefined;
  const raw = tokens.pop() ?? '';
  const value = raw.replace(attachedUnit, '$1');
  return { value, unit: unit ?? raw.slice(value.length) };
}

function gstRateFromColumns(columns: string[], values: string[]) {
  const rates = new Map<string, number>();
  for (const [i, column] of columns.entries()) {
    const field = column.replace(/\s*%$/, '');
    if (!/^(?:[CSI]?GST|TAX)$/.test(field) || (!column.endsWith('%') && !values[i].endsWith('%'))) continue;
    const rate = parseNumber(values[i]);
    if (isSupplierBillGstRate(rate)) rates.set(field, rate);
  }
  const central = rates.get('CGST');
  const state = rates.get('SGST');
  const sum = central !== undefined && state !== undefined ? roundMoney(central + state) : undefined;
  const candidates = [rates.get('GST'), rates.get('IGST'), rates.get('TAX'), sum].filter(isSupplierBillGstRate);
  return candidates.find((rate) => rate > 0) ?? candidates[0];
}

function gstSummaryRates(lines: string[]) {
  const rates = new Map<string, Set<number>>();
  for (const line of lines) {
    const match = /^(GST|IGST|CGST|SGST|TAX)\s*[:@]?\s*\(?\s*(\d+(?:\.\d{1,2})?)\s*%/i.exec(line);
    if (!match) continue;
    const rate = Number(match[2]);
    if (!isSupplierBillGstRate(rate)) continue;
    const field = match[1].toUpperCase();
    if (!rates.has(field)) rates.set(field, new Set());
    rates.get(field)!.add(rate);
  }
  const totals = [...(rates.get('GST') ?? []), ...(rates.get('IGST') ?? []), ...(rates.get('TAX') ?? [])];
  for (const rate of rates.get('CGST') ?? []) {
    if (rates.get('SGST')?.has(rate) && isSupplierBillGstRate(roundMoney(rate * 2))) totals.push(roundMoney(rate * 2));
  }
  return totals;
}

function matchesBillAmount(amount: number, quantity: number, unitCost: number, gstRates: number[]) {
  const base = quantity * unitCost;
  return Math.abs(amount - base) <= 0.011 ||
    gstRates.some((rate) => Math.abs(amount - roundMoney(base * (1 + rate / 100))) <= 0.011);
}

function parseRow(line: string, header: ReturnType<typeof findHeader>, summaryRates: number[]): SupplierBillItem | null {
  const tokens = tokensForRow(line);
  let quantity: number | null;
  let unitCost: number | null;
  let perDozen = false;
  let gstRate: number | undefined;
  if (header) {
    const values = header.columns.map(() => '');
    for (let i = header.columns.length - 1; i >= 0; i--) {
      const field = header.columns[i];
      if (/^(?:UNIT|UOM)$/.test(field)) {
        if (unitToken.test(tokens.at(-1) ?? '')) perDozen ||= dozens.test(tokens.pop()!);
        continue;
      }
      const { value, unit } = i === header.qty ? takeQuantity(tokens) : { value: tokens.pop() ?? '', unit: '' };
      perDozen ||= dozens.test(unit);
      if (parseNumber(value) === null) return null;
      values[i] = value;
    }
    quantity = parseNumber(values[header.qty]);
    unitCost = parseNumber(values[header.cost]);
    gstRate = gstRateFromColumns(header.columns, values);
    if (header.total >= 0 && quantity !== null && unitCost !== null &&
      !matchesBillAmount(Number(parseNumber(values[header.total])), quantity, unitCost, summaryRates)) return null;
    if (header.serial && /^\d+[.)]?$/.test(tokens[0] ?? '')) tokens.shift();
  } else {
    const amount = parseNumber(tokens.pop() ?? '');
    unitCost = parseNumber(tokens.pop() ?? '');
    const { value, unit } = takeQuantity(tokens);
    quantity = parseNumber(value);
    perDozen = dozens.test(unit);
    if (amount === null || quantity === null || unitCost === null ||
      !matchesBillAmount(amount, quantity, unitCost, summaryRates)) return null;
    if (/^\d+[.)]$/.test(tokens[0] ?? '')) tokens.shift();
  }
  const name = tokens.join(' ');
  return /\p{L}/u.test(name) && quantity !== null && Number.isSafeInteger(quantity * (perDozen ? 12 : 1)) &&
    quantity > 0 && unitCost !== null
    ? { name, quantity, unitCost, ...(gstRate !== undefined && { gstRate }), ...(perDozen && { unit: 'dozen' }) } : null;
}

export function parseSupplierBill(text: string): SupplierBillItem[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const firstHeader = lines.findIndex(findHeader);
  const summaryRates = gstSummaryRates(lines.slice(Math.max(firstHeader, 0)));
  let header: ReturnType<typeof findHeader> = null;
  const rows: SupplierBillItem[] = [];
  for (const line of lines.slice(Math.max(firstHeader, 0))) {
    const nextHeader = findHeader(line);
    if (nextHeader) {
      header = nextHeader;
      continue;
    }
    if (footer.test(line)) {
      if (header || rows.length) break;
      continue;
    }
    if (nonItem.test(line)) continue;
    const row = parseRow(line, header, summaryRates);
    if (row) rows.push(row);
  }
  return rows;
}
