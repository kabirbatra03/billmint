import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInventoryDescription } from './inventory-description';

test('parses the spoken purchase with a total but does not guess how to split it across sizes', () => {
  assert.deepEqual(parseInventoryDescription('I just purchased 10 kurtis size M L price 499'), {
    name: 'kurtis',
    category: 'Kurtis',
    sku: undefined,
    costPrice: undefined,
    sellingPrice: 499,
    mrp: undefined,
    quantity: 10,
    sizes: [{ name: 'M', quantity: undefined }, { name: 'L', quantity: undefined }],
  });
});

test('handles spoken amounts and size names alongside typed purchase details', () => {
  const draft = parseInventoryDescription(
    "I've just bought ten pieces of linen shirts in sizes medium and extra large with cost rupees three hundred and fifty and selling price four hundred ninety-nine rupees each.",
  );
  assert.equal(draft?.name, 'linen shirts');
  assert.equal(draft?.quantity, 10);
  assert.equal(draft?.costPrice, 350);
  assert.equal(draft?.sellingPrice, 499);
  assert.deepEqual(draft?.sizes, [{ name: 'M', quantity: undefined }, { name: 'XL', quantity: undefined }]);
});

test('keeps typed SKU, prices and explicit variant quantities', () => {
  const draft = parseInventoryDescription('Linen shirts, sizes M: 10 and L: 20, cost Rs 950, sell at ₹1899, SKU LS-123.');
  assert.equal(draft?.name, 'Linen shirts');
  assert.equal(draft?.sku, 'LS-123');
  assert.equal(draft?.costPrice, 950);
  assert.equal(draft?.sellingPrice, 1899);
  assert.deepEqual(draft?.sizes, [{ name: 'M', quantity: 10 }, { name: 'L', quantity: 20 }]);
});

test('parses compound prices in abbreviated and full spoken forms', () => {
  for (const [price, expected] of [
    ['four ninety-nine', 499],
    ['four ninety nine', 499],
    ['four hundred ninety nine', 499],
    ['ninety-nine', 99],
    ['one thousand two hundred', 1200],
  ] as const) {
    const draft = parseInventoryDescription(`Linen shirts selling price ${price}`);
    assert.equal(draft?.sellingPrice, expected, price);
    assert.equal(draft?.name, 'Linen shirts', price);
  }
});

test('keeps SKU tokens intact while normalizing spoken fields', () => {
  const draft = parseInventoryDescription('I just purchased ten shirts SKU STOCK-ONE price ninety-nine');
  assert.equal(draft?.sku, 'STOCK-ONE');
  assert.equal(draft?.name, 'shirts');
  assert.equal(draft?.quantity, 10);
  assert.equal(draft?.sellingPrice, 99);
});

test('parses hyphenated and multiword size names', () => {
  const short = parseInventoryDescription('five shirts size large and extra-large');
  assert.deepEqual(short?.sizes.map(({ name }) => name), ['L', 'XL']);
  const draft = parseInventoryDescription('I just purchased five shirts sizes extra small, extra large, x-large, double extra large and xx-large');
  assert.equal(draft?.name, 'shirts');
  assert.equal(draft?.quantity, 5);
  assert.deepEqual(draft?.sizes.map(({ name }) => name), ['XS', 'XL', 'XXL']);
});

test('retains per-size stock and words within a typed name', () => {
  const draft = parseInventoryDescription('Add One-Shoulder Kurtis, sizes L and XL, 25 pieces each, cost ₹1,200.');
  assert.equal(draft?.name, 'One-Shoulder Kurtis');
  assert.equal(draft?.quantity, undefined);
  assert.equal(draft?.costPrice, 1200);
  assert.deepEqual(draft?.sizes, [{ name: 'L', quantity: 25 }, { name: 'XL', quantity: 25 }]);
  assert.equal(parseInventoryDescription('I just purchased 10 pieces.'), null);
});
