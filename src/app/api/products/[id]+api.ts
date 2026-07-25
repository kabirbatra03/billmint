// /api/products/:id — update + delete (scoped to the owning vendor).
import type { InStatement } from '@libsql/client';
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { mapProduct, mapVariant, normalizeDraftVariant, updateProductEmbedding } from '../products+api';
import type { DraftVariant, Product } from '@/types/db';

// Only these columns may be patched from the client. `options`/`sizes`/`colors`
// are JSON-encoded; `qty` is derived from variants when a variant set is sent.
const PATCHABLE: (keyof Product)[] = [
  'name', 'code', 'category', 'options', 'sizes', 'colors', 'qty', 'unit',
  'cost_paise', 'sell_paise', 'low_stock_threshold', 'gst_rate',
];
const JSON_COLS = new Set<keyof Product>(['options', 'sizes', 'colors']);

export async function PATCH(request: Request, { id }: { id: string }) {
  return withUser(request, async (userId) => {
    const patch = (await request.json()) as Partial<Product> & { variants?: DraftVariant[]; image?: string };
    const now = new Date().toISOString();
    const replaceVariants = Array.isArray(patch.variants);

    const sets: string[] = [];
    const args: (string | number | null)[] = [];
    for (const key of PATCHABLE) {
      if (key in patch) {
        sets.push(`${key} = ?`);
        args.push(JSON_COLS.has(key) ? JSON.stringify((patch as Record<string, unknown>)[key] ?? []) : (patch[key] as string | number | null));
      }
    }
    // When variants are replaced, qty is the derived total (overrides any qty in the patch).
    if (replaceVariants) {
      const total = patch.variants!.reduce((s, v) => s + (v.qty || 0), 0);
      const i = sets.findIndex((s) => s.startsWith('qty '));
      if (i >= 0) args[i] = total;
      else { sets.push('qty = ?'); args.push(total); }
    }
    if (sets.length === 0 && !replaceVariants) {
      return Response.json({ error: 'No updatable fields' }, { status: 400 });
    }
    sets.push('updated_at = ?');
    args.push(now, id, userId);

    const stmts: InStatement[] = [
      { sql: `update products set ${sets.join(', ')} where id = ? and user_id = ?`, args },
    ];
    if (replaceVariants) {
      stmts.push({ sql: 'delete from product_variants where product_id = ?', args: [id] });
      for (const draft of patch.variants!) {
        const v = normalizeDraftVariant(draft);
        stmts.push({
          sql: 'insert into product_variants (id, product_id, attributes, label, sell_paise, cost_paise, size, color, qty, created_at, updated_at) values (?,?,?,?,?,?,?,?,?,?,?)',
          args: [crypto.randomUUID(), id, JSON.stringify(v.attributes), v.label, v.sell_paise, v.cost_paise, v.size, v.color, v.qty, now, now],
        });
      }
    }
    await db.batch(stmts, 'write');

    const [prod, vars] = await Promise.all([
      db.execute({ sql: 'select * from products where id = ? and user_id = ?', args: [id, userId] }),
      db.execute({ sql: 'select * from product_variants where product_id = ?', args: [id] }),
    ]);
    if (prod.rows.length === 0) return Response.json({ error: 'Not found' }, { status: 404 });
    const product = mapProduct(
      prod.rows[0] as Record<string, unknown>,
      (vars.rows as unknown as Record<string, unknown>[]).map(mapVariant),
    );

    // A new photo re-embeds photo↔photo; otherwise re-embed the text only when a
    // text field changed AND the product has no photo (a photo takes precedence).
    if (patch.image) {
      await updateProductEmbedding(id, userId, product, patch.image);
    } else if (!product.image_uri && ['name', 'category', 'options', 'sizes', 'colors'].some((k) => k in patch)) {
      await updateProductEmbedding(id, userId, product);
    }

    return Response.json(product);
  });
}

export async function DELETE(request: Request, { id }: { id: string }) {
  return withUser(request, async (userId) => {
    // product_variants cascade via FK; invoice_items keep their variant_id snapshot.
    await db.execute({
      sql: 'delete from products where id = ? and user_id = ?',
      args: [id, userId],
    });
    return new Response(null, { status: 204 });
  });
}
