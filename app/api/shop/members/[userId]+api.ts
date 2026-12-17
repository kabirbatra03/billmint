import { and, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { shopMembers, user } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';

export async function PATCH(request: Request, { userId }: { userId: string }) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    if (userId === access.user.id) {
      return apiError('You cannot change the shop owner\'s permissions.');
    }

    const body = await readBody(request);
    if (typeof body.canBill !== 'boolean' || typeof body.canInventory !== 'boolean') {
      return apiError('Specify both billing and inventory permissions.');
    }
    if (!body.canBill && !body.canInventory) {
      return apiError('Select at least one permission or remove the staff member.');
    }

    const existing = await db
      .select({ member: shopMembers, name: user.name, email: user.email })
      .from(shopMembers)
      .innerJoin(user, eq(user.id, shopMembers.userId))
      .where(
        and(
          eq(shopMembers.shopId, access.shopId),
          eq(shopMembers.userId, userId),
          eq(shopMembers.status, 'active'),
        ),
      )
      .get();

    if (!existing) return apiError('Staff member not found.', 404);
    if (existing.member.role === 'owner') {
      return apiError('You cannot change the shop owner\'s permissions.');
    }

    const now = new Date();
    await db
      .update(shopMembers)
      .set({
        canBill: body.canBill,
        canInventory: body.canInventory,
        updatedAt: now,
      })
      .where(and(eq(shopMembers.id, existing.member.id), eq(shopMembers.shopId, access.shopId)))
      .run();

    return Response.json(
      {
        member: {
          userId: existing.member.userId,
          name: existing.name,
          email: existing.email,
          role: existing.member.role,
          canBill: body.canBill,
          canInventory: body.canInventory,
          status: 'active',
          createdAt: existing.member.createdAt.toISOString(),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(request: Request, { userId }: { userId: string }) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    if (userId === access.user.id) {
      return apiError('You cannot remove the shop owner.');
    }

    const existing = await db
      .select()
      .from(shopMembers)
      .where(
        and(
          eq(shopMembers.shopId, access.shopId),
          eq(shopMembers.userId, userId),
          eq(shopMembers.status, 'active'),
        ),
      )
      .get();

    if (!existing) return apiError('Staff member not found.', 404);
    if (existing.role === 'owner') {
      return apiError('You cannot remove the shop owner.');
    }

    await db
      .update(shopMembers)
      .set({
        status: 'revoked',
        canBill: false,
        canInventory: false,
        updatedAt: new Date(),
      })
      .where(and(eq(shopMembers.id, existing.id), eq(shopMembers.shopId, access.shopId)))
      .run();

    return Response.json({ removed: true, userId }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
