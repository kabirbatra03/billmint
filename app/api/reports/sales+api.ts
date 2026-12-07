import { and, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { invoiceItems, invoices } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { salesPeriodRange, summarizeSales } from '@/lib/sales-reports';
import { requireUser } from '@/lib/session-server';

function fetchInvoiceItems(ids: string[]) {
  return db.select({
    invoiceId: invoiceItems.invoiceId,
    productId: invoiceItems.productId,
    description: invoiceItems.description,
    quantity: invoiceItems.quantity,
    total: invoiceItems.total,
  }).from(invoiceItems).where(inArray(invoiceItems.invoiceId, ids)).all();
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const params = new URL(request.url).searchParams;
    const period = params.get('period');
    const date = params.get('date');
    const range = date && (period === 'daily' || period === 'monthly')
      ? salesPeriodRange(period, date) : null;
    if (!range) return apiError('Use period=daily with date=YYYY-MM-DD or period=monthly with date=YYYY-MM.');

    const rows = db.query.invoices.findMany({
      where: and(
        eq(invoices.ownerId, user.id),
        ne(invoices.status, 'cancelled'),
        gte(invoices.issueDate, range.start),
        lt(invoices.issueDate, range.end),
      ),
      orderBy: [desc(invoices.issueDate), desc(invoices.invoiceNumber)],
      columns: {
        id: true, issueDate: true, subtotal: true, taxAmount: true, total: true, metadata: true,
        shopGstin: true, shopStateCode: true, placeOfSupply: true,
      },
    }).sync();

    const ids = rows.map(({ id }) => id);
    const itemsByInvoiceId = new Map<string, Omit<ReturnType<typeof fetchInvoiceItems>[number], 'invoiceId'>[]>();
    const batchSize = 500;
    for (let offset = 0; offset < ids.length; offset += batchSize) {
      const items = fetchInvoiceItems(ids.slice(offset, offset + batchSize));
      for (const { invoiceId, ...item } of items) {
        const group = itemsByInvoiceId.get(invoiceId);
        if (group) group.push(item);
        else itemsByInvoiceId.set(invoiceId, [item]);
      }
    }

    const report = summarizeSales(rows.map((row) => ({ ...row, items: itemsByInvoiceId.get(row.id) ?? [] })));
    return Response.json({ report }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
