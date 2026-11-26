import { db } from '@/db/client';
import { invoices } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { requireUser } from '@/lib/session-server';
import { and, eq } from 'drizzle-orm';

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const invoice = await db.query.invoices.findFirst({
      where: and(eq(invoices.ownerId, user.id), eq(invoices.id, id)),
      with: {
        customer: true,
        items: { with: { product: { columns: { ownerId: true, metadata: true } } } },
      },
    });
    if (!invoice) return apiError('Invoice not found.', 404);

    const items = invoice.items.map(({ product, ...item }) => {
      const savedHsn = item.metadata?.hsn;
      if (typeof savedHsn === 'string' && savedHsn.trim()) return item;

      const currentHsn = product?.ownerId === user.id ? product.metadata?.hsn : undefined;
      return typeof currentHsn === 'string' && currentHsn.trim()
        ? { ...item, metadata: { ...item.metadata, hsn: currentHsn } } : item;
    });
    const customer = invoice.customer?.ownerId === user.id ? invoice.customer : null;
    return Response.json({
      invoice: { ...invoice, items, customerId: customer?.id ?? null, customer },
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(request: Request, { id }: { id: string }) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const ownedInvoice = and(eq(invoices.ownerId, user.id), eq(invoices.id, id));
    return db.transaction((tx) => {
      const invoice = tx.update(invoices)
        .set({ status: 'sent', updatedAt: new Date() })
        .where(and(ownedInvoice, eq(invoices.status, 'unsent')))
        .returning({ status: invoices.status }).get()
        ?? tx.select({ status: invoices.status }).from(invoices).where(ownedInvoice).get();
      if (!invoice) return apiError('Invoice not found.', 404);
      if (invoice.status !== 'sent') return apiError('Only unsent invoices can be marked as sent.', 409);

      return Response.json(invoice);
    }, { behavior: 'immediate' });
  } catch (error) {
    return serverError(error);
  }
}
