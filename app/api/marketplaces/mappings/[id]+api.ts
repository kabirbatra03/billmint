import { and, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { runBatch } from '@/db/database';
import { marketplaceSkuMappings, marketplaceSyncJobs } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';

export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const existing = await db
      .select()
      .from(marketplaceSkuMappings)
      .where(and(eq(marketplaceSkuMappings.id, id), eq(marketplaceSkuMappings.ownerId, access.shopId)))
      .get();

    if (!existing) {
      return apiError('SKU mapping not found.', 404);
    }

    await runBatch(db, [
      db
        .delete(marketplaceSkuMappings)
        .where(and(eq(marketplaceSkuMappings.id, existing.id), eq(marketplaceSkuMappings.ownerId, access.shopId))),
      db
        .delete(marketplaceSyncJobs)
        .where(
          and(
            eq(marketplaceSyncJobs.ownerId, access.shopId),
            eq(marketplaceSyncJobs.marketplace, existing.marketplace),
            eq(marketplaceSyncJobs.productVariantId, existing.productVariantId),
          ),
        ),
    ]);

    return Response.json({ deleted: true, id: existing.id });
  } catch (error) {
    return serverError(error);
  }
}
