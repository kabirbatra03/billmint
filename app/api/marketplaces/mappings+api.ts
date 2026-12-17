import { and, asc, eq, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { retryOnConflict, runBatch, type Statement } from '@/db/database';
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
  normalizeExternalProductId,
  normalizeExternalSku,
} from '@/lib/marketplace-sync';
import { nanoid } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const rows = await db
      .select({
        id: marketplaceSkuMappings.id,
        marketplace: marketplaceSkuMappings.marketplace,
        productVariantId: marketplaceSkuMappings.productVariantId,
        externalSku: marketplaceSkuMappings.externalSku,
        externalProductId: marketplaceSkuMappings.externalProductId,
        updatedAt: marketplaceSkuMappings.updatedAt,
        variantName: productVariants.name,
        billmintSku: productVariants.sku,
        variantMetadata: productVariants.metadata,
        productId: products.id,
        productName: products.name,
      })
      .from(marketplaceSkuMappings)
      .innerJoin(productVariants, eq(productVariants.id, marketplaceSkuMappings.productVariantId))
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(and(eq(marketplaceSkuMappings.ownerId, access.shopId), eq(products.ownerId, access.shopId)))
      .orderBy(asc(products.name), asc(productVariants.name), asc(marketplaceSkuMappings.marketplace))
      .all();

    return Response.json(
      {
        mappings: rows.map(({ variantMetadata, updatedAt, ...row }) => ({
          ...row,
          stockQty: isNonNegativeNumber(variantMetadata?.stockQty) ? variantMetadata.stockQty : 0,
          updatedAt: updatedAt.toISOString(),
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
    if (!isMarketplace(body.marketplace)) {
      return apiError('Choose either Amazon or Myntra.');
    }
    if (typeof body.productVariantId !== 'string' || !body.productVariantId.trim()) {
      return apiError('Select a product variant to map.');
    }
    const externalSku = normalizeExternalSku(body.externalSku);
    if (!externalSku) {
      return apiError('Enter a valid marketplace SKU.');
    }
    const externalProductId = normalizeExternalProductId(body.externalProductId);
    if (externalProductId === undefined) {
      return apiError('Enter a valid ASIN or Style ID.');
    }

    const marketplace = body.marketplace;
    const productVariantId = body.productVariantId.trim();

    return retryOnConflict(async () => {
      const ownedVariant = await db
        .select({
          variant: productVariants,
          product: products,
        })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(and(eq(productVariants.id, productVariantId), eq(products.ownerId, access.shopId)))
        .get();

      if (!ownedVariant) {
        return apiError('Product variant not found.', 404);
      }

      const duplicateSku = await db
        .select({ id: marketplaceSkuMappings.id })
        .from(marketplaceSkuMappings)
        .where(
          and(
            eq(marketplaceSkuMappings.ownerId, access.shopId),
            eq(marketplaceSkuMappings.marketplace, marketplace),
            eq(marketplaceSkuMappings.externalSku, externalSku),
            ne(marketplaceSkuMappings.productVariantId, productVariantId),
          ),
        )
        .get();

      if (duplicateSku) {
        return apiError('That marketplace SKU is already mapped to another variant.', 409);
      }

      const existing = await db
        .select()
        .from(marketplaceSkuMappings)
        .where(
          and(
            eq(marketplaceSkuMappings.ownerId, access.shopId),
            eq(marketplaceSkuMappings.marketplace, marketplace),
            eq(marketplaceSkuMappings.productVariantId, productVariantId),
          ),
        )
        .get();

      const connection = await db
        .select()
        .from(marketplaceConnections)
        .where(
          and(
            eq(marketplaceConnections.ownerId, access.shopId),
            eq(marketplaceConnections.marketplace, marketplace),
          ),
        )
        .get();

      const now = new Date();
      const mappingId = existing?.id ?? nanoid();
      const stockQty = isNonNegativeNumber(ownedVariant.variant.metadata?.stockQty)
        ? Math.trunc(ownedVariant.variant.metadata.stockQty)
        : 0;

      const statements: Statement[] = [];
      if (existing) {
        statements.push(
          db
            .update(marketplaceSkuMappings)
            .set({ externalSku, externalProductId, updatedAt: now })
            .where(
              and(
                eq(marketplaceSkuMappings.id, existing.id),
                eq(marketplaceSkuMappings.ownerId, access.shopId),
              ),
            ),
        );
      } else {
        statements.push(
          db.insert(marketplaceSkuMappings).values({
            id: mappingId,
            ownerId: access.shopId,
            marketplace,
            productVariantId,
            externalSku,
            externalProductId,
            createdAt: now,
            updatedAt: now,
          }),
        );
      }

      if (!connection || connection.enabled) {
        statements.push(
          db
            .insert(marketplaceSyncJobs)
            .values({
              id: nanoid(),
              ownerId: access.shopId,
              marketplace,
              productVariantId,
              externalSku,
              externalProductId,
              targetQuantity: stockQty,
              status: 'pending',
              triggerSource: 'mapping',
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
                externalSku,
                externalProductId,
                targetQuantity: stockQty,
                status: 'pending',
                triggerSource: 'mapping',
                lastError: null,
                updatedAt: now,
              },
            }),
        );
      }

      await runBatch(db, statements);

      return Response.json(
        {
          mapping: {
            id: mappingId,
            marketplace,
            productVariantId,
            externalSku,
            externalProductId,
            productId: ownedVariant.product.id,
            productName: ownedVariant.product.name,
            variantName: ownedVariant.variant.name,
            billmintSku: ownedVariant.variant.sku,
            stockQty,
            updatedAt: now.toISOString(),
          },
        },
        { status: existing ? 200 : 201 },
      );
    });
  } catch (error) {
    return serverError(error);
  }
}
