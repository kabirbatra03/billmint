// /api/products — list + create for the signed-in vendor. Each product carries
// its per-size×colour variants; products.qty is the maintained total.
import type { InStatement } from '@libsql/client';
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { embedText, embedImage, productEmbeddingText, toVec32Arg, hasVoyageKey } from '@/lib/embeddings';
import type { NewProduct, Product, ProductVariant } from '@/types/db';

/** Compute + store a product's scan embedding. When a photo is given, embed the
 *  photo (photo↔photo matching) and store it as image_uri; otherwise fall back
 *  to embedding the product's text. Never throws — a Voyage outage or missing
 *  key must not block saving the product (it just isn't scannable yet). */
export async function updateProductEmbedding(
  id: string,
  userId: string,
  p: { name: string; category?: string | null; sizes?: string[]; colors?: string[] },
  image?: string,
): Promise<void> {
  if (!hasVoyageKey()) return;
  try {
    if (image) {
      const vec = await embedImage(image, 'image/jpeg', 'document');
      await db.execute({
        sql: 'update products set embedding = vector32(?), image_uri = ? where id = ? and user_id = ?',
        args: [toVec32Arg(vec), `data:image/jpeg;base64,${image}`, id, userId],
      });
    } else {
      const vec = await embedText(productEmbeddingText(p));
      await db.execute({
        sql: 'update products set embedding = vector32(?) where id = ? and user_id = ?',
        args: [toVec32Arg(vec), id, userId],
      });
    }
  } catch (err) {
    console.error('[api] product embedding failed', (err as Error)?.message);
  }
}

export function mapVariant(r: Record<string, unknown>): ProductVariant {
  return {
    id: r.id as string,
    product_id: r.product_id as string,
    size: (r.size as string) ?? null,
    color: (r.color as string) ?? null,
    qty: Number(r.qty ?? 0),
  };
}

export function mapProduct(r: Record<string, unknown>, variants: ProductVariant[] = []): Product {
  return {
    id: r.id as string,
    user_id: r.user_id as string,
    name: r.name as string,
    code: (r.code as string) ?? null,
    category: (r.category as string) ?? null,
    sizes: r.sizes ? (JSON.parse(r.sizes as string) as string[]) : [],
    colors: r.colors ? (JSON.parse(r.colors as string) as string[]) : [],
    qty: Number(r.qty ?? 0),
    unit: (r.unit as string) ?? 'pcs',
    cost_paise: Number(r.cost_paise ?? 0),
    sell_paise: Number(r.sell_paise ?? 0),
    low_stock_threshold: Number(r.low_stock_threshold ?? 5),
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    variants,
    image_uri: (r.image_uri as string) ?? null,
  };
}

/** Group a flat variant-row list by product_id. */
export function groupVariants(rows: Record<string, unknown>[]): Map<string, ProductVariant[]> {
  const byProduct = new Map<string, ProductVariant[]>();
  for (const row of rows) {
    const v = mapVariant(row);
    const list = byProduct.get(v.product_id) ?? [];
    list.push(v);
    byProduct.set(v.product_id, list);
  }
  return byProduct;
}

export async function GET(request: Request) {
  return withUser(request, async (userId) => {
    const [prods, vars] = await Promise.all([
      db.execute({
        sql: 'select * from products where user_id = ? order by created_at desc',
        args: [userId],
      }),
      db.execute({
        sql: 'select v.* from product_variants v join products p on p.id = v.product_id where p.user_id = ?',
        args: [userId],
      }),
    ]);
    const byProduct = groupVariants(vars.rows as unknown as Record<string, unknown>[]);
    return Response.json(
      prods.rows.map((r) =>
        mapProduct(r as Record<string, unknown>, byProduct.get(r.id as string) ?? []),
      ),
    );
  });
}

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const input = (await request.json()) as NewProduct;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    // Simple products (no sizes/colours) still get a single default variant row.
    const variants =
      input.variants && input.variants.length > 0
        ? input.variants
        : [{ size: null, color: null, qty: input.qty ?? 0 }];
    const total = variants.reduce((s, v) => s + (v.qty || 0), 0);

    const stmts: InStatement[] = [
      {
        sql: `insert into products
          (id, user_id, name, code, category, sizes, colors, qty, unit, cost_paise, sell_paise, low_stock_threshold, created_at, updated_at)
          values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        args: [
          id,
          userId,
          input.name,
          input.code ?? null,
          input.category ?? null,
          JSON.stringify(input.sizes ?? []),
          JSON.stringify(input.colors ?? []),
          total,
          input.unit ?? 'pcs',
          input.cost_paise ?? 0,
          input.sell_paise ?? 0,
          input.low_stock_threshold ?? 5,
          now,
          now,
        ],
      },
      ...variants.map((v) => ({
        sql: 'insert into product_variants (id, product_id, size, color, qty, created_at, updated_at) values (?,?,?,?,?,?,?)',
        args: [crypto.randomUUID(), id, v.size ?? null, v.color ?? null, v.qty ?? 0, now, now],
      })),
    ];
    await db.batch(stmts, 'write');

    await updateProductEmbedding(
      id,
      userId,
      { name: input.name, category: input.category ?? null, sizes: input.sizes ?? [], colors: input.colors ?? [] },
      input.image,
    );

    const [prod, vars] = await Promise.all([
      db.execute({ sql: 'select * from products where id = ?', args: [id] }),
      db.execute({ sql: 'select * from product_variants where product_id = ?', args: [id] }),
    ]);
    return Response.json(
      mapProduct(
        prod.rows[0] as Record<string, unknown>,
        (vars.rows as unknown as Record<string, unknown>[]).map(mapVariant),
      ),
      { status: 201 },
    );
  });
}
