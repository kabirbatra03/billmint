import { db } from '@/db/client';
import { guard, retryOnConflict, runBatch, type Statement, variantUnchanged } from '@/db/database';
import { products, productVariants, stockTransactions } from '@/db/schema';
import { apiError, isNonNegativeNumber, isRecord, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { buildSyncJobStatements } from '@/lib/marketplace-sync';
import { requireShopAccess } from '@/lib/session-server';
import { redactProductCosts } from '@/lib/shop-access';
import { and, eq, sql } from 'drizzle-orm';

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'billing_or_inventory');
    if (access instanceof Response) return access;

    const product = await db.query.products.findFirst({
      where: and(eq(products.ownerId, access.shopId), eq(products.id, id)),
      with: { variants: true },
    });
    return product
      ? Response.json({ product: redactProductCosts(product, access.permissions) })
      : apiError('Product not found.', 404);
  } catch (error) {
    return serverError(error);
  }
}

// Stock edits are sent as per-size changes so they compose with sales recorded
// meanwhile. `editId` makes a retried save apply its stock changes only once.
export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'inventory');
    if (access instanceof Response) return access;

    const { editId, name, costPrice, sellingPrice, stockChanges = [] } = await readBody(request);
    if (typeof editId !== 'string' || !/^[0-9a-z]{16,32}$/.test(editId)) {
      return apiError('Invalid edit identifier.');
    }
    if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
      return apiError('Enter a product name.');
    }
    if ((costPrice !== undefined && !isNonNegativeNumber(costPrice)) ||
      (sellingPrice !== undefined && !isNonNegativeNumber(sellingPrice))) {
      return apiError('Enter valid prices.');
    }
    if (!Array.isArray(stockChanges)) return apiError('Enter valid stock changes.');
    const changes = new Map<string, number>();
    for (const entry of stockChanges) {
      if (!isRecord(entry) || typeof entry.variantId !== 'string' || changes.has(entry.variantId) ||
        typeof entry.change !== 'number' || !Number.isSafeInteger(entry.change)) {
        return apiError('Enter valid stock changes.');
      }
      if (entry.change) changes.set(entry.variantId, entry.change);
    }

    return retryOnConflict(async () => {
      const product = await db.query.products.findFirst({
        where: and(eq(products.ownerId, access.shopId), eq(products.id, id)),
        with: { variants: true },
      });
      if (!product) return apiError('Product not found.', 404);
      const applied = await db.query.stockTransactions.findMany({
        where: and(eq(stockTransactions.ownerId, access.shopId), eq(stockTransactions.referenceId, editId)),
      });
      if (applied.length && (applied.length !== changes.size ||
        applied.some((entry) => changes.get(entry.productVariantId) !== entry.quantity))) {
        return apiError('Your earlier stock save went through. Reopen the item to change it again.', 409);
      }

      const now = new Date();
      const statements: Statement[] = [];
      const updates = [];
      for (const [variantId, change] of applied.length ? [] : changes) {
        const variant = product.variants.find((entry) => entry.id === variantId);
        if (!variant) return apiError('Product variant not found.', 404);
        const metadata = variant.metadata ?? {};
        const previousQty = isNonNegativeNumber(metadata.stockQty) ? metadata.stockQty : 0;
        const stockQty = previousQty + change;
        if (stockQty < 0 || !Number.isSafeInteger(stockQty)) {
          return apiError(`Stock for ${product.name} (${variant.name}) changed. Refresh and try again.`, 409);
        }
        statements.push(variantUnchanged(db, variantId, variant.metadata));
        updates.push({ variantId, metadata, previousQty, stockQty, change });
      }
      if (updates.length) {
        statements.push(guard(db, sql`not exists (select 1 from ${stockTransactions}
          where ${stockTransactions.ownerId} = ${access.shopId} and ${stockTransactions.referenceId} = ${editId})`));
      }

      if (name !== undefined) {
        statements.push(db.update(products).set({ name: (name as string).trim(), updatedAt: now })
          .where(eq(products.id, product.id)));
      }
      if (costPrice !== undefined || sellingPrice !== undefined) {
        statements.push(db.update(productVariants).set({
          ...(costPrice !== undefined && { cost: costPrice as number }),
          ...(sellingPrice !== undefined && { price: sellingPrice as number }),
          updatedAt: now,
        }).where(eq(productVariants.productId, product.id)));
      }
      for (const { variantId, metadata, previousQty, stockQty, change } of updates) {
        statements.push(db.update(productVariants)
          .set({ metadata: { ...metadata, stockQty }, updatedAt: now })
          .where(eq(productVariants.id, variantId)));
        statements.push(db.insert(stockTransactions).values({
          id: nanoid(),
          ownerId: access.shopId,
          productVariantId: variantId,
          type: 'adjustment',
          quantity: change,
          reason: 'Stock edited',
          referenceId: editId,
          metadata: { previousQty, stockQty, actorUserId: access.user.id },
        }));
      }
      if (updates.length) {
        statements.push(
          ...(await buildSyncJobStatements(
            db,
            access.shopId,
            updates.map(({ variantId, stockQty }) => ({ variantId, stockQty })),
            'stock_edit',
            now,
          )),
        );
      }
      await runBatch(db, statements);

      const updated = await db.query.products.findFirst({
        where: eq(products.id, product.id),
        with: { variants: true },
      });
      return Response.json({ product: updated });
    });
  } catch (error) {
    return serverError(error);
  }
}
