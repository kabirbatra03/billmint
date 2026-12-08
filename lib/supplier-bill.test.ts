import assert from 'node:assert/strict';
import test from 'node:test';
import { billTextFromFragments, dozenStockUnit, dozenStockValues, parseSupplierBill } from './supplier-bill';

test('reads GST invoice rows and ignores metadata, taxes and totals', () => {
  assert.deepEqual(parseSupplierBill(`
    Krishna Wholesale Traders 2 3 6
    GSTIN: 27ABCDE1234F1Z5
    Sr. No. | Description of Goods | HSN | Qty | Rate | GST % | Amount
    1 | Basmati Rice 5 kg | 100630 | 12 PCS | ₹ 1,200.50 | 5% | 15,126.30
    2 | Groundnut Oil 1L | 1508 | 6 | Rs. 140.00 | 5% | 882.00
    Sub Total 2 3 6 18 500.00
  `), [
    { name: 'Basmati Rice 5 kg', quantity: 12, unitCost: 1200.5, gstRate: 5 },
    { name: 'Groundnut Oil 1L', quantity: 6, unitCost: 140, gstRate: 5 },
  ]);
});

test('reads simple bills with and without column labels', () => {
  assert.deepEqual(parseSupplierBill('Item Quantity UOM Unit Price\n3 Roses Tea 10 NOS 76.20'), [
    { name: '3 Roses Tea', quantity: 10, unitCost: 76.2 },
  ]);
  assert.deepEqual(parseSupplierBill('1. Wheat Flour 5kg 3pcs 800.00 2,400.00\nBad Row 5 9 70\nTotal 2,400.00'), [
    { name: 'Wheat Flour 5kg', quantity: 3, unitCost: 800 },
  ]);
});

test('does not round fractional stock or guess missing table fields', () => {
  assert.deepEqual(parseSupplierBill('Description HSN Qty Rate Amount\nFlour 1001 1.5 80.00 120.00\nOil 1508 2 120.00\nGrand Total 900'), []);
});

test('does not shift a numeric product suffix into Qty when the line total is missing', () => {
  assert.deepEqual(parseSupplierBill('Description Qty Rate Amount\nSoap 100 2 50\nSoap 100 2 50 100'), [
    { name: 'Soap 100', quantity: 2, unitCost: 50 },
  ]);
});

test('accepts base and GST-inclusive amounts when explicit rates are in the bill summary', () => {
  assert.deepEqual(parseSupplierBill([
    'Description Qty Rate Amount',
    'Soap 100 2 50',
    'Tea 2 50 118',
    'Rice 2 50 100',
    'Flour 2 50 105',
    'Sub Total 300',
    'CGST @ 9% 9',
    'SGST @ 9% 9',
    'GST 5% 5',
  ].join('\n')), [
    { name: 'Tea', quantity: 2, unitCost: 50 },
    { name: 'Rice', quantity: 2, unitCost: 50 },
    { name: 'Flour', quantity: 2, unitCost: 50 },
  ]);
  assert.deepEqual(parseSupplierBill('Tea 2 50 118\nTotal 118\nIGST 18% 18'), [
    { name: 'Tea', quantity: 2, unitCost: 50 },
  ]);
});

test('counts Tax % and Total Amount as one column each', () => {
  assert.deepEqual(parseSupplierBill('Description Qty Rate Tax % Amount\nSoap 2 50 5% 105'), [
    { name: 'Soap', quantity: 2, unitCost: 50, gstRate: 5 },
  ]);
  assert.deepEqual(parseSupplierBill('Description Qty Rate Total Amount\nSoap 2 50 100'), [
    { name: 'Soap', quantity: 2, unitCost: 50 },
  ]);
});

test('preserves dozen quantities and costs for stock-unit review', () => {
  assert.deepEqual(parseSupplierBill('Description Qty UOM Rate Amount\nSoap 2 DOZ 240 480'), [
    { name: 'Soap', quantity: 2, unitCost: 240, unit: 'dozen' },
  ]);
  assert.deepEqual(parseSupplierBill('Description Qty Rate\nPencils 1.5dozen 100'), [
    { name: 'Pencils', quantity: 1.5, unitCost: 100, unit: 'dozen' },
  ]);
  assert.deepEqual(parseSupplierBill('Pencils 2 DOZ 120 240'), [
    { name: 'Pencils', quantity: 2, unitCost: 120, unit: 'dozen' },
  ]);
});

test('converts dozen quantities and costs only for stock that is counted in pieces', () => {
  const piece = dozenStockUnit('single', 'pcs');
  const dozen = dozenStockUnit('pack', undefined, 'dozen');
  assert.equal(dozenStockUnit('pack', undefined), undefined);
  assert.equal(dozenStockUnit(null, undefined), 'piece');
  assert.ok(piece);
  assert.ok(dozen);
  assert.deepEqual(dozenStockValues(1.5, 100, piece), { quantity: 18, unitCost: 8.33 });
  assert.deepEqual(dozenStockValues(2, 120, dozen), { quantity: 2, unitCost: 120 });
});

test('prefills GST from percentage columns but not from tax amounts', () => {
  assert.deepEqual(parseSupplierBill('Item Qty Rate CGST % SGST % Amount\nTea 2 50 2.5 2.5 105'), [
    { name: 'Tea', quantity: 2, unitCost: 50, gstRate: 5 },
  ]);
  assert.deepEqual(parseSupplierBill('Item Qty Rate GST Amount\nTea 2 50 18.00 118'), [
    { name: 'Tea', quantity: 2, unitCost: 50 },
  ]);
});

test('prefers the applied GST over unused zero-rate columns', () => {
  assert.deepEqual(parseSupplierBill('Item Qty Rate CGST % SGST % IGST % Amount\nTea 2 50 9 9 0 118\nRice 2 50 0 0 5 105\nFlour 2 50 0 0 0 100'), [
    { name: 'Tea', quantity: 2, unitCost: 50, gstRate: 18 },
    { name: 'Rice', quantity: 2, unitCost: 50, gstRate: 5 },
    { name: 'Flour', quantity: 2, unitCost: 50, gstRate: 0 },
  ]);
});

test('reads rows when OCR confuses a zero with O or splits a decimal', () => {
  assert.deepEqual(parseSupplierBill([
    'No. Description HSN Qty Rate GST % Amount',
    '1 Basmati Rice 5kg 100630 12 480.00 5% 5760.O0',
    '2 SunflOwer Oil 1L 151219 8 129. 00 5% 1032. 00',
  ].join('\n')), [
    { name: 'Basmati Rice 5kg', quantity: 12, unitCost: 480, gstRate: 5 },
    { name: 'SunflOwer Oil 1L', quantity: 8, unitCost: 129, gstRate: 5 },
  ]);
});

test('joins fragmented OCR columns by vertical position and reads left to right', () => {
  const text = billTextFromFragments([
    { text: '6 70 420', x: 200, y: 42, height: 10 },
    { text: 'Qty Rate Amount', x: 200, y: 10, height: 12 },
    { text: 'Item', x: 5, y: 11, height: 11 },
    { text: 'Masala Chai', x: 5, y: 40, height: 12 },
  ]);
  assert.equal(text, 'Item Qty Rate Amount\nMasala Chai 6 70 420');
  assert.deepEqual(parseSupplierBill(text), [{ name: 'Masala Chai', quantity: 6, unitCost: 70 }]);
});
