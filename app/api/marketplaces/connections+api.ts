import { and, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { retryOnConflict, runBatch } from '@/db/database';
import { marketplaceConnections } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import {
  isMarketplace,
  MARKETPLACES,
  redactConnection,
  validateConnectionUpdate,
} from '@/lib/marketplace-sync';
import { nanoid } from '@/lib/nanoid';
import { requireUser } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const rows = await db
      .select()
      .from(marketplaceConnections)
      .where(eq(marketplaceConnections.ownerId, user.id))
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
    const user = await requireUser(request);
    if (user instanceof Response) return user;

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
            eq(marketplaceConnections.ownerId, user.id),
            eq(marketplaceConnections.marketplace, marketplace),
          ),
        )
        .get();

      const validated = validateConnectionUpdate(marketplace, body, existing);
      if (!validated.value) return apiError(validated.error ?? 'Invalid connection settings.');

      const now = new Date();
      const { mode, enabled, sellerId, marketplaceRegionId, apiEndpoint, credentials } = validated.value;

      if (existing) {
        await runBatch(db, [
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
                eq(marketplaceConnections.ownerId, user.id),
              ),
            ),
        ]);
      } else {
        await runBatch(db, [
          db.insert(marketplaceConnections).values({
            id: nanoid(),
            ownerId: user.id,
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
        ]);
      }

      const saved = await db
        .select()
        .from(marketplaceConnections)
        .where(
          and(
            eq(marketplaceConnections.ownerId, user.id),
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
