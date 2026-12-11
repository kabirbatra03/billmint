import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { invoices, products } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { isLocalInvoiceId } from '@/lib/nanoid';
import { requireUser } from '@/lib/session-server';

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const { pendingIds } = await readBody(request);
    if (!Array.isArray(pendingIds) || !pendingIds.every(isLocalInvoiceId)) {
      return apiError('Invalid pending invoice identifiers.');
    }

    const [productRows, confirmedInvoices] = await db.batch([
      db.query.products.findMany({
        where: eq(products.ownerId, user.id),
        with: { variants: true },
      }),
      db.query.invoices.findMany({
        where: and(eq(invoices.ownerId, user.id),
          sql`${invoices.id} in (select value from json_each(${JSON.stringify(pendingIds)}))`),
        with: { customer: true, items: true },
      }),
    ]);
    const snapshot = { products: productRows, confirmedInvoices };
    return Response.json(snapshot);
  } catch (error) {
    return serverError(error);
  }
}
