import { db } from '@/db/client';
import { shopTaxProfiles } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { gstinStateCode } from '@/lib/gst';
import { requireUser } from '@/lib/session-server';
import { eq } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const profile = await db.select({ gstin: shopTaxProfiles.gstin, stateCode: shopTaxProfiles.stateCode })
      .from(shopTaxProfiles).where(eq(shopTaxProfiles.ownerId, user.id)).get();
    return Response.json({ profile: profile ?? null });
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const { gstin: input } = await readBody(request);
    if (typeof input !== 'string') return apiError('Enter a GSTIN or leave it blank to remove it.');

    const gstin = input.trim().toUpperCase();
    if (!gstin) {
      await db.delete(shopTaxProfiles).where(eq(shopTaxProfiles.ownerId, user.id)).run();
      return Response.json({ profile: null });
    }

    const stateCode = gstinStateCode(gstin);
    if (!stateCode) return apiError('Enter a valid 15-character GSTIN with a recognised state code.');

    const profile = { gstin, stateCode };
    await db.insert(shopTaxProfiles).values({ ownerId: user.id, ...profile })
      .onConflictDoUpdate({ target: shopTaxProfiles.ownerId, set: profile }).run();
    return Response.json({ profile });
  } catch (error) {
    return serverError(error);
  }
}
