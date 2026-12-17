import { and, asc, desc, eq, gt, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { shopInvites, shopMembers, user } from '@/db/schema';
import { serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const now = new Date();
    const [memberRows, inviteRows] = await db.batch([
      db
        .select({
          userId: shopMembers.userId,
          name: user.name,
          email: user.email,
          role: shopMembers.role,
          canBill: shopMembers.canBill,
          canInventory: shopMembers.canInventory,
          status: shopMembers.status,
          createdAt: shopMembers.createdAt,
        })
        .from(shopMembers)
        .innerJoin(user, eq(user.id, shopMembers.userId))
        .where(and(eq(shopMembers.shopId, access.shopId), eq(shopMembers.status, 'active')))
        .orderBy(asc(shopMembers.createdAt)),
      db
        .select({
          id: shopInvites.id,
          code: shopInvites.code,
          canBill: shopInvites.canBill,
          canInventory: shopInvites.canInventory,
          expiresAt: shopInvites.expiresAt,
          createdAt: shopInvites.createdAt,
        })
        .from(shopInvites)
        .where(
          and(
            eq(shopInvites.shopId, access.shopId),
            isNull(shopInvites.usedAt),
            isNull(shopInvites.revokedAt),
            gt(shopInvites.expiresAt, now),
          ),
        )
        .orderBy(desc(shopInvites.createdAt)),
    ]);

    return Response.json(
      {
        members: memberRows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        })),
        invites: inviteRows.map((row) => ({
          ...row,
          expiresAt: row.expiresAt.toISOString(),
          createdAt: row.createdAt.toISOString(),
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return serverError(error);
  }
}
