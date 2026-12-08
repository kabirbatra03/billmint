import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoiceGstRows } from './gst';
import { acknowledgeBill, availableProducts, checkoutForSync, emptyBillingData, enqueueBill, makePendingBill, reconcileStock, rejectBill } from './offline-billing-model';

const catalog = [{
  id: 'product', name: 'Cotton Tote', sku: 'TOTE', description: null, metadata: {},
  variants: [{ id: 'variant', name: 'Default', sku: 'TOTE-D', price: 100, cost: 50, metadata: { stockQty: 5 } }],
}];

const line = {
  id: 'line', productId: 'product', productVariantId: 'variant', name: 'Cotton Tote', description: '',
  quantity: 2, unitPrice: 100, total: 200, taxRate: 5,
};

const date = '2024-01-01T10:00:00.000Z';
const first = makePendingBill('local-first', date, [line], null, 10, undefined, undefined);
const second = makePendingBill('local-second', date, [line], null, 0, undefined, undefined);

test('udhaar and partial payments survive the offline queue without changing legacy checkout defaults', () => {
  const customer = { id: 'customer', name: 'Anita', phone: null };
  for (const amount of [0, 50.25]) {
    const bill = makePendingBill('local-payment', date, [line], customer, 10, undefined, undefined, amount);
    const restored: typeof bill = JSON.parse(JSON.stringify(bill));
    assert.equal(restored.invoice.paidAmount, amount);
    assert.equal(restored.invoice.balanceDue, 189 - amount);
    assert.equal(checkoutForSync(restored).paidAmount, amount);
  }
  assert.equal(first.invoice.balanceDue, 0);
  assert.equal(first.invoice.paidAmount, 189);
  assert.equal(checkoutForSync(first).paidAmount, undefined);
  assert.throws(() => makePendingBill('local-credit', date, [line], null, 0, undefined, undefined, 0), /Choose a customer/);
});

test('a saved bill keeps its temporary number, amounts and stock reservation after serialization', () => {
  const saved = enqueueBill({ ...emptyBillingData, products: catalog }, first);
  const restored = JSON.parse(JSON.stringify(saved)) as typeof saved;
  assert.equal(restored.pending[0].invoice.invoiceNumber, 'OFF-FIRST');
  assert.equal(restored.pending[0].invoice.total, 189);
  assert.equal(restored.pending[0].checkout.clientId, first.invoice.id);
  assert.equal(restored.pending[0].checkout.savedAt, date);
  assert.equal(availableProducts(restored)?.[0].variants[0].metadata?.stockQty, 3);
  assert.throws(() => enqueueBill(restored, makePendingBill(
    'local-over', date, [{ ...line, quantity: 4, total: 400 }], null, 0, undefined, undefined,
  )), /Not enough stock/);
});

test('acknowledging the same bill twice updates its number and moves stock only once', () => {
  const saved = enqueueBill(enqueueBill({ ...emptyBillingData, products: catalog }, first), second);
  const confirmed = { ...first.invoice, pendingSync: false, invoiceNumber: 'INV-0001' };
  const acknowledged = acknowledgeBill(saved, confirmed);
  assert.deepEqual(acknowledged.pending, [second]);
  assert.deepEqual(acknowledged.receipts, [confirmed]);
  assert.equal(availableProducts(acknowledged)?.[0].variants[0].metadata?.stockQty, 1);
  assert.equal(acknowledgeBill(acknowledged, confirmed), acknowledged);
});

test('a rejected bill stays reserved with its error when a later bill is acknowledged', () => {
  const saved = enqueueBill(enqueueBill({ ...emptyBillingData, products: catalog }, first), second);
  const rejected = rejectBill(saved, first.invoice.id, 'Not enough stock.');
  assert.deepEqual(rejected.pending.map(({ invoice }) => invoice.id), [first.invoice.id, second.invoice.id]);
  const uploaded = { ...second.invoice, pendingSync: false, invoiceNumber: 'INV-0001' };
  const updated = acknowledgeBill(rejected, uploaded);
  assert.equal(updated.pending[0].invoice.pendingSyncError, 'Not enough stock.');
  assert.equal(updated.receipts[0], uploaded);
  assert.equal(availableProducts(updated)?.[0].variants[0].metadata?.stockQty, 1);
});

test('uploads the saved GST registration and place of supply, including explicit nulls', () => {
  const shop = { gstin: '07ABCDE1234F1ZH', stateCode: '07' };
  const registered = makePendingBill('local-gst', date, [line], null, 0, '27', shop);
  const checkout = checkoutForSync(JSON.parse(JSON.stringify(registered)));
  assert.equal(checkout.shopGstin, shop.gstin);
  assert.equal(checkout.shopStateCode, '07');
  assert.equal(checkout.placeOfSupply, '27');
  const unregistered = checkoutForSync(makePendingBill('local-unregistered', date, [line], null, 0, undefined, null));
  assert.equal(unregistered.shopGstin, null);
  assert.equal(unregistered.shopStateCode, null);
  assert.equal(unregistered.placeOfSupply, null);
});

test('saved bills use split GST for the shop state, IGST for another state, and GST without registration', () => {
  const shop = { gstin: '07ABCDE1234F1Z2', stateCode: '07' };
  const items = [{ ...line, quantity: 1, unitPrice: 1, total: 1 }];
  const sameState = makePendingBill('local-same-state', date, items, null, 0, undefined, shop);
  const interstate = makePendingBill('local-interstate', date, items, null, 0, '27', shop);
  const unregistered = makePendingBill('local-unregistered', date, items, null, 0, '27', null);

  assert.deepEqual(invoiceGstRows(sameState.invoice), [['CGST', 0.03], ['SGST', 0.02]]);
  assert.deepEqual(invoiceGstRows(interstate.invoice), [['IGST', 0.05]]);
  assert.deepEqual(invoiceGstRows(unregistered.invoice), [['GST', 0.05]]);
});

test('an unloaded GST profile leaves the server default intact after restoring the bill', () => {
  for (const placeOfSupply of [undefined, '27']) {
    const bill = makePendingBill('local-unloaded', date, [line], null, 0, placeOfSupply, undefined);
    const restored = JSON.parse(JSON.stringify(bill)) as typeof bill;
    const checkout = checkoutForSync(restored);
    assert.equal('shopGstin' in checkout, false);
    assert.equal('shopStateCode' in checkout, false);
    assert.equal(checkout.placeOfSupply, placeOfSupply);
  }
});

test('catalog refresh overlays only pending bills not already applied to the server stock', () => {
  const saved = enqueueBill(enqueueBill({ ...emptyBillingData, products: catalog }, first), second);
  const serverProducts = [
    { ...catalog[0], variants: [{ ...catalog[0].variants[0], metadata: { stockQty: 3 } }] },
    { ...catalog[0], id: 'new', variants: [] },
  ];
  const confirmed = { ...first.invoice, pendingSync: false, invoiceNumber: 'INV-0001' };
  const refreshed = reconcileStock(saved, serverProducts, [confirmed]);
  assert.deepEqual(refreshed.pending, [second]);
  assert.deepEqual(refreshed.receipts, [confirmed]);
  assert.equal(availableProducts(refreshed)?.[0].variants[0].metadata?.stockQty, 1);
  assert.equal(availableProducts(refreshed)?.[1].id, 'new');
  assert.equal(acknowledgeBill(refreshed, confirmed), refreshed);
});
