import { eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { shopPaymentProfiles } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { requireUser } from '@/lib/session-server';
import { isUpiId } from '@/lib/upi';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const profile = await db.select({ upiId: shopPaymentProfiles.upiId })
      .from(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, user.id)).get();
    return Response.json({ upiId: profile?.upiId ?? null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const { upiId: input } = await readBody(request);
    if (typeof input !== 'string') return apiError('Enter a UPI ID or leave it blank to remove it.');
    const upiId = input.trim();
    if (!upiId) {
      await db.delete(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, user.id)).run();
      return Response.json({ upiId: null });
    }
    if (!isUpiId(upiId)) return apiError('Enter a valid UPI ID, like name@bank.');

    await db.insert(shopPaymentProfiles).values({ ownerId: user.id, upiId })
      .onConflictDoUpdate({ target: shopPaymentProfiles.ownerId, set: { upiId } }).run();
    return Response.json({ upiId });
  } catch (error) {
    return serverError(error);
  }
}
