import { db } from '@/db/client';
import { products, productVariants } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { nanoid } from '@/lib/nanoid';

export async function GET() {
  try {
    const rows = await db.query.products.findMany({
      with: { variants: true },
    });
    return Response.json({ products: rows });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, sku, category, costPrice, sellingPrice, stockQty, sizes, imageEmoji, metadata } =
      body;

    const productId = nanoid();
    await db.insert(products).values({
      id: productId,
      name,
      sku,
      description: category,
      metadata: metadata ?? {},
    });

    if (sizes && sizes.length > 0) {
      const variants = sizes.map((size: string, index: number) => ({
        id: nanoid(),
        productId,
        name: size,
        sku: `${sku}-${size}`,
        price: sellingPrice ?? 0,
        cost: costPrice ?? 0,
        metadata: { size, stockQty: Math.floor((stockQty ?? 0) / sizes.length) },
      }));
      await db.insert(productVariants).values(variants);
    }

    return Response.json({ id: productId }, { status: 201 });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
