import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { invoices, products } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { isLocalInvoiceId } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';
import { redactProductCosts } from '@/lib/shop-access';

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'billing_or_inventory');
    if (access instanceof Response) return access;

    const { pendingIds } = await readBody(request);
    if (!Array.isArray(pendingIds) || !pendingIds.every(isLocalInvoiceId)) {
      return apiError('Invalid pending invoice identifiers.');
    }

    if (!access.permissions.canBill) {
      const productRows = await db.query.products.findMany({
        where: eq(products.ownerId, access.shopId),
        with: { variants: true },
      });
      return Response.json({ products: productRows, confirmedInvoices: [] });
    }

    const [productRows, confirmedInvoices] = await db.batch([
      db.query.products.findMany({
        where: eq(products.ownerId, access.shopId),
        with: { variants: true },
      }),
      db.query.invoices.findMany({
        where: and(eq(invoices.ownerId, access.shopId),
          sql`${invoices.id} in (select value from json_each(${JSON.stringify(pendingIds)}))`),
        with: { customer: true, items: true },
      }),
    ]);
    const snapshot = {
      products: productRows.map((row) => redactProductCosts(row, access.permissions)),
      confirmedInvoices,
    };
    return Response.json(snapshot);
  } catch (error) {
    return serverError(error);
  }
}
