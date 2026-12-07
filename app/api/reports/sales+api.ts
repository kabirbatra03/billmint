import { and, desc, eq, gte, lt, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { invoices } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { salesPeriodRange, summarizeSales } from '@/lib/sales-reports';
import { requireUser } from '@/lib/session-server';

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

    const rows = await db.query.invoices.findMany({
      where: and(
        eq(invoices.ownerId, user.id),
        ne(invoices.status, 'cancelled'),
        gte(invoices.issueDate, range.start),
        lt(invoices.issueDate, range.end),
      ),
      orderBy: [desc(invoices.issueDate), desc(invoices.invoiceNumber)],
      columns: {
        issueDate: true, subtotal: true, taxAmount: true, total: true, metadata: true,
        shopGstin: true, shopStateCode: true, placeOfSupply: true,
      },
      with: { items: { columns: { productId: true, description: true, quantity: true, total: true } } },
    });

    return Response.json({ report: summarizeSales(rows) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
