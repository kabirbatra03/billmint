import { and, asc, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { chunk, retryOnConflict, runBatch, type Statement, variantUnchanged } from '@/db/database';
import {
  marketplaceConnections,
  marketplaceSkuMappings,
  marketplaceSyncJobs,
  products,
  productVariants,
  stockTransactions,
} from '@/db/schema';
import { apiError, isNonNegativeNumber, readBody, serverError } from '@/lib/api-server';
import {
  buildMarketplaceStockCsv,
  buildSyncJobStatements,
  isMarketplace,
  parseMarketplaceStockCsv,
} from '@/lib/marketplace-sync';
import { nanoid } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const params = new URL(request.url).searchParams;
    const marketplace = params.get('marketplace');
    if (!isMarketplace(marketplace)) {
      return apiError('Choose either amazon or myntra to export a stock CSV.');
    }
    const markSynced = params.get('markSynced') !== 'false';

    const rows = await db
      .select({
        mappingId: marketplaceSkuMappings.id,
        productVariantId: marketplaceSkuMappings.productVariantId,
        externalSku: marketplaceSkuMappings.externalSku,
        externalProductId: marketplaceSkuMappings.externalProductId,
        productName: products.name,
        variantName: productVariants.name,
        billmintSku: productVariants.sku,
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
      .orderBy(asc(products.name), asc(productVariants.name))
      .all();

    const feedRows = rows.map((row) => ({
      externalSku: row.externalSku,
      externalProductId: row.externalProductId,
      quantity: isNonNegativeNumber(row.variantMetadata?.stockQty)
        ? Math.trunc(row.variantMetadata.stockQty)
        : 0,
      productName: row.productName,
      variantName: row.variantName,
      billmintSku: row.billmintSku,
    }));

    const csv = buildMarketplaceStockCsv(marketplace, feedRows);
    const today = new Date().toISOString().slice(0, 10);
    const filename = `billmint-${marketplace}-stock-${today}.csv`;

    const connection = await db
      .select({ mode: marketplaceConnections.mode })
      .from(marketplaceConnections)
      .where(
        and(
          eq(marketplaceConnections.ownerId, access.shopId),
          eq(marketplaceConnections.marketplace, marketplace),
        ),
      )
      .get();

    const shouldMarkSynced = markSynced && (!connection || connection.mode === 'csv');

    let markedSynced = 0;
    if (shouldMarkSynced && rows.length) {
      const now = new Date();
      const statements: Statement[] = rows.map((row, index) => {
        const qty = feedRows[index].quantity;
        return db
          .insert(marketplaceSyncJobs)
          .values({
            id: nanoid(),
            ownerId: access.shopId,
            marketplace,
            productVariantId: row.productVariantId,
            externalSku: row.externalSku,
            externalProductId: row.externalProductId,
            targetQuantity: qty,
            syncedQuantity: qty,
            status: 'synced',
            triggerSource: 'stock_edit',
            attempts: 1,
            lastError: null,
            lastAttemptAt: now,
            lastSyncedAt: now,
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
              targetQuantity: qty,
              syncedQuantity: qty,
              status: 'synced',
              lastError: null,
              lastAttemptAt: now,
              lastSyncedAt: now,
              updatedAt: now,
            },
          });
      });

      statements.push(
        db
          .insert(marketplaceConnections)
          .values({
            id: nanoid(),
            ownerId: access.shopId,
            marketplace,
            mode: 'csv',
            enabled: true,
            lastSyncedAt: now,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [marketplaceConnections.ownerId, marketplaceConnections.marketplace],
            set: {
              lastSyncedAt: now,
              updatedAt: now,
            },
          }),
      );

      for (const part of chunk(statements, 20)) {
        await runBatch(db, part);
      }
      markedSynced = rows.length;
    }

    return Response.json(
      { filename, csv, rowCount: feedRows.length, markedSynced },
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
    if (typeof body.csv !== 'string' || !body.csv.trim()) {
      return apiError('Paste or upload a stock CSV to import.');
    }
    if (body.csv.length > 512_000) {
      return apiError('CSV file is too large (max 500 KB).');
    }

    const marketplace = body.marketplace;
    const parsed = parseMarketplaceStockCsv(marketplace, body.csv);
    if (!parsed.rows.length) {
      return apiError(parsed.errors[0] ?? 'No valid stock rows found in CSV.');
    }

    return retryOnConflict(async () => {
      const ownedVariants = await db
        .select({
          variant: productVariants,
          product: products,
        })
        .from(productVariants)
        .innerJoin(products, eq(products.id, productVariants.productId))
        .where(eq(products.ownerId, access.shopId))
        .all();

      const variantById = new Map(ownedVariants.map(({ variant }) => [variant.id, variant]));
      const variantBySku = new Map(ownedVariants.map(({ variant }) => [variant.sku.toLowerCase(), variant]));

      const existingMappings = await db
        .select()
        .from(marketplaceSkuMappings)
        .where(
          and(
            eq(marketplaceSkuMappings.ownerId, access.shopId),
            eq(marketplaceSkuMappings.marketplace, marketplace),
          ),
        )
        .all();
      const mappingByExactExternalSku = new Map(
        existingMappings.map((mapping) => [mapping.externalSku, mapping]),
      );
      const mappingsByLowerExternalSku = new Map<string, (typeof existingMappings)[number][]>();
      for (const mapping of existingMappings) {
        const lower = mapping.externalSku.toLowerCase();
        const list = mappingsByLowerExternalSku.get(lower) ?? [];
        list.push(mapping);
        mappingsByLowerExternalSku.set(lower, list);
      }
      const mappingByVariantId = new Map(
        existingMappings.map((mapping) => [mapping.productVariantId, mapping]),
      );

      const findMappingByExternalSku = (externalSku: string) => {
        const exact = mappingByExactExternalSku.get(externalSku);
        if (exact) return exact;
        const candidates = mappingsByLowerExternalSku.get(externalSku.toLowerCase());
        return candidates?.length === 1 ? candidates[0] : undefined;
      };

      const now = new Date();
      const statements: Statement[] = [];
      const changedVariants = new Map<string, number>();
      const runningQtyByVariant = new Map<string, number>();
      const guardedVariants = new Set<string>();
      const unmatchedSkus: string[] = [];
      let updated = 0;
      let mappingsCreated = 0;

      for (const row of parsed.rows) {
        let mapping = findMappingByExternalSku(row.externalSku);
        let variant = mapping ? variantById.get(mapping.productVariantId) : undefined;

        if (!variant && row.billmintSku) {
          variant = variantBySku.get(row.billmintSku.toLowerCase());
          if (variant && !mappingByVariantId.has(variant.id)) {
            const newMapping = {
              id: nanoid(),
              ownerId: access.shopId,
              marketplace,
              productVariantId: variant.id,
              externalSku: row.externalSku,
              externalProductId: row.externalProductId,
              createdAt: now,
              updatedAt: now,
            };
            statements.push(db.insert(marketplaceSkuMappings).values(newMapping));
            mapping = newMapping;
            mappingByExactExternalSku.set(row.externalSku, newMapping);
            const lower = row.externalSku.toLowerCase();
            const list = mappingsByLowerExternalSku.get(lower) ?? [];
            list.push(newMapping);
            mappingsByLowerExternalSku.set(lower, list);
            mappingByVariantId.set(variant.id, newMapping);
            mappingsCreated++;
          }
        }

        if (!variant || !mapping) {
          unmatchedSkus.push(row.externalSku);
          continue;
        }

        const metadata = variant.metadata ?? {};
        const initialQty = isNonNegativeNumber(metadata.stockQty) ? Math.trunc(metadata.stockQty) : 0;
        const previousQty = runningQtyByVariant.get(variant.id) ?? initialQty;
        if (!guardedVariants.has(variant.id)) {
          statements.push(variantUnchanged(db, variant.id, variant.metadata));
          guardedVariants.add(variant.id);
        }
        statements.push(
          db
            .update(productVariants)
            .set({ metadata: { ...metadata, stockQty: row.quantity }, updatedAt: now })
            .where(eq(productVariants.id, variant.id)),
        );
        if (row.quantity !== previousQty) {
          statements.push(
            db.insert(stockTransactions).values({
              id: nanoid(),
              ownerId: access.shopId,
              productVariantId: variant.id,
              type: 'adjustment',
              quantity: row.quantity - previousQty,
              reason: `Marketplace CSV import (${marketplace})`,
              metadata: { previousQty, stockQty: row.quantity, marketplace, externalSku: row.externalSku },
            }),
          );
        }
        runningQtyByVariant.set(variant.id, row.quantity);

        // Mark this marketplace's sync job as synced since we just imported from it
        statements.push(
          db
            .insert(marketplaceSyncJobs)
            .values({
              id: nanoid(),
              ownerId: access.shopId,
              marketplace,
              productVariantId: variant.id,
              externalSku: mapping.externalSku,
              externalProductId: mapping.externalProductId,
              targetQuantity: row.quantity,
              syncedQuantity: row.quantity,
              status: 'synced',
              triggerSource: 'csv_import',
              attempts: 1,
              lastError: null,
              lastAttemptAt: now,
              lastSyncedAt: now,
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
                targetQuantity: row.quantity,
                syncedQuantity: row.quantity,
                status: 'synced',
                triggerSource: 'csv_import',
                lastError: null,
                lastAttemptAt: now,
                lastSyncedAt: now,
                updatedAt: now,
              },
            }),
        );

        changedVariants.set(variant.id, row.quantity);
        updated++;
      }

      // Enqueue pending sync jobs for OTHER marketplaces mapped to the updated variants
      if (changedVariants.size) {
        statements.push(
          ...(await buildSyncJobStatements(
            db,
            access.shopId,
            [...changedVariants].map(([variantId, stockQty]) => ({ variantId, stockQty })),
            'csv_import',
            now,
            marketplace,
          )),
        );
      }

      if (statements.length) {
        await runBatch(db, statements);
      }

      return Response.json({
        updated,
        mappingsCreated,
        unmatchedSkus,
        errors: parsed.errors,
      });
    });
  } catch (error) {
    return serverError(error);
  }
}
