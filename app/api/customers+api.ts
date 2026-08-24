import { db } from '@/db/client';
import { customers } from '@/db/schema';
import { like, or } from 'drizzle-orm';
import { nanoid } from '@/lib/nanoid';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');

    let rows;
    if (q) {
      rows = await db.query.customers.findMany({
        where: or(like(customers.name, `%${q}%`), like(customers.phone, `%${q}%`)),
      });
    } else {
      rows = await db.query.customers.findMany();
    }

    return Response.json({ customers: rows });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { ownerId, name, phone, email, address } = body;

    const id = nanoid();
    await db.insert(customers).values({
      id,
      ownerId: ownerId ?? 'unknown',
      name,
      phone,
      email,
      address: address ?? {},
    });

    return Response.json({ id }, { status: 201 });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
