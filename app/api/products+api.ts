import { db } from '@/db/client';
import { insertRows, retryOnConflict, runBatch } from '@/db/database';
import { productPhotos, products, productVariants } from '@/db/schema';
import { apiError, isNonNegativeNumber, isRecord, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { isProductPhoto } from '@/lib/product-vision';
import { requireShopAccess } from '@/lib/session-server';
import { redactProductCosts } from '@/lib/shop-access';
import { and, eq } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing_or_inventory');
    if (access instanceof Response) return access;

    const rows = await db.query.products.findMany({
      where: eq(products.ownerId, access.shopId),
      with: { variants: true },
    });
    return Response.json({
      products: rows.map((row) => redactProductCosts(row, access.permissions)),
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'inventory');
    if (access instanceof Response) return access;

    const {
      name, sku, category, costPrice = 0, sellingPrice = 0, variants, imageEmoji, metadata, photo,
    } = await readBody(request);

    if (typeof name !== 'string' || !name.trim() || typeof sku !== 'string' || !sku.trim()) {
      return apiError('Product name and SKU are required.');
    }
    if (!isNonNegativeNumber(costPrice) || !isNonNegativeNumber(sellingPrice)) {
      return apiError('Enter valid prices.');
    }
    if (!Array.isArray(variants) || !variants.length) {
      return apiError('Enter at least one variant.');
    }
    if (photo !== undefined && !isProductPhoto(photo)) {
      return apiError('Retake the product photo and try again.');
    }

    const cleanSku = sku.trim();
    const quantities = new Map<string, number>();
    for (const variant of variants) {
      if (!isRecord(variant) || typeof variant.name !== 'string' || !variant.name.trim() ||
        !isNonNegativeNumber(variant.stockQty) || !Number.isSafeInteger(variant.stockQty)) {
        return apiError('Enter valid variants and whole-number stock quantities.');
      }
      const size = variant.name.trim();
      if (quantities.has(size)) return apiError('Variant names must be unique.');
      quantities.set(size, variant.stockQty);
    }

    const productId = nanoid();
    return retryOnConflict(async () => {
      const existing = await db.query.products.findFirst({
        where: and(eq(products.ownerId, access.shopId), eq(products.sku, cleanSku)),
      });
      if (existing) return apiError('SKU already exists.', 409);

      await runBatch(db, [
        db.insert(products).values({
          id: productId,
          ownerId: access.shopId,
          name: name.trim(),
          sku: cleanSku,
          description: typeof category === 'string' ? category : null,
          metadata: {
            ...(isRecord(metadata) ? metadata : {}),
            ...(typeof imageEmoji === 'string' ? { imageEmoji } : {}),
            ...(typeof category === 'string' ? { category } : {}),
          },
        }),
        ...insertRows(db, productVariants, [...quantities].map(([size, stockQty]) => ({
          id: nanoid(),
          productId,
          name: size,
          sku: `${cleanSku}-${size}`,
          price: sellingPrice,
          cost: costPrice,
          metadata: {
            size,
            stockQty,
          },
        }))),
        ...(photo ? [db.insert(productPhotos).values({
          productId, jpeg: photo.jpeg, fingerprint: photo.fingerprint,
        })] : []),
      ]);
      return Response.json({ id: productId }, { status: 201 });
    });
  } catch (error) {
    return serverError(error);
  }
}
