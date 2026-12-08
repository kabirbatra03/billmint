import type { Invoice, InvoiceItem } from '@/db/schema';
import { invoiceGstRows } from './gst';

export type SalesPeriod = 'daily' | 'monthly';

const istOffset = 330 * 60_000;

export function salesPeriodKey(period: SalesPeriod, date = new Date()) {
  return new Date(date.getTime() + istOffset).toISOString().slice(0, period === 'daily' ? 10 : 7);
}

export function salesPeriodRange(period: SalesPeriod, key: string) {
  const pattern = period === 'daily' ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}$/;
  if (!pattern.test(key)) return null;
  const start = new Date(`${period === 'daily' ? key : `${key}-01`}T00:00:00+05:30`);
  if (!Number.isFinite(start.getTime()) || salesPeriodKey(period, start) !== key) return null;
  const end = new Date(start.getTime() + istOffset);
  if (period === 'daily') end.setUTCDate(end.getUTCDate() + 1);
  else end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end: new Date(end.getTime() - istOffset) };
}

export function shiftSalesPeriod(period: SalesPeriod, key: string, direction: -1 | 1) {
  const range = salesPeriodRange(period, key);
  if (!range) return key;
  const target = direction === 1 ? range.end : new Date(range.start.getTime() - 1);
  const next = salesPeriodKey(period, target);
  return salesPeriodRange(period, next) ? next : key;
}

type ReportInvoice = Pick<Invoice, 'issueDate' | 'subtotal' | 'taxAmount' | 'total' | 'metadata' |
  'shopGstin' | 'shopStateCode' | 'placeOfSupply'> & {
  items: Pick<InvoiceItem, 'productId' | 'description' | 'quantity' | 'total'>[];
};

type DailyTotal = { date: string; invoiceCount: number; total: number };
type TopItem = { key: string; name: string; quantity: number; revenue: number };

export function summarizeSales(rows: readonly ReportInvoice[]) {
  const paise = (amount: number) => Math.round(amount * 100);
  const totals = { subtotal: 0, discount: 0, tax: 0, total: 0 };
  const gst = { CGST: 0, SGST: 0, IGST: 0, GST: 0 };
  const days = new Map<string, DailyTotal>();
  const items = new Map<string, TopItem>();

  for (const invoice of rows) {
    const total = paise(invoice.total);
    const discount = invoice.metadata?.discountAmount;
    totals.subtotal += paise(invoice.subtotal);
    totals.discount += typeof discount === 'number' && Number.isFinite(discount) ? paise(discount) : 0;
    totals.tax += paise(invoice.taxAmount);
    totals.total += total;
    for (const [type, amount] of invoiceGstRows(invoice)) gst[type] += paise(amount);

    const date = salesPeriodKey('daily', invoice.issueDate);
    const day = days.get(date) ?? { date, invoiceCount: 0, total: 0 };
    day.invoiceCount++;
    day.total += total;
    days.set(date, day);

    for (const line of invoice.items) {
      const key = line.productId ? `product:${line.productId}` : `custom:${line.description}`;
      const item = items.get(key) ?? { key, name: line.description, quantity: 0, revenue: 0 };
      item.quantity += line.quantity;
      item.revenue += paise(line.total);
      items.set(key, item);
    }
  }

  return {
    invoiceCount: rows.length,
    subtotal: totals.subtotal / 100,
    discount: totals.discount / 100,
    netSales: (totals.total - totals.tax) / 100,
    total: totals.total / 100,
    gst: {
      total: totals.tax / 100,
      cgst: gst.CGST / 100,
      sgst: gst.SGST / 100,
      igst: gst.IGST / 100,
      unsplit: gst.GST / 100,
    },
    dailyTotals: [...days.values()]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((day) => ({ ...day, total: day.total / 100 })),
    topItems: [...items.values()]
      .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity || a.key.localeCompare(b.key))
      .slice(0, 5)
      .map((item) => ({ ...item, revenue: item.revenue / 100 })),
  };
}

export type SalesReport = ReturnType<typeof summarizeSales>;

export function salesReportOfflineMessage(online: boolean, report?: SalesReport) {
  if (online) return undefined;
  return report
    ? 'Showing the last loaded report for this period. Reconnect to refresh it.'
    : 'Reconnect to load the sales report for this period.';
}
