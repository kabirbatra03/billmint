import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { shops } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { getShopContextForUser, requireShopAccess, requireUser } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const shop = await getShopContextForUser(user);
    return Response.json({ shop }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const { name } = await readBody(request);
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
      return apiError('Enter a shop name between 1 and 80 characters.');
    }

    const cleanName = name.trim();
    await db
      .update(shops)
      .set({ name: cleanName, updatedAt: new Date() })
      .where(eq(shops.id, access.shopId))
      .run();

    const shop = await getShopContextForUser(access.user);
    return Response.json({ shop }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
