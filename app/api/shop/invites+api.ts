import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { retryOnConflict } from '@/db/database';
import { shopInvites } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';
import {
  generateJoinCode,
  INVITE_TTL_MS,
  MAX_ACTIVE_INVITES_PER_SHOP,
} from '@/lib/shop-access';

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const body = await readBody(request);
    const canBill = body.canBill === true;
    const canInventory = body.canInventory === true;
    if (!canBill && !canInventory) {
      return apiError('Select at least one permission (Billing or Inventory).');
    }

    return retryOnConflict(async () => {
      const now = new Date();
      const activeInvites = await db
        .select({ id: shopInvites.id })
        .from(shopInvites)
        .where(
          and(
            eq(shopInvites.shopId, access.shopId),
            isNull(shopInvites.usedAt),
            isNull(shopInvites.revokedAt),
            gt(shopInvites.expiresAt, now),
          ),
        )
        .all();

      if (activeInvites.length >= MAX_ACTIVE_INVITES_PER_SHOP) {
        return apiError('Too many active join codes. Revoke an unused code first.', 409);
      }

      const id = nanoid();
      const code = generateJoinCode();
      const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

      await db
        .insert(shopInvites)
        .values({
          id,
          shopId: access.shopId,
          code,
          canBill,
          canInventory,
          createdByUserId: access.user.id,
          expiresAt,
          createdAt: now,
        })
        .run();

      return Response.json(
        {
          invite: {
            id,
            code,
            canBill,
            canInventory,
            expiresAt: expiresAt.toISOString(),
            createdAt: now.toISOString(),
          },
        },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    });
  } catch (error) {
    return serverError(error);
  }
}
