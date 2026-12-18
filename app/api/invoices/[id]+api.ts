import { db } from '@/db/client';
import { invoices } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';
import { and, eq } from 'drizzle-orm';

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const invoice = await db.query.invoices.findFirst({
      where: and(eq(invoices.ownerId, access.shopId), eq(invoices.id, id)),
      with: {
        customer: true,
        items: { with: { product: { columns: { ownerId: true, metadata: true } } } },
      },
    });
    if (!invoice) return apiError('Invoice not found.', 404);

    const items = invoice.items.map(({ product, ...item }) => {
      const savedHsn = item.metadata?.hsn;
      if (typeof savedHsn === 'string' && savedHsn.trim()) return item;

      const currentHsn = product?.ownerId === access.shopId ? product.metadata?.hsn : undefined;
      return typeof currentHsn === 'string' && currentHsn.trim()
        ? { ...item, metadata: { ...item.metadata, hsn: currentHsn } } : item;
    });
    const customer = invoice.customer?.ownerId === access.shopId ? invoice.customer : null;
    return Response.json({
      invoice: { ...invoice, items, customerId: customer?.id ?? null, customer },
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const ownedInvoice = and(eq(invoices.ownerId, access.shopId), eq(invoices.id, id));
    const invoice = await db.update(invoices)
      .set({ status: 'sent', updatedAt: new Date() })
      .where(and(ownedInvoice, eq(invoices.status, 'unsent')))
      .returning({ status: invoices.status }).get()
      ?? await db.select({ status: invoices.status }).from(invoices).where(ownedInvoice).get();
    if (!invoice) return apiError('Invoice not found.', 404);
    if (invoice.status !== 'sent') return apiError('Only unsent invoices can be marked as sent.', 409);

    return Response.json(invoice);
  } catch (error) {
    return serverError(error);
  }
}
