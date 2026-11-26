import { db } from '@/db/client';
import { products, productVariants } from '@/db/schema';
import { apiError, isNonNegativeNumber, isRecord, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { requireUser } from '@/lib/session-server';
import { and, eq } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const rows = await db.query.products.findMany({
      where: eq(products.ownerId, user.id),
      with: { variants: true },
    });
    return Response.json({ products: rows });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const {
      name, sku, category, costPrice = 0, sellingPrice = 0, stockQty = 0,
      sizes = [], imageEmoji, metadata,
    } = await readBody(request);

    if (typeof name !== 'string' || !name.trim() || typeof sku !== 'string' || !sku.trim()) {
      return apiError('Product name and SKU are required.');
    }
    if (!isNonNegativeNumber(costPrice) || !isNonNegativeNumber(sellingPrice) ||
      !isNonNegativeNumber(stockQty) || !Number.isSafeInteger(stockQty)) {
      return apiError('Enter valid prices and a whole-number stock quantity.');
    }
    if (!Array.isArray(sizes) || sizes.some((size) => typeof size !== 'string' || !size.trim())) {
      return apiError('Enter valid sizes.');
    }

    const cleanSku = sku.trim();
    const variantNames = [...new Set(sizes.map((size: string) => size.trim()))];
    if (!variantNames.length) variantNames.push('Default');

    const productId = nanoid();
    const created = db.transaction((tx) => {
      const existing = tx.query.products.findFirst({
        where: and(eq(products.ownerId, user.id), eq(products.sku, cleanSku)),
      }).sync();
      if (existing) return false;

      tx.insert(products).values({
        id: productId,
        ownerId: user.id,
        name: name.trim(),
        sku: cleanSku,
        description: typeof category === 'string' ? category : null,
        metadata: {
          ...(isRecord(metadata) ? metadata : {}),
          ...(typeof imageEmoji === 'string' ? { imageEmoji } : {}),
          ...(typeof category === 'string' ? { category } : {}),
        },
      }).run();
      tx.insert(productVariants).values(variantNames.map((size, index) => ({
        id: nanoid(),
        productId,
        name: size,
        sku: `${cleanSku}-${size}`,
        price: sellingPrice,
        cost: costPrice,
        metadata: {
          size,
          stockQty: Math.floor(stockQty / variantNames.length) +
            (index < stockQty % variantNames.length ? 1 : 0),
        },
      }))).run();
      return true;
    }, { behavior: 'immediate' });

    if (!created) return apiError('SKU already exists.', 409);
    return Response.json({ id: productId }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
