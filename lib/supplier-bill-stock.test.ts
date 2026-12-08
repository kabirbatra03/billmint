import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { cartLine, catalogSummary } from '@/lib/catalog';
import * as schema from '@/db/schema';
import { readSupplierBillStock, receiveSupplierBillStock } from './supplier-bill-stock';

const { products, productVariants, stockTransactions } = schema;
const importId = 'supplierbill0001';
const newRow = { name: 'Basmati Rice 5kg', quantity: 12, unitCost: 1200.50, variantId: null, gstRate: 5 };

function openCatalog(t: { after(cleanup: () => void): void }) {
  const sqlite = new Database(':memory:');
  t.after(() => sqlite.close());
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: 'drizzle' });
  db.insert(products).values([
    { id: 'owner-product', ownerId: 'owner', name: 'Tea', sku: 'TEA' },
    { id: 'other-product', ownerId: 'other', name: 'Tea', sku: 'TEA' },
  ]).run();
  db.insert(productVariants).values([
    { id: 'owner-variant', productId: 'owner-product', name: 'Box', sku: 'TEA-BOX', price: 95, cost: 50,
      metadata: { stockQty: 2, size: 'Box' } },
    { id: 'other-variant', productId: 'other-product', name: 'Box', sku: 'TEA-BOX', price: 95, cost: 50,
      metadata: { stockQty: 2 } },
  ]).run();
  return db;
}

test('receives new and existing stock, retaining selling price and recording each line exactly once', (t) => {
  const db = openCatalog(t);
  const importData = { importId, rows: [newRow, { name: 'Tea', quantity: 3, unitCost: 70, variantId: 'owner-variant' },
    { name: 'Tea', quantity: 1, unitCost: 72, variantId: 'owner-variant' }] };
  const parsed = readSupplierBillStock(importData);
  assert.ok(parsed);
  assert.deepEqual(receiveSupplierBillStock(db, 'owner', parsed), { count: 3 });
  assert.deepEqual(receiveSupplierBillStock(db, 'owner', parsed), { count: 3 });
  assert.equal(receiveSupplierBillStock(db, 'owner', { ...parsed, rows: [newRow] }).status, 409);
  const imported = db.query.products.findFirst({ where: eq(products.name, newRow.name), with: { variants: true } }).sync();
  assert.equal(imported?.ownerId, 'owner');
  assert.equal(imported?.variants[0].cost, newRow.unitCost);
  assert.equal(imported?.variants[0].metadata?.stockQty, 12);
  const existing = db.query.productVariants.findFirst({ where: eq(productVariants.id, 'owner-variant') }).sync();
  assert.equal(existing?.cost, 72);
  assert.equal(existing?.price, 95);
  assert.deepEqual(existing?.metadata, { stockQty: 6, size: 'Box' });
  assert.deepEqual(db.select().from(stockTransactions).all().map(({ ownerId, type, quantity, metadata }) => (
    [ownerId, type, quantity, metadata?.previousQty, metadata?.stockQty]
  )), [['owner', 'in', 12, 0, 12], ['owner', 'in', 3, 2, 5], ['owner', 'in', 1, 5, 6]]);
});

test('rejects another owner’s variant without creating any products or movements', (t) => {
  const db = openCatalog(t);
  const result = receiveSupplierBillStock(db, 'owner', {
    importId, rows: [newRow, { name: 'Tea', quantity: 4, unitCost: 70, variantId: 'other-variant' }],
  });
  assert.equal(result.status, 404);
  assert.equal(db.select().from(products).all().length, 2);
  assert.deepEqual(db.select().from(stockTransactions).all(), []);
  assert.equal(db.query.productVariants.findFirst({ where: eq(productVariants.id, 'other-variant') }).sync()?.metadata?.stockQty, 2);
  assert.deepEqual(receiveSupplierBillStock(db, 'other', { importId, rows: [newRow] }), { count: 1 });
  assert.deepEqual(receiveSupplierBillStock(db, 'owner', { importId, rows: [newRow] }), { count: 1 });
});

test('rejects nonpositive or fractional quantities, bad prices and missing variant destinations', () => {
  for (const invalid of [{ quantity: 0 }, { quantity: 1.5 }, { unitCost: -2 }, { unitCost: 0.123 },
    { unitCost: Infinity }, { variantId: undefined }]) {
    assert.equal(readSupplierBillStock({ importId, rows: [{ ...newRow, ...invalid }] }), null);
  }
});

test('requires an explicit GST rate for new items and uses it at checkout', (t) => {
  const db = openCatalog(t);
  for (const gstRate of [undefined, -1, 101, 2.555, '5']) {
    assert.equal(readSupplierBillStock({ importId, rows: [{ ...newRow, gstRate }] }), null);
  }
  const bill = readSupplierBillStock({ importId, rows: [newRow] });
  assert.ok(bill);
  assert.deepEqual(receiveSupplierBillStock(db, 'owner', bill), { count: 1 });
  const imported = db.query.products.findFirst({ where: eq(products.name, newRow.name), with: { variants: true } }).sync();
  assert.ok(imported);
  assert.equal(cartLine(catalogSummary(imported), imported.variants[0], 1).taxRate, 5);
});
