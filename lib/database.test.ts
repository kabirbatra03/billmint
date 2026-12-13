import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { eq, sql } from 'drizzle-orm';
import { guard, insertRows, retryOnConflict, runBatch } from '@/db/database';
import { migrateSqlite, openSqlite } from '@/db/sqlite';
import { products, productVariants } from '@/db/schema';

function openShop(t: { after(cleanup: () => void): void }) {
  const sqlite = new Database(':memory:');
  t.after(() => sqlite.close());
  const db = openSqlite(sqlite);
  migrateSqlite(db);
  return db;
}

test('a failed guard rolls back the whole batch and retries re-read fresh stock', async (t) => {
  const db = openShop(t);
  await db.insert(products).values({ id: 'tea', ownerId: 'owner', name: 'Tea', sku: 'TEA' });
  await db.insert(productVariants).values({ id: 'box', productId: 'tea', name: 'Box', sku: 'TEA-BOX', metadata: { stockQty: 5 } });

  const sell = async (quantity: number, beforeWrite?: () => Promise<unknown>) => {
    const variant = await db.select().from(productVariants).where(eq(productVariants.id, 'box')).get();
    const stockQty = Number(variant!.metadata!.stockQty);
    if (quantity > stockQty) return Response.json({ error: 'Not enough stock.' }, { status: 409 });
    await beforeWrite?.();
    await runBatch(db, [
      guard(db, sql`(select ${productVariants.metadata} from ${productVariants} where ${productVariants.id} = 'box')
        is ${JSON.stringify(variant!.metadata)}`),
      db.update(products).set({ name: 'Tea (sold)' }).where(eq(products.id, 'tea')),
      db.update(productVariants).set({ metadata: { stockQty: stockQty - quantity } }).where(eq(productVariants.id, 'box')),
    ]);
    return Response.json({ stockQty: stockQty - quantity });
  };

  let raced = false;
  const response = await retryOnConflict(() => sell(2, async () => {
    if (raced) return;
    raced = true;
    await db.update(productVariants).set({ metadata: { stockQty: 4 } }).where(eq(productVariants.id, 'box'));
  }));
  assert.deepEqual(await response.json(), { stockQty: 2 });
  assert.equal((await sell(3)).status, 409);

  await assert.rejects(runBatch(db, [
    db.update(products).set({ name: 'Should roll back' }).where(eq(products.id, 'tea')),
    guard(db, sql`0`),
  ]), /malformed JSON/);
  assert.equal((await db.select().from(products).get())?.name, 'Tea (sold)');
});

test('unique conflicts retry, then give up with a 409', async () => {
  let attempts = 0;
  const response = await retryOnConflict(async () => {
    attempts++;
    throw new Error('Failed query', { cause: new Error('UNIQUE constraint failed: invoices.owner_id, invoices.invoice_number') });
  });
  assert.equal(attempts, 5);
  assert.equal(response.status, 409);
  await assert.rejects(retryOnConflict(async () => { throw new Error('disk I/O error'); }), /disk I\/O/);
});

test('multi-row inserts are split to stay under D1’s 100 bound parameters', async (t) => {
  const db = openShop(t);
  await db.insert(products).values({ id: 'rice', ownerId: 'owner', name: 'Rice', sku: 'RICE' });
  const rows = Array.from({ length: 45 }, (_, index) => ({
    id: `v${index}`, productId: 'rice', name: `Size ${index}`, sku: `RICE-${index}`,
  }));
  const statements = insertRows(db, productVariants, rows);
  for (const statement of statements) {
    assert.ok((statement as unknown as { toSQL(): { params: unknown[] } }).toSQL().params.length <= 100);
  }
  assert.ok(statements.length > 1);
  await runBatch(db, statements);
  assert.equal((await db.select().from(productVariants).all()).length, 45);
});
