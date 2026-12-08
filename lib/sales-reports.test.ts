import assert from 'node:assert/strict';
import { test } from 'node:test';
import { salesPeriodKey, salesPeriodRange, salesReportOfflineMessage, shiftSalesPeriod, summarizeSales } from './sales-reports';

test('report periods use IST, with an exclusive end and valid calendar dates', () => {
  const day = salesPeriodRange('daily', '2024-02-29');
  assert.equal(day?.start.toISOString(), '2024-02-28T18:30:00.000Z');
  assert.equal(day?.end.toISOString(), '2024-02-29T18:30:00.000Z');
  assert.equal(salesPeriodRange('daily', '2025-02-29'), null);
  assert.equal(salesPeriodRange('daily', '2024-2-29'), null);
  assert.equal(salesPeriodRange('monthly', '2024-13'), null);
  assert.equal(salesPeriodKey('daily', new Date('2024-02-29T18:29:59.999Z')), '2024-02-29');
  assert.equal(salesPeriodKey('daily', new Date('2024-02-29T18:30:00.000Z')), '2024-03-01');
  const month = salesPeriodRange('monthly', '2024-12');
  assert.equal(month?.start.toISOString(), '2024-11-30T18:30:00.000Z');
  assert.equal(month?.end.toISOString(), '2024-12-31T18:30:00.000Z');
  assert.equal(shiftSalesPeriod('daily', '2024-03-01', -1), '2024-02-29');
  assert.equal(shiftSalesPeriod('monthly', '2024-12', 1), '2025-01');
});

test('summarizes saved amounts, GST snapshots, dates and top items in paise', () => {
  const base = {
    issueDate: new Date('2024-02-29T18:30:00Z'),
    shopGstin: 'saved GSTIN',
    shopStateCode: '07',
    placeOfSupply: '07',
    subtotal: 9,
    metadata: { discountAmount: 0.03 },
    taxAmount: 0.05,
    total: 9.02,
    items: [{ productId: 'p1', description: 'Cotton tote', quantity: 2, total: 9 }],
  };
  const report = summarizeSales([
    base,
    { ...base, issueDate: new Date('2024-02-29T18:29:59Z'), placeOfSupply: '06', subtotal: 3, metadata: {},
      taxAmount: 0.12, total: 3.12, items: [{ productId: 'p1', description: 'Tote', quantity: 1, total: 3 }] },
    { ...base, shopGstin: null, subtotal: 10, metadata: {}, taxAmount: 0.25, total: 10.25,
      items: [{ productId: null, description: 'Cotton tote', quantity: 5, total: 10 }] },
  ]);
  assert.deepEqual(report, {
    invoiceCount: 3, subtotal: 22, discount: 0.03, netSales: 21.97, total: 22.39,
    gst: { total: 0.42, cgst: 0.03, sgst: 0.02, igst: 0.12, unsplit: 0.25 },
    dailyTotals: [
      { date: '2024-03-01', invoiceCount: 2, total: 19.27 },
      { date: '2024-02-29', invoiceCount: 1, total: 3.12 },
    ],
    topItems: [
      { key: 'product:p1', name: 'Cotton tote', quantity: 3, revenue: 12 },
      { key: 'custom:Cotton tote', name: 'Cotton tote', quantity: 5, revenue: 10 },
    ],
  });
});

test('an empty period has zero totals and no entries', () => {
  assert.deepEqual(summarizeSales([]), {
    invoiceCount: 0, subtotal: 0, discount: 0, netSales: 0, total: 0,
    gst: { total: 0, cgst: 0, sgst: 0, igst: 0, unsplit: 0 },
    dailyTotals: [], topItems: [],
  });
});

test('the offline notice distinguishes an unavailable report from a previously loaded empty report', () => {
  const emptyReport = summarizeSales([]);
  assert.equal(salesReportOfflineMessage(false), 'Reconnect to load the sales report for this period.');
  assert.equal(salesReportOfflineMessage(false, emptyReport), 'Showing the last loaded report for this period. Reconnect to refresh it.');
  assert.equal(salesReportOfflineMessage(true), undefined);
  assert.equal(salesReportOfflineMessage(true, emptyReport), undefined);
});
