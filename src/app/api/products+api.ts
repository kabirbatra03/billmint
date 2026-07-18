// /api/products — list + create for the signed-in vendor. Each product carries
// its per-size×colour variants; products.qty is the maintained total.
import type { InStatement } from '@libsql/client';
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { embedText, embedImage, productEmbeddingText, toVec32Arg, hasVoyageKey } from '@/lib/embeddings';
import type { DraftVariant, NewProduct, Product, ProductOption, ProductVariant } from '@/types/db';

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

const parseJson = <T,>(s: unknown, fallback: T): T => {
  if (typeof s !== 'string' || s === '') return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

export function mapVariant(r: Record<string, unknown>): ProductVariant {
  return {
    id: r.id as string,
    product_id: r.product_id as string,
    attributes: parseJson<Record<string, string>>(r.attributes, {}),
    label: (r.label as string) ?? null,
    qty: Number(r.qty ?? 0),
    sell_paise: r.sell_paise == null ? null : Number(r.sell_paise),
    cost_paise: r.cost_paise == null ? null : Number(r.cost_paise),
    size: (r.size as string) ?? null,
    color: (r.color as string) ?? null,
  };
}

export function mapProduct(r: Record<string, unknown>, variants: ProductVariant[] = []): Product {
  return {
    id: r.id as string,
    user_id: r.user_id as string,
    name: r.name as string,
    code: (r.code as string) ?? null,
    category: (r.category as string) ?? null,
    options: parseJson<ProductOption[]>(r.options, []),
    qty: Number(r.qty ?? 0),
    unit: (r.unit as string) ?? 'pcs',
    cost_paise: Number(r.cost_paise ?? 0),
    sell_paise: Number(r.sell_paise ?? 0),
    low_stock_threshold: Number(r.low_stock_threshold ?? 5),
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
    variants,
    image_uri: (r.image_uri as string) ?? null,
    sizes: parseJson<string[]>(r.sizes, []),
    colors: parseJson<string[]>(r.colors, []),
  };
}

/** A draft variant normalized for persistence: the server accepts either the new
 *  `attributes` shape or legacy `size`/`color`, and writes BOTH the new columns
 *  (attributes/label/sell/cost) and the legacy mirror (size/color) during the
 *  migration so old consumers keep working. `label` is derived when absent. */
type NormalizedVariant = {
  attributes: Record<string, string>;
  label: string | null;
  size: string | null;
  color: string | null;
  qty: number;
  sell_paise: number | null;
  cost_paise: number | null;
};
export function normalizeDraftVariant(v: DraftVariant): NormalizedVariant {
  let attributes = v.attributes;
  if (!attributes) {
    attributes = {};
    if (v.size != null && v.size !== '') attributes.Size = v.size;
    if (v.color != null && v.color !== '') attributes.Color = v.color;
  }
  const label = v.label ?? (Object.values(attributes).join(' · ') || null);
  return {
    attributes,
    label,
    size: v.size ?? attributes.Size ?? null,
    color: v.color ?? attributes.Color ?? null,
    qty: v.qty ?? 0,
    sell_paise: v.sell_paise ?? null,
    cost_paise: v.cost_paise ?? null,
  };
}

/** Derive the product `options` from an explicit list or, for legacy clients that
 *  only send sizes/colors, from those. Returns [] for a simple product. */
export function resolveOptions(
  options: ProductOption[] | undefined,
  sizes: string[] | undefined,
  colors: string[] | undefined,
): ProductOption[] {
  if (options && options.length > 0) return options.filter((o) => o.values.length > 0);
  const out: ProductOption[] = [];
  if (sizes && sizes.length > 0) out.push({ name: 'Size', values: sizes });
  if (colors && colors.length > 0) out.push({ name: 'Color', values: colors });
  return out;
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

    const options = resolveOptions(input.options, input.sizes, input.colors);

    // Simple products (no options) still get a single default variant row.
    const drafts =
      input.variants && input.variants.length > 0
        ? input.variants
        : [{ attributes: {}, qty: input.qty ?? 0 }];
    const variants = drafts.map(normalizeDraftVariant);
    const total = variants.reduce((s, v) => s + (v.qty || 0), 0);

    const stmts: InStatement[] = [
      {
        sql: `insert into products
          (id, user_id, name, code, category, options, sizes, colors, qty, unit, cost_paise, sell_paise, low_stock_threshold, created_at, updated_at)
          values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        args: [
          id,
          userId,
          input.name,
          input.code ?? null,
          input.category ?? null,
          JSON.stringify(options),
          // Legacy mirror kept during migration (derived from options).
          JSON.stringify(options.find((o) => o.name === 'Size')?.values ?? input.sizes ?? []),
          JSON.stringify(options.find((o) => o.name === 'Color')?.values ?? input.colors ?? []),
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
        sql: 'insert into product_variants (id, product_id, attributes, label, sell_paise, cost_paise, size, color, qty, created_at, updated_at) values (?,?,?,?,?,?,?,?,?,?,?)',
        args: [crypto.randomUUID(), id, JSON.stringify(v.attributes), v.label, v.sell_paise, v.cost_paise, v.size, v.color, v.qty, now, now],
      })),
    ];
    await db.batch(stmts, 'write');

    await updateProductEmbedding(
      id,
      userId,
      {
        name: input.name,
        category: input.category ?? null,
        sizes: options.find((o) => o.name === 'Size')?.values ?? input.sizes ?? [],
        colors: options.find((o) => o.name === 'Color')?.values ?? input.colors ?? [],
      },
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
