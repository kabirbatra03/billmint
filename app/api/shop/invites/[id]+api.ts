import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { shopInvites } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';

export async function DELETE(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const existing = await db
      .select({ id: shopInvites.id })
      .from(shopInvites)
      .where(
        and(
          eq(shopInvites.id, id),
          eq(shopInvites.shopId, access.shopId),
          isNull(shopInvites.usedAt),
          isNull(shopInvites.revokedAt),
        ),
      )
      .get();

    if (!existing) return apiError('Join code not found.', 404);

    await db
      .update(shopInvites)
      .set({ revokedAt: new Date() })
      .where(and(eq(shopInvites.id, existing.id), eq(shopInvites.shopId, access.shopId)))
      .run();

    return Response.json({ revoked: true, id: existing.id }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
