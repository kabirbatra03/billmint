import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { guard, retryOnConflict, runBatch, type Statement } from '@/db/database';
import { shopInvites, shopJoinAttempts, shopMembers, shops } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { findMembership, getShopContextForUser, isShopEmpty, requireUser } from '@/lib/session-server';
import {
  isJoinCode,
  JOIN_ATTEMPT_WINDOW_MS,
  MAX_FAILED_JOIN_ATTEMPTS,
  normalizeJoinCode,
} from '@/lib/shop-access';

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const now = new Date();
    const windowStart = new Date(now.getTime() - JOIN_ATTEMPT_WINDOW_MS);
    const recentFailures = await db
      .select({ count: sql<number>`count(*)` })
      .from(shopJoinAttempts)
      .where(and(eq(shopJoinAttempts.userId, user.id), gte(shopJoinAttempts.attemptedAt, windowStart)))
      .get();
    if ((recentFailures?.count ?? 0) >= MAX_FAILED_JOIN_ATTEMPTS) {
      return apiError('Too many failed join attempts. Please try again in 15 minutes.', 429);
    }

    const body = await readBody(request);
    const code = normalizeJoinCode(body.code);
    if (!isJoinCode(code)) {
      return apiError('Enter a valid 6-digit join code.');
    }

    return retryOnConflict(async () => {
      const attemptNow = new Date();
      const attemptWindowStart = new Date(attemptNow.getTime() - JOIN_ATTEMPT_WINDOW_MS);
      const invite = await db
        .select()
        .from(shopInvites)
        .where(
          and(
            eq(shopInvites.code, code),
            isNull(shopInvites.usedAt),
            isNull(shopInvites.revokedAt),
          ),
        )
        .get();

      if (!invite || invite.expiresAt.getTime() <= attemptNow.getTime()) {
        await db.batch([
          db
            .delete(shopJoinAttempts)
            .where(and(eq(shopJoinAttempts.userId, user.id), lt(shopJoinAttempts.attemptedAt, attemptWindowStart))),
          db.insert(shopJoinAttempts).values({
            id: nanoid(),
            userId: user.id,
            attemptedAt: attemptNow,
          }),
        ]);
        return apiError('This join code is invalid or has expired.', 404);
      }

      const existing = await findMembership(user.id);
      let emptyOwnShopId: string | null = null;
      let revokedMemberId: string | null = null;

      if (existing) {
        if (existing.member.status === 'active') {
          if (existing.shop.id === invite.shopId) {
            return apiError('You are already a member of this shop.', 409);
          }
          if (existing.member.role === 'staff') {
            return apiError('You already belong to another shop. Ask that owner to remove you first.', 409);
          }
          const empty = await isShopEmpty(existing.shop.id, user.id);
          if (!empty) {
            return apiError(
              'This account already owns a shop with data. Create a separate account to join as staff.',
              409,
            );
          }
          emptyOwnShopId = existing.shop.id;
        } else {
          revokedMemberId = existing.member.id;
        }
      }

      const statements: Statement[] = [
        guard(
          db,
          sql`exists (
            select 1 from ${shopInvites}
            where ${shopInvites.id} = ${invite.id}
              and ${shopInvites.usedAt} is null
              and ${shopInvites.revokedAt} is null
              and ${shopInvites.expiresAt} > ${attemptNow.getTime()}
          )`,
        ),
        db
          .update(shopInvites)
          .set({
            usedByUserId: user.id,
            usedAt: attemptNow,
          })
          .where(eq(shopInvites.id, invite.id)),
        db.delete(shopJoinAttempts).where(eq(shopJoinAttempts.userId, user.id)),
      ];

      if (emptyOwnShopId) {
        statements.push(db.delete(shops).where(eq(shops.id, emptyOwnShopId)));
      }
      if (revokedMemberId) {
        statements.push(db.delete(shopMembers).where(eq(shopMembers.id, revokedMemberId)));
      }

      statements.push(
        db.insert(shopMembers).values({
          id: nanoid(),
          shopId: invite.shopId,
          userId: user.id,
          role: 'staff',
          canBill: invite.canBill,
          canInventory: invite.canInventory,
          status: 'active',
          createdAt: attemptNow,
          updatedAt: attemptNow,
        }),
      );

      await runBatch(db, statements);

      const shop = await getShopContextForUser(user);
      return Response.json({ shop }, { headers: { 'Cache-Control': 'no-store' } });
    });
  } catch (error) {
    return serverError(error);
  }
}
