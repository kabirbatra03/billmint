import { db } from '@/db/client';
import { customers } from '@/db/schema';
import { apiError, isRecord, readBody, serverError } from '@/lib/api-server';
import { nanoid } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';
import { and, eq, like, or } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const q = new URL(request.url).searchParams.get('q');
    const rows = await db.query.customers.findMany({
      where: and(
        eq(customers.ownerId, access.shopId),
        q ? or(like(customers.name, `%${q}%`), like(customers.phone, `%${q}%`)) : undefined,
      ),
    });
    return Response.json({ customers: rows });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const { name, phone, email, address } = await readBody(request);
    if (typeof name !== 'string' || !name.trim()) return apiError('Customer name is required.');

    const id = nanoid();
    await db.insert(customers).values({
      id,
      ownerId: access.shopId,
      name: name.trim(),
      phone: typeof phone === 'string' ? phone : null,
      email: typeof email === 'string' ? email : null,
      address: isRecord(address)
        ? Object.fromEntries(Object.entries(address).filter((entry): entry is [string, string] =>
          typeof entry[1] === 'string'))
        : {},
    });
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    return serverError(error);
  }
}
