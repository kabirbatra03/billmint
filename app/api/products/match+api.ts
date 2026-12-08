import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import { productPhotos, products } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { isFingerprint, rankPhotoMatches } from '@/lib/product-vision';
import { requireUser } from '@/lib/session-server';

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const { fingerprint } = await readBody(request);
    if (!isFingerprint(fingerprint)) return apiError('Retake the product photo and try again.');

    const matches = db.transaction((tx) => {
      const candidates = tx.select({
        id: products.id, name: products.name, sku: products.sku, fingerprint: productPhotos.fingerprint,
      }).from(products).innerJoin(productPhotos, eq(productPhotos.productId, products.id))
        .where(eq(products.ownerId, user.id)).all();
      const ranked = rankPhotoMatches(fingerprint, candidates);
      if (!ranked.length) return [];

      const photos = tx.select({ id: productPhotos.productId, jpeg: productPhotos.jpeg })
        .from(productPhotos).where(inArray(productPhotos.productId, ranked.map(({ id }) => id))).all();
      const images = new Map(photos.map(({ id, jpeg }) => [id, jpeg]));
      return ranked.flatMap(({ id, name, sku }) => {
        const jpeg = images.get(id);
        return jpeg ? [{ id, name, sku, jpeg }] : [];
      });
    });
    return Response.json({ matches });
  } catch (error) {
    return serverError(error);
  }
}
