import { and, eq, inArray } from 'drizzle-orm';
import type { db } from '@/db/client';
import { products, productVariants, stockTransactions } from '@/db/schema';
import { isNonNegativeNumber, isRecord } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { isSupplierBillGstRate, MAX_SUPPLIER_BILL_ROWS, supplierBillNameKey, type SupplierBillItem } from '@/lib/supplier-bill';

type StockRow = Pick<SupplierBillItem, 'name' | 'quantity' | 'unitCost'> &
  ({ variantId: null; gstRate: number } | { variantId: string });
type StockImport = { importId: string; rows: StockRow[] };

export function readSupplierBillStock(body: Record<string, unknown>): StockImport | null {
  const { importId, rows } = body;
  if (typeof importId !== 'string' || !/^[0-9a-z]{16,32}$/.test(importId) ||
    !Array.isArray(rows) || !rows.length || rows.length > MAX_SUPPLIER_BILL_ROWS) return null;
  const cleanRows: StockRow[] = [];
  for (const row of rows) {
    if (!isRecord(row) || typeof row.name !== 'string' || !row.name.trim() || row.name.trim().length > 160 ||
      typeof row.quantity !== 'number' || !Number.isSafeInteger(row.quantity) || row.quantity <= 0 ||
      !isNonNegativeNumber(row.unitCost) || !Number.isSafeInteger(Math.round(row.unitCost * 100)) ||
      row.unitCost !== Math.round(row.unitCost * 100) / 100 ||
      (row.variantId !== null && (typeof row.variantId !== 'string' || !row.variantId || row.variantId.length > 128))) return null;
    const item = { name: row.name.trim(), quantity: row.quantity, unitCost: row.unitCost };
    if (row.variantId === null) {
      if (!isSupplierBillGstRate(row.gstRate)) return null;
      cleanRows.push({ ...item, variantId: null, gstRate: row.gstRate });
    } else {
      cleanRows.push({ ...item, variantId: row.variantId });
    }
  }
  return { importId, rows: cleanRows };
}

export function receiveSupplierBillStock(database: typeof db, ownerId: string, { importId, rows }: StockImport) {
  return database.transaction((tx) => {
    const referenceId = `supplier-bill:${importId}`;
    const previous = tx.query.stockTransactions.findMany({
      where: and(eq(stockTransactions.ownerId, ownerId), eq(stockTransactions.referenceId, referenceId)),
    }).sync();
    if (previous.length) {
      const same = previous.length === rows.length && previous.every(({ metadata }) => {
        const index = metadata?.lineIndex;
        return typeof index === 'number' && metadata?.line === JSON.stringify(rows[index]);
      });
      return same ? { count: rows.length } :
        { error: 'This bill was already saved. Return to Stock to see the updated inventory.', status: 409 };
    }

    const requestedIds = [...new Set(rows.flatMap(({ variantId }) => variantId === null ? [] : [variantId]))];
    const existing = requestedIds.length ? tx.select({ variant: productVariants }).from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(eq(products.ownerId, ownerId), inArray(productVariants.id, requestedIds))).all() : [];
    if (existing.length !== requestedIds.length) {
      return { error: 'An inventory item is no longer available in this shop. Select another item and try again.', status: 404 };
    }

    const variants = new Map(existing.map(({ variant }) => [variant.id, variant]));
    const newProducts = new Map<string, { id: string; name: string; sku: string; variantId: string; cost: number; gstRate: number }>();
    const runningQty = new Map<string, number>();
    const planned = [];
    for (const row of rows) {
      let variantId: string;
      if (row.variantId === null) {
        const key = supplierBillNameKey(row.name);
        let product = newProducts.get(key);
        if (!product) {
          const id = nanoid();
          product = {
            id, name: row.name, sku: `BILL-${id.toUpperCase()}`, variantId: nanoid(), cost: row.unitCost, gstRate: row.gstRate,
          };
          newProducts.set(key, product);
        } else if (product.gstRate !== row.gstRate) {
          return { error: `Enter the same GST rate for every row creating ${row.name}.`, status: 400 };
        }
        variantId = product.variantId;
      } else {
        variantId = row.variantId;
      }
      const metadata = row.variantId === null ? { size: 'Default' } : variants.get(variantId)?.metadata ?? {};
      const previousQty = runningQty.get(variantId) ?? (isNonNegativeNumber(metadata.stockQty) ? metadata.stockQty : 0);
      const stockQty = previousQty + row.quantity;
      if (!Number.isSafeInteger(stockQty)) {
        return { error: `Stock for ${row.name} is out of range. Check the quantity and try again.`, status: 409 };
      }
      runningQty.set(variantId, stockQty);
      planned.push({ row, variantId, metadata, previousQty, stockQty });
    }

    for (const { id, name, sku, variantId, cost, gstRate } of newProducts.values()) {
      tx.insert(products).values({ id, ownerId, name, sku, metadata: { gstRate } }).run();
      tx.insert(productVariants).values({
        id: variantId, productId: id, name: 'Default', sku: `${sku}-Default`, price: cost,
      }).run();
    }
    const now = new Date();
    for (const [lineIndex, { row, variantId, metadata, previousQty, stockQty }] of planned.entries()) {
      tx.update(productVariants).set({ cost: row.unitCost, metadata: { ...metadata, stockQty }, updatedAt: now })
        .where(eq(productVariants.id, variantId)).run();
      tx.insert(stockTransactions).values({
        id: nanoid(), ownerId, productVariantId: variantId, type: 'in', quantity: row.quantity,
        reason: 'Supplier bill', referenceId,
        metadata: { previousQty, stockQty, unitCost: row.unitCost, lineIndex, line: JSON.stringify(row) },
      }).run();
    }
    return { count: rows.length };
  }, { behavior: 'immediate' });
}
