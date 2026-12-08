import { and, eq } from 'drizzle-orm';
import { db } from '@/db/client';
import { productPhotos, products } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { isProductPhoto } from '@/lib/product-vision';
import { requireUser } from '@/lib/session-server';

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const row = db.select({ jpeg: productPhotos.jpeg }).from(products)
      .leftJoin(productPhotos, eq(products.id, productPhotos.productId))
      .where(and(eq(products.id, id), eq(products.ownerId, user.id))).get();
    if (!row) return apiError('Product not found.', 404);
    return Response.json(row, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    return serverError(error);
  }
}

export async function PUT(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const { photo } = await readBody(request);
    if (!isProductPhoto(photo)) return apiError('Retake the product photo and try again.');

    return db.transaction((tx) => {
      const product = tx.select({ id: products.id }).from(products)
        .where(and(eq(products.id, id), eq(products.ownerId, user.id))).get();
      if (!product) return apiError('Product not found.', 404);

      const { jpeg, fingerprint } = photo;
      tx.insert(productPhotos).values({ productId: product.id, jpeg, fingerprint })
        .onConflictDoUpdate({ target: productPhotos.productId, set: { jpeg, fingerprint } }).run();
      return Response.json({ id: product.id });
    }, { behavior: 'immediate' });
  } catch (error) {
    return serverError(error);
  }
}
