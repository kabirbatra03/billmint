import { strToU8, zipSync } from 'fflate';
import { invoiceGstRows } from './gst';
import { invoiceLineAmounts } from './money';
import { salesPeriodKey, salesPeriodRange } from './sales-reports';

export function gstExportRange(params: URLSearchParams) {
  const month = params.get('month');
  if (month !== null) {
    if (params.has('from') || params.has('to')) return null;
    return salesPeriodRange('monthly', month);
  }
  const first = salesPeriodRange('daily', params.get('from') ?? '');
  const last = salesPeriodRange('daily', params.get('to') ?? '');
  if (!first || !last || first.start > last.start) return null;
  return { start: first.start, end: last.end };
}

export type GstExportInvoice = {
  invoiceNumber: string;
  issueDate: string;
  shopGstin: string | null;
  shopStateCode: string | null;
  placeOfSupply: string | null;
  subtotal: number;
  taxAmount: number;
  total: number;
  customer: { name: string; phone: string | null; email: string | null; gstin: string | null } | null;
  items: { hsn: string; taxRate?: number; total: number }[];
};

const taxKeys = ['CGST', 'SGST', 'IGST', 'GST'] as const;
const taxHeaders = ['CGST', 'SGST', 'IGST', 'Unsplit GST', 'Total GST'];
const paise = (value: number) => Math.round(value * 100);
const rupees = (value: number) => (value / 100).toFixed(2);

function taxBreakdown(invoice: GstExportInvoice, taxPaise: number) {
  const tax = { CGST: 0, SGST: 0, IGST: 0, GST: 0 };
  for (const [kind, amount] of invoiceGstRows({ ...invoice, taxAmount: taxPaise / 100 })) tax[kind] = paise(amount);
  return tax;
}

type Tax = ReturnType<typeof taxBreakdown>;
const taxColumns = (tax: Tax) => [
  ...taxKeys.map((kind) => rupees(tax[kind])),
  rupees(taxKeys.reduce((sum, kind) => sum + tax[kind], 0)),
];

function csv(rows: string[][]) {
  return '\uFEFF' + rows.map((row) => row.map((cell) => {
    const safe = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(cell) ? `'${cell}` : cell;
    return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
  }).join(',')).join('\r\n') + '\r\n';
}

export function buildGstExport(invoices: GstExportInvoice[], range: NonNullable<ReturnType<typeof gstExportRange>>) {
  const from = salesPeriodKey('daily', range.start);
  const to = salesPeriodKey('daily', new Date(range.end.getTime() - 1));
  const totals = { taxable: 0, total: 0, tax: { CGST: 0, SGST: 0, IGST: 0, GST: 0 } };
  const groups = new Map<string, { hsn: string; rate: string; taxable: number; tax: Tax }>();
  const invoiceRows = [[
    'Invoice number', 'Invoice date (IST)', 'Customer name', 'Customer phone', 'Customer email', 'Customer GSTIN',
    'Shop GSTIN', 'Shop state code', 'Place of supply', 'Taxable value', ...taxHeaders, 'Invoice total',
  ]];
  const addGroup = (hsn: string, rate: string, taxable: number, tax: Tax) => {
    const key = JSON.stringify([hsn, rate]);
    const group = groups.get(key) ?? { hsn, rate, taxable: 0, tax: { CGST: 0, SGST: 0, IGST: 0, GST: 0 } };
    group.taxable += taxable;
    for (const kind of taxKeys) group.tax[kind] += tax[kind];
    groups.set(key, group);
  };

  for (const invoice of invoices) {
    const { customer, items } = invoice;
    const total = paise(invoice.total);
    const taxPaise = paise(invoice.taxAmount);
    const taxable = total - taxPaise;
    const tax = taxBreakdown(invoice, taxPaise);
    totals.taxable += taxable;
    totals.total += total;
    for (const kind of taxKeys) totals.tax[kind] += tax[kind];
    invoiceRows.push([
      invoice.invoiceNumber, salesPeriodKey('daily', new Date(invoice.issueDate)), customer?.name ?? '',
      customer?.phone ?? '', customer?.email ?? '', customer?.gstin ?? '', invoice.shopGstin ?? '',
      invoice.shopStateCode ?? '', invoice.placeOfSupply ?? '', rupees(taxable), ...taxColumns(tax), rupees(total),
    ]);

    const lines = [...invoiceLineAmounts(items, invoice.subtotal, (paise(invoice.subtotal) - taxable) / 100)];
    if (!lines.length || lines.reduce((sum, line) => sum + paise(line.taxableAmount), 0) !== taxable ||
      lines.reduce((sum, line) => sum + paise(line.taxAmount), 0) !== taxPaise) {
      addGroup('', '', taxable, tax);
      continue;
    }
    let runningTax = 0;
    let previousTax = taxBreakdown(invoice, 0);
    for (const [index, line] of lines.entries()) {
      runningTax += paise(line.taxAmount);
      const nextTax = taxBreakdown(invoice, runningTax);
      const lineTax = { ...nextTax };
      for (const kind of taxKeys) lineTax[kind] -= previousTax[kind];
      const { hsn, taxRate } = items[index];
      addGroup(hsn, taxRate === undefined ? '' : String(taxRate), paise(line.taxableAmount), lineTax);
      previousTax = nextTax;
    }
  }

  const hsnRows = [['HSN', 'GST rate (%)', 'Taxable value', ...taxHeaders]];
  for (const { hsn, rate, taxable, tax } of [...groups.values()].sort((a, b) =>
    a.hsn.localeCompare(b.hsn) || a.rate.localeCompare(b.rate, undefined, { numeric: true }))) {
    hsnRows.push([hsn, rate, rupees(taxable), ...taxColumns(tax)]);
  }
  const summaryRows = [
    ['From (IST)', 'To (IST)', 'Invoice count', 'Taxable value', ...taxHeaders, 'Invoice total'],
    [from, to, String(invoices.length), rupees(totals.taxable), ...taxColumns(totals.tax), rupees(totals.total)],
  ];
  return {
    filename: `billmint-gst-${from}_to_${to}.zip`,
    bytes: zipSync({
      'invoices.csv': strToU8(csv(invoiceRows)),
      'hsn-rates.csv': strToU8(csv(hsnRows)),
      'gst-summary.csv': strToU8(csv(summaryRows)),
    }),
  };
}
