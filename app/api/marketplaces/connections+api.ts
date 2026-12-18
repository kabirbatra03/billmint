import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { guard, retryOnConflict, runBatch, type Statement, variantUnchanged } from '@/db/database';
import {
  marketplaceConnections,
  marketplaceSkuMappings,
  marketplaceSyncJobs,
  products,
  productVariants,
} from '@/db/schema';
import { apiError, isNonNegativeNumber, readBody, serverError } from '@/lib/api-server';
import {
  isMarketplace,
  MARKETPLACES,
  redactConnection,
  validateConnectionUpdate,
} from '@/lib/marketplace-sync';
import { nanoid } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const rows = await db
      .select()
      .from(marketplaceConnections)
      .where(eq(marketplaceConnections.ownerId, access.shopId))
      .all();
    const byMarketplace = new Map(rows.map((row) => [row.marketplace, row]));

    return Response.json(
      {
        connections: MARKETPLACES.map((marketplace) =>
          redactConnection(marketplace, byMarketplace.get(marketplace)),
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const body = await readBody(request);
    if (!isMarketplace(body.marketplace)) {
      return apiError('Choose either Amazon or Myntra.');
    }
    const marketplace = body.marketplace;

    return retryOnConflict(async () => {
      const existing = await db
        .select()
        .from(marketplaceConnections)
        .where(
          and(
            eq(marketplaceConnections.ownerId, access.shopId),
            eq(marketplaceConnections.marketplace, marketplace),
          ),
        )
        .get();

      const validated = validateConnectionUpdate(marketplace, body, existing);
      if (!validated.value) return apiError(validated.error ?? 'Invalid connection settings.');

      const now = new Date();
      const { mode, enabled, sellerId, marketplaceRegionId, apiEndpoint, credentials } = validated.value;
      const reEnabled = Boolean(existing && !existing.enabled && enabled);

      const statements: Statement[] = [];
      if (existing) {
        statements.push(
          db
            .update(marketplaceConnections)
            .set({
              mode,
              enabled,
              sellerId,
              marketplaceRegionId,
              apiEndpoint,
              credentials,
              updatedAt: now,
            })
            .where(
              and(
                eq(marketplaceConnections.id, existing.id),
                eq(marketplaceConnections.ownerId, access.shopId),
              ),
            ),
        );
      } else {
        statements.push(
          db.insert(marketplaceConnections).values({
            id: nanoid(),
            ownerId: access.shopId,
            marketplace,
            mode,
            enabled,
            sellerId,
            marketplaceRegionId,
            apiEndpoint,
            credentials,
            createdAt: now,
            updatedAt: now,
          }),
        );
      }

      if (reEnabled) {
        const mappedRows = await db
          .select({
            mappingId: marketplaceSkuMappings.id,
            productVariantId: marketplaceSkuMappings.productVariantId,
            externalSku: marketplaceSkuMappings.externalSku,
            externalProductId: marketplaceSkuMappings.externalProductId,
            variantMetadata: productVariants.metadata,
          })
          .from(marketplaceSkuMappings)
          .innerJoin(productVariants, eq(productVariants.id, marketplaceSkuMappings.productVariantId))
          .innerJoin(products, eq(products.id, productVariants.productId))
          .where(
            and(
              eq(marketplaceSkuMappings.ownerId, access.shopId),
              eq(marketplaceSkuMappings.marketplace, marketplace),
              eq(products.ownerId, access.shopId),
            ),
          )
          .all();

        for (const row of mappedRows) {
          const targetQuantity = isNonNegativeNumber(row.variantMetadata?.stockQty)
            ? Math.trunc(row.variantMetadata.stockQty)
            : 0;
          statements.push(
            variantUnchanged(db, row.productVariantId, row.variantMetadata),
            guard(
              db,
              sql`exists (
                select 1 from ${marketplaceSkuMappings}
                where ${marketplaceSkuMappings.id} = ${row.mappingId}
                  and ${marketplaceSkuMappings.ownerId} = ${access.shopId}
                  and ${marketplaceSkuMappings.externalSku} = ${row.externalSku}
                  and ${marketplaceSkuMappings.externalProductId} is ${row.externalProductId ?? null}
              )`,
            ),
            db
              .insert(marketplaceSyncJobs)
              .values({
                id: nanoid(),
                ownerId: access.shopId,
                marketplace,
                productVariantId: row.productVariantId,
                externalSku: row.externalSku,
                externalProductId: row.externalProductId,
                targetQuantity,
                status: 'pending',
                triggerSource: 'stock_edit',
                attempts: 0,
                lastError: null,
                createdAt: now,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: [
                  marketplaceSyncJobs.ownerId,
                  marketplaceSyncJobs.marketplace,
                  marketplaceSyncJobs.productVariantId,
                ],
                set: {
                  externalSku: row.externalSku,
                  externalProductId: row.externalProductId,
                  targetQuantity,
                  status: 'pending',
                  triggerSource: 'stock_edit',
                  lastError: null,
                  updatedAt: now,
                },
              }),
          );
        }
      }

      await runBatch(db, statements);

      const saved = await db
        .select()
        .from(marketplaceConnections)
        .where(
          and(
            eq(marketplaceConnections.ownerId, access.shopId),
            eq(marketplaceConnections.marketplace, marketplace),
          ),
        )
        .get();

      return Response.json(
        { connection: redactConnection(marketplace, saved) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    });
  } catch (error) {
    return serverError(error);
  }
}
