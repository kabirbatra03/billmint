// /api/invoices/:id — a single invoice with its line items (scoped to the
// owning vendor). Joins customers to surface the phone for re-sending.
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import { mapInvoice } from '../invoices+api';
import type { InvoiceItem } from '@/types/db';

function mapItem(r: Record<string, unknown>): InvoiceItem {
  return {
    id: r.id as string,
    invoice_id: r.invoice_id as string,
    product_id: (r.product_id as string) ?? null,
    variant_id: (r.variant_id as string) ?? null,
    name: r.name as string,
    variant: (r.variant as string) ?? null,
    qty: Number(r.qty ?? 0),
    unit_price_paise: Number(r.unit_price_paise ?? 0),
    gst_rate: Number(r.gst_rate ?? 0),
    tax_paise: Number(r.tax_paise ?? 0),
    total_paise: Number(r.total_paise ?? 0),
  };
}

export async function GET(request: Request, { id }: { id: string }) {
  return withUser(request, async (userId) => {
    const [inv, items] = await Promise.all([
      db.execute({
        sql: `select i.*, c.phone as customer_phone
              from invoices i left join customers c on c.id = i.customer_id
              where i.id = ? and i.user_id = ?`,
        args: [id, userId],
      }),
      db.execute({ sql: 'select * from invoice_items where invoice_id = ?', args: [id] }),
    ]);
    if (inv.rows.length === 0) return Response.json({ error: 'Not found' }, { status: 404 });
    const row = inv.rows[0] as Record<string, unknown>;
    return Response.json({
      ...mapInvoice(row),
      customer_phone: (row.customer_phone as string) ?? null,
      items: (items.rows as unknown as Record<string, unknown>[]).map(mapItem),
    });
  });
}
