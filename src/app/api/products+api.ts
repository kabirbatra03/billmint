// /api/products — list + create for the signed-in vendor.
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import type { NewProduct, Product } from '@/types/db';

export function mapProduct(r: Record<string, unknown>): Product {
  return {
    id: r.id as string,
    user_id: r.user_id as string,
    name: r.name as string,
    code: (r.code as string) ?? null,
    category: (r.category as string) ?? null,
    sizes: r.sizes ? (JSON.parse(r.sizes as string) as string[]) : [],
    qty: Number(r.qty ?? 0),
    unit: (r.unit as string) ?? 'pcs',
    cost_paise: Number(r.cost_paise ?? 0),
    sell_paise: Number(r.sell_paise ?? 0),
    low_stock_threshold: Number(r.low_stock_threshold ?? 5),
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export async function GET(request: Request) {
  return withUser(request, async (userId) => {
    const res = await db.execute({
      sql: 'select * from products where user_id = ? order by created_at desc',
      args: [userId],
    });
    return Response.json(res.rows.map((r) => mapProduct(r as Record<string, unknown>)));
  });
}

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const input = (await request.json()) as NewProduct;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute({
      sql: `insert into products
        (id, user_id, name, code, category, sizes, qty, unit, cost_paise, sell_paise, low_stock_threshold, created_at, updated_at)
        values (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      args: [
        id,
        userId,
        input.name,
        input.code ?? null,
        input.category ?? null,
        JSON.stringify(input.sizes ?? []),
        input.qty ?? 0,
        input.unit ?? 'pcs',
        input.cost_paise ?? 0,
        input.sell_paise ?? 0,
        input.low_stock_threshold ?? 5,
        now,
        now,
      ],
    });
    const res = await db.execute({ sql: 'select * from products where id = ?', args: [id] });
    return Response.json(mapProduct(res.rows[0] as Record<string, unknown>), { status: 201 });
  });
}
