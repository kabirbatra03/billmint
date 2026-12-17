import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { shopPaymentProfiles } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';
import { isUpiId } from '@/lib/upi';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const profile = await db.select({ upiId: shopPaymentProfiles.upiId })
      .from(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, access.shopId)).get();
    return Response.json({ upiId: profile?.upiId ?? null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const { upiId: input } = await readBody(request);
    if (typeof input !== 'string') return apiError('Enter a UPI ID or leave it blank to remove it.');
    const upiId = input.trim();
    if (!upiId) {
      await db.delete(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, access.shopId)).run();
      return Response.json({ upiId: null });
    }
    if (!isUpiId(upiId)) return apiError('Enter a valid UPI ID, like name@bank.');

    await db.insert(shopPaymentProfiles).values({ ownerId: access.shopId, upiId })
      .onConflictDoUpdate({ target: shopPaymentProfiles.ownerId, set: { upiId } }).run();
    return Response.json({ upiId });
  } catch (error) {
    return serverError(error);
  }
}
