import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoiceDocument } from './invoice-document';
import type { InvoiceData } from './merchant-data';
import { invoiceUpiPaymentUri, isUpiId, upiPaymentUri } from './upi';
import { upiQrSvg } from './upi-qr';

test('accepts UPI ID punctuation but rejects missing handles, spaces and extra separators', () => {
  for (const id of ['name@bank', 'Your.Shop-123@Bank', '123_name@bank']) assert.equal(isUpiId(id), true);
  for (const id of ['', 'name', '@bank', 'name@', 'name @bank', 'name@bank@other', 'name@bank&am=1']) {
    assert.equal(isUpiId(id), false, id);
  }
});

test('encodes a UPI payment URI with the exact bill total and both invoice reference fields', () => {
  const uri = upiPaymentUri('test.shop@bank', 'दुकान & Sons', 1234.5, 'INV-1 / 2#3');
  assert.equal(uri, 'upi://pay?pa=test.shop%40bank&pn=%E0%A4%A6%E0%A5%81%E0%A4%95%E0%A4%BE%E0%A4%A8%20%26%20Sons' +
    '&am=1234.50&cu=INR&tn=INV-1%20%2F%202%233&tr=INV-1%20%2F%202%233');
  assert.match(upiPaymentUri('test.shop@bank', ' ', 1, 'INV-1') ?? '', /&pn=test.shop%40bank&am=1\.00&/);
});

test('omits payment URIs without a usable payee or positive payable amount', () => {
  for (const id of [undefined, null, '', 'bad-id']) assert.equal(upiPaymentUri(id, 'Shop', 1, 'INV-1'), null);
  for (const amount of [0, 0.001, -1, NaN, Infinity]) {
    assert.equal(upiPaymentUri('test.shop@bank', 'Shop', amount, 'INV-1'), null);
  }
});

test('invoice QR uses the total for paid checkout, the balance for credit, and no QR after repayment', () => {
  const invoice = { invoiceNumber: 'INV-1', total: 100, balanceDue: 0, metadata: null };
  assert.match(invoiceUpiPaymentUri('shop@bank', 'Shop', invoice) ?? '', /&am=100\.00&/);
  const paidAtCheckout = { ...invoice, metadata: { paidAtCheckout: 100 } };
  assert.match(invoiceUpiPaymentUri('shop@bank', 'Shop', paidAtCheckout) ?? '', /&am=100\.00&/);
  for (const initialPayment of [0, 40]) {
    const udhaar = { ...invoice, metadata: { paidAtCheckout: initialPayment } };
    const outstanding = { ...udhaar, balanceDue: 27.25 };
    assert.match(invoiceUpiPaymentUri('shop@bank', 'Shop', outstanding) ?? '', /&am=27\.25&/);
    assert.equal(invoiceUpiPaymentUri('shop@bank', 'Shop', udhaar), null);
  }
});

test('invoice PDF HTML embeds the local QR graphic only when the shop has a UPI ID', () => {
  const invoice: InvoiceData = {
    id: 'invoice', invoiceNumber: 'INV-0012', status: 'unsent', issueDate: '2024-01-01T10:00:00.000Z',
    subtotal: 100, taxAmount: 5, total: 105, metadata: null, shopGstin: null, shopStateCode: null,
    placeOfSupply: null, customer: null, items: [],
  };
  const issuer = 'Test shop';
  const qr = upiQrSvg(upiPaymentUri('test.shop@bank', issuer, invoice.total, invoice.invoiceNumber));
  assert.ok(qr);
  assert.match(qr, /^<svg.*viewBox="0 0 \d+ \d+".*<path /);
  const withQr = invoiceDocument(invoice, issuer, qr);
  assert.match(withQr, /<section class="upi-payment">/);
  assert.ok(withQr.includes(qr));
  const noQr = invoiceDocument(invoice, issuer, upiQrSvg(upiPaymentUri(null, issuer, invoice.total, invoice.invoiceNumber)));
  assert.doesNotMatch(noQr, /<svg|upi-payment|Scan to pay/);
});
