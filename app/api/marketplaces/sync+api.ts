import { and, desc, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { marketplaceSyncJobs, products, productVariants } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { executeMarketplaceSync, isMarketplace } from '@/lib/marketplace-sync';
import { requireShopAccess } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const rows = await db
      .select({
        id: marketplaceSyncJobs.id,
        marketplace: marketplaceSyncJobs.marketplace,
        productVariantId: marketplaceSyncJobs.productVariantId,
        externalSku: marketplaceSyncJobs.externalSku,
        externalProductId: marketplaceSyncJobs.externalProductId,
        targetQuantity: marketplaceSyncJobs.targetQuantity,
        syncedQuantity: marketplaceSyncJobs.syncedQuantity,
        status: marketplaceSyncJobs.status,
        triggerSource: marketplaceSyncJobs.triggerSource,
        attempts: marketplaceSyncJobs.attempts,
        lastError: marketplaceSyncJobs.lastError,
        lastAttemptAt: marketplaceSyncJobs.lastAttemptAt,
        lastSyncedAt: marketplaceSyncJobs.lastSyncedAt,
        updatedAt: marketplaceSyncJobs.updatedAt,
        productName: products.name,
        variantName: productVariants.name,
        billmintSku: productVariants.sku,
      })
      .from(marketplaceSyncJobs)
      .innerJoin(productVariants, eq(productVariants.id, marketplaceSyncJobs.productVariantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(eq(marketplaceSyncJobs.ownerId, access.shopId), eq(products.ownerId, access.shopId)))
      .orderBy(desc(marketplaceSyncJobs.updatedAt))
      .all();

    const summary = { pending: 0, synced: 0, failed: 0 };
    for (const row of rows) {
      summary[row.status]++;
    }

    const order = { failed: 0, pending: 1, synced: 2 } as const;
    rows.sort((a, b) => order[a.status] - order[b.status] || b.updatedAt.getTime() - a.updatedAt.getTime());

    return Response.json(
      {
        summary,
        jobs: rows.map((row) => ({
          ...row,
          lastAttemptAt: row.lastAttemptAt ? row.lastAttemptAt.toISOString() : null,
          lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
          updatedAt: row.updatedAt.toISOString(),
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const body = await readBody(request);
    if (body.marketplace !== undefined && !isMarketplace(body.marketplace)) {
      return apiError('Choose either Amazon or Myntra.');
    }
    if (body.jobIds !== undefined && (!Array.isArray(body.jobIds) || !body.jobIds.every((id) => typeof id === 'string' && id.trim()))) {
      return apiError('Invalid sync job selection.');
    }
    if (body.retryFailed !== undefined && typeof body.retryFailed !== 'boolean') {
      return apiError('Invalid retry flag.');
    }

    const result = await executeMarketplaceSync(db, access.shopId, {
      marketplace: body.marketplace,
      jobIds: body.jobIds as string[] | undefined,
      retryFailed: body.retryFailed as boolean | undefined,
    });

    return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
