import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import { productPhotos, products } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { isFingerprint, rankPhotoMatches } from '@/lib/product-vision';
import { requireShopAccess } from '@/lib/session-server';

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing_or_inventory');
    if (access instanceof Response) return access;

    const { fingerprint } = await readBody(request);
    if (!isFingerprint(fingerprint)) return apiError('Retake the product photo and try again.');

    const candidates = await db.select({
      id: products.id, name: products.name, sku: products.sku, fingerprint: productPhotos.fingerprint,
    }).from(products).innerJoin(productPhotos, eq(productPhotos.productId, products.id))
      .where(eq(products.ownerId, access.shopId)).all();
    const ranked = rankPhotoMatches(fingerprint, candidates);
    const photos = ranked.length ? await db.select({ id: productPhotos.productId, jpeg: productPhotos.jpeg })
      .from(productPhotos).where(inArray(productPhotos.productId, ranked.map(({ id }) => id))).all() : [];
    const images = new Map(photos.map(({ id, jpeg }) => [id, jpeg]));
    const matches = ranked.flatMap(({ id, name, sku }) => {
      const jpeg = images.get(id);
      return jpeg ? [{ id, name, sku, jpeg }] : [];
    });
    return Response.json({ matches });
  } catch (error) {
    return serverError(error);
  }
}
