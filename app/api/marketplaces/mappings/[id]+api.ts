import { and, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { runBatch } from '@/db/database';
import { marketplaceSkuMappings, marketplaceSyncJobs } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { requireUser } from '@/lib/session-server';

export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const existing = await db
      .select()
      .from(marketplaceSkuMappings)
      .where(and(eq(marketplaceSkuMappings.id, id), eq(marketplaceSkuMappings.ownerId, user.id)))
      .get();

    if (!existing) {
      return apiError('SKU mapping not found.', 404);
    }

    await runBatch(db, [
      db
        .delete(marketplaceSkuMappings)
        .where(and(eq(marketplaceSkuMappings.id, existing.id), eq(marketplaceSkuMappings.ownerId, user.id))),
      db
        .delete(marketplaceSyncJobs)
        .where(
          and(
            eq(marketplaceSyncJobs.ownerId, user.id),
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
