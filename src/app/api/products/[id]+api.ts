// /api/products/:id — update + delete (scoped to the owning vendor).
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { mapProduct } from '../products+api';
import type { Product } from '@/types/db';

// Only these columns may be patched from the client.
const PATCHABLE: (keyof Product)[] = [
  'name', 'code', 'category', 'sizes', 'qty', 'unit',
  'cost_paise', 'sell_paise', 'low_stock_threshold',
];

export async function PATCH(request: Request, { id }: { id: string }) {
  return withUser(request, async (userId) => {
    const patch = (await request.json()) as Partial<Product>;
    const sets: string[] = [];
    const args: unknown[] = [];
    for (const key of PATCHABLE) {
      if (key in patch) {
        sets.push(`${key} = ?`);
        args.push(key === 'sizes' ? JSON.stringify(patch.sizes ?? []) : patch[key]);
      }
    }
    if (sets.length === 0) {
      return Response.json({ error: 'No updatable fields' }, { status: 400 });
    }
    sets.push('updated_at = ?');
    args.push(new Date().toISOString());
    args.push(id, userId);
    await db.execute({
      sql: `update products set ${sets.join(', ')} where id = ? and user_id = ?`,
      args: args as (string | number | null)[],
    });
    const res = await db.execute({
      sql: 'select * from products where id = ? and user_id = ?',
      args: [id, userId],
    });
    if (res.rows.length === 0) return Response.json({ error: 'Not found' }, { status: 404 });
    return Response.json(mapProduct(res.rows[0] as Record<string, unknown>));
  });
}

export async function DELETE(request: Request, { id }: { id: string }) {
  return withUser(request, async (userId) => {
    await db.execute({
      sql: 'delete from products where id = ? and user_id = ?',
      args: [id, userId],
    });
    return new Response(null, { status: 204 });
  });
}
