import assert from 'node:assert/strict';
import { test } from 'node:test';
import { translate } from './i18n';
import { makePendingBill } from './offline-billing-model';
import { quickBillItemNames, quickFills } from './quick-bill';
import { summarizeSales } from './sales-reports';

test('localized quick-fill labels save the same preset description in every language', () => {
  const fill = quickFills[0];
  const names = (['en', 'ta'] as const).map((language) =>
    quickBillItemNames(fill, (message) => translate(language, message)));
  assert.notEqual(names[0].displayName, names[1].displayName);

  const bills = names.map(({ name }, index) => makePendingBill(
    `local-${index}`, '2026-01-01T00:00:00Z',
    [{ id: 'item', name, description: '', quantity: 1, unitPrice: fill.price, total: fill.price }],
    null, 0, undefined, null,
  ));

  for (const bill of bills) assert.equal(bill.invoice.items[0].description, 'Tailoring');
  const report = summarizeSales(bills.map(({ invoice }) => ({
    ...invoice,
    issueDate: new Date(invoice.issueDate),
    items: invoice.items.map((item) => ({ ...item, productId: null })),
  })));
  assert.deepEqual(report.topItems, [
    { key: 'custom:Tailoring', name: 'Tailoring', quantity: 2, revenue: 1000 },
  ]);
});

test('editing a quick-bill name saves the merchant’s own text', () => {
  assert.deepEqual(quickBillItemNames('  சிறப்புத் தையல்  ', (message) => translate('ta', message)), {
    name: 'சிறப்புத் தையல்',
    displayName: '  சிறப்புத் தையல்  ',
  });
});
