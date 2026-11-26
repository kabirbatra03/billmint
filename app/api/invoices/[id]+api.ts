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
      with: { customer: true, items: true },
    });
    if (!invoice) return apiError('Invoice not found.', 404);

    return Response.json({
      invoice: invoice.customer?.ownerId === user.id
        ? invoice : { ...invoice, customerId: null, customer: null },
    });
  } catch (error) {
    return serverError(error);
  }
}
