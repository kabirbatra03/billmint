import { db } from '@/db/client';
import { customers, invoices, udhaarRepayments } from '@/db/schema';
import { serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';
import { and, asc, desc, eq, exists, or, sql } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const balanceDue = sql<number>`round(coalesce(sum(${invoices.balanceDue}), 0), 2)`;
    const repaid = db.select({ id: udhaarRepayments.id }).from(udhaarRepayments)
      .where(and(eq(udhaarRepayments.ownerId, access.shopId), eq(udhaarRepayments.customerId, customers.id)));
    const rows = await db.select({ id: customers.id, name: customers.name, phone: customers.phone, balanceDue })
      .from(customers)
      .leftJoin(invoices, and(eq(invoices.customerId, customers.id),
        eq(invoices.ownerId, customers.ownerId), sql`${invoices.balanceDue} > 0`))
      .where(eq(customers.ownerId, access.shopId))
      .groupBy(customers.id, customers.name, customers.phone)
      .having(or(sql`${balanceDue} > 0`, exists(repaid)))
      .orderBy(desc(balanceDue), asc(customers.name), asc(customers.id))
      .all();

    return Response.json({ customers: rows });
  } catch (error) {
    return serverError(error);
  }
}
