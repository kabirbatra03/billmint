// /api/invoices — list, and atomic bill creation (invoice + items + stock
// drawdown commit together via a single libSQL write batch = one transaction).
import type { InStatement } from '@libsql/client';
import { db } from '@/lib/db';
import { withUser } from '@/lib/server-auth';
import type { DraftInvoiceItem, Invoice, InvoiceStatus } from '@/types/db';
import { computeBillTotals } from '@/lib/tax';

export function mapInvoice(r: Record<string, unknown>): Invoice {
  return {
    id: r.id as string,
    user_id: r.user_id as string,
    customer_id: (r.customer_id as string) ?? null,
    customer_name: (r.customer_name as string) ?? null,
    status: (r.status as InvoiceStatus) ?? 'draft',
    subtotal_paise: Number(r.subtotal_paise ?? 0),
    discount_paise: Number(r.discount_paise ?? 0),
    tax_paise: Number(r.tax_paise ?? 0),
    total_paise: Number(r.total_paise ?? 0),
    created_at: r.created_at as string,
    updated_at: r.updated_at as string,
  };
}

type CreateInvoiceBody = {
  customerId?: string | null;
  customerName?: string | null;
  status?: InvoiceStatus;
  discountPaise?: number;
  items: DraftInvoiceItem[];
};

export async function GET(request: Request) {
  return withUser(request, async (userId) => {
    const res = await db.execute({
      sql: 'select * from invoices where user_id = ? order by created_at desc',
      args: [userId],
    });
    return Response.json(res.rows.map((r) => mapInvoice(r as Record<string, unknown>)));
  });
}

export async function POST(request: Request) {
  return withUser(request, async (userId) => {
    const body = (await request.json()) as CreateInvoiceBody;
    const items = body.items ?? [];
    if (items.length === 0) {
      return Response.json({ error: 'At least one item is required' }, { status: 400 });
    }

    // Recomputed server-side from the submitted lines — the client's numbers
    // are for display only. Prices are tax-exclusive: GST is added on top of
    // the discounted goods value, per line, at that line's rate.
    const totals = computeBillTotals(
      items.map((it) => ({ qty: it.qty, unit_price_paise: it.unit_price_paise, gst_rate: it.gst_rate ?? 0 })),
      body.discountPaise ?? 0,
    );
    const { subtotalPaise: subtotal, discountPaise: discount, taxPaise: tax, totalPaise: total } = totals;
    const invoiceId = crypto.randomUUID();
    const now = new Date().toISOString();

    const stmts: InStatement[] = [
      {
        sql: `insert into invoices
          (id, user_id, customer_id, customer_name, status, subtotal_paise, discount_paise, tax_paise, total_paise, created_at, updated_at)
          values (?,?,?,?,?,?,?,?,?,?,?)`,
        args: [
          invoiceId,
          userId,
          body.customerId ?? null,
          body.customerName ?? null,
          body.status ?? 'draft',
          subtotal,
          discount,
          tax,
          total,
          now,
          now,
        ],
      },
    ];

    for (const [i, it] of items.entries()) {
      const lineTax = totals.lines[i];
      stmts.push({
        sql: `insert into invoice_items
          (id, invoice_id, product_id, variant_id, name, variant, qty, unit_price_paise, gst_rate, tax_paise, total_paise)
          values (?,?,?,?,?,?,?,?,?,?,?)`,
        args: [
          crypto.randomUUID(),
          invoiceId,
          it.product_id ?? null,
          it.variant_id ?? null,
          it.name,
          it.variant ?? null,
          it.qty,
          it.unit_price_paise,
          lineTax.rate,
          lineTax.taxPaise,
          it.qty * it.unit_price_paise,
        ],
      });
      // Draw down the exact size×colour variant that was sold, when known.
      if (it.variant_id) {
        stmts.push({
          sql: 'update product_variants set qty = max(qty - ?, 0), updated_at = ? where id = ?',
          args: [it.qty, now, it.variant_id],
        });
      }
      // Keep the product-level total in sync (never below zero), scoped to owner.
      if (it.product_id) {
        stmts.push({
          sql: 'update products set qty = max(qty - ?, 0), updated_at = ? where id = ? and user_id = ?',
          args: [it.qty, now, it.product_id, userId],
        });
      }
    }

    await db.batch(stmts, 'write'); // all-or-nothing
    return Response.json({ id: invoiceId }, { status: 201 });
  });
}
