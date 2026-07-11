// /api/customers — list + create for the signed-in vendor.
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import type { Customer, NewCustomer } from '@/types/db';

function mapCustomer(r: Record<string, unknown>): Customer {
  return {
    id: r.id as string,
    user_id: r.user_id as string,
    name: r.name as string,
    phone: (r.phone as string) ?? null,
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

export async function GET(request: Request) {
  return withUser(request, async (userId) => {
    const res = await db.execute({
      sql: 'select * from customers where user_id = ? order by name collate nocase asc',
      args: [userId],
    });
    return Response.json(res.rows.map((r) => mapCustomer(r as Record<string, unknown>)));
  });
}

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const input = (await request.json()) as NewCustomer;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await db.execute({
      sql: 'insert into customers (id, user_id, name, phone, created_at, updated_at) values (?,?,?,?,?,?)',
      args: [id, userId, input.name, input.phone ?? null, now, now],
    });
    const res = await db.execute({ sql: 'select * from customers where id = ?', args: [id] });
    return Response.json(mapCustomer(res.rows[0] as Record<string, unknown>), { status: 201 });
  });
}
