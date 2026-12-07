import { db } from '@/db/client';
import { products, productVariants, stockTransactions } from '@/db/schema';
import { apiError, isNonNegativeNumber, isRecord, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { requireUser } from '@/lib/session-server';
import { and, eq } from 'drizzle-orm';

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const product = await db.query.products.findFirst({
      where: and(eq(products.ownerId, user.id), eq(products.id, id)),
      with: { variants: true },
    });
    return product ? Response.json({ product }) : apiError('Product not found.', 404);
  } catch (error) {
    return serverError(error);
  }
}

// Stock edits are sent as per-size changes so they compose with sales recorded
// meanwhile. `editId` makes a retried save apply its stock changes only once.
export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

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

    return db.transaction((tx) => {
      const product = tx.query.products.findFirst({
        where: and(eq(products.ownerId, user.id), eq(products.id, id)),
        with: { variants: true },
      }).sync();
      if (!product) return apiError('Product not found.', 404);
      const applied = tx.query.stockTransactions.findMany({
        where: and(eq(stockTransactions.ownerId, user.id), eq(stockTransactions.referenceId, editId)),
      }).sync();
      if (applied.length && (applied.length !== changes.size ||
        applied.some((entry) => changes.get(entry.productVariantId) !== entry.quantity))) {
        return apiError('Your earlier stock save went through. Reopen the item to change it again.', 409);
      }

      const now = new Date();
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
        updates.push({ variantId, metadata, previousQty, stockQty, change });
      }

      if (name !== undefined) {
        tx.update(products).set({ name: (name as string).trim(), updatedAt: now })
          .where(eq(products.id, product.id)).run();
      }
      if (costPrice !== undefined || sellingPrice !== undefined) {
        tx.update(productVariants).set({
          ...(costPrice !== undefined && { cost: costPrice as number }),
          ...(sellingPrice !== undefined && { price: sellingPrice as number }),
          updatedAt: now,
        }).where(eq(productVariants.productId, product.id)).run();
      }
      for (const { variantId, metadata, previousQty, stockQty, change } of updates) {
        tx.update(productVariants)
          .set({ metadata: { ...metadata, stockQty }, updatedAt: now })
          .where(eq(productVariants.id, variantId)).run();
        tx.insert(stockTransactions).values({
          id: nanoid(),
          ownerId: user.id,
          productVariantId: variantId,
          type: 'adjustment',
          quantity: change,
          reason: 'Stock edited',
          referenceId: editId,
          metadata: { previousQty, stockQty },
        }).run();
      }

      const updated = tx.query.products.findFirst({
        where: eq(products.id, product.id),
        with: { variants: true },
      }).sync();
      return Response.json({ product: updated });
    }, { behavior: 'immediate' });
  } catch (error) {
    return serverError(error);
  }
}
