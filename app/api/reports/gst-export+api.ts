import { and, asc, eq, gte, lt, ne, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { customers, invoiceItems, invoices } from '@/db/schema';
import { apiError, serverError } from '@/lib/api-server';
import { gstExportRange, type GstExportInvoice } from '@/lib/gst-export';
import { requireShopAccess } from '@/lib/session-server';

export async function GET(request: Request) {
  try {
    const access = await requireShopAccess(request, 'owner');
    if (access instanceof Response) return access;

    const range = gstExportRange(new URL(request.url).searchParams);
    if (!range) return apiError('Choose a valid month or an inclusive start and end date.');

    const rows = await db.select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      issueDate: invoices.issueDate,
      subtotal: invoices.subtotal,
      taxAmount: invoices.taxAmount,
      total: invoices.total,
      shopGstin: invoices.shopGstin,
      shopStateCode: invoices.shopStateCode,
      placeOfSupply: invoices.placeOfSupply,
      customer: { name: customers.name, phone: customers.phone, email: customers.email, address: customers.address },
      item: { id: invoiceItems.id, total: invoiceItems.total, metadata: invoiceItems.metadata },
    }).from(invoices)
      .leftJoin(customers, and(eq(customers.id, invoices.customerId), eq(customers.ownerId, access.shopId)))
      .leftJoin(invoiceItems, eq(invoiceItems.invoiceId, invoices.id))
      .where(and(
        eq(invoices.ownerId, access.shopId),
        ne(invoices.status, 'cancelled'),
        gte(invoices.issueDate, range.start),
        lt(invoices.issueDate, range.end),
      ))
      .orderBy(asc(invoices.issueDate), asc(invoices.invoiceNumber), sql`"invoice_items".rowid`)
      .all();

    const exportInvoices = new Map<string, GstExportInvoice>();
    for (const { id, issueDate, customer, item, ...fields } of rows) {
      let invoice = exportInvoices.get(id);
      if (!invoice) {
        const gstin = customer?.address?.gstin;
        invoice = {
          ...fields,
          issueDate: issueDate.toISOString(),
          customer: customer ? {
            name: customer.name, phone: customer.phone, email: customer.email,
            gstin: typeof gstin === 'string' ? gstin : null,
          } : null,
          items: [],
        };
        exportInvoices.set(id, invoice);
      }
      if (item) {
        const { hsn, taxRate } = item.metadata ?? {};
        invoice.items.push({
          total: item.total,
          hsn: typeof hsn === 'string' ? hsn.trim() : '',
          taxRate: typeof taxRate === 'number' && taxRate >= 0 && taxRate <= 100 ? taxRate : undefined,
        });
      }
    }

    return Response.json({ invoices: [...exportInvoices.values()] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return serverError(error);
  }
}
