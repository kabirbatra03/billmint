import { db } from '@/db/client';
import { invoices, invoiceItems, products, productVariants, customers } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { nanoid } from '@/lib/nanoid';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      ownerId,
      customerId,
      items,
      subtotal,
      taxRate,
      taxAmount,
      total,
      discountPercent,
      sendVia,
    } = body;

    const invoiceNumber = `INV-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date();
    const invoiceId = nanoid();

    await db.insert(invoices).values({
      id: invoiceId,
      ownerId: ownerId ?? 'unknown',
      customerId,
      invoiceNumber,
      status: 'sent',
      issueDate: now,
      dueDate: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      subtotal,
      taxRate: taxRate ?? 0,
      taxAmount: taxAmount ?? 0,
      total,
      metadata: { discountPercent, sendVia },
    });

    const lineItems = items.map((item: any) => ({
      id: nanoid(),
      invoiceId,
      productId: item.productId ?? null,
      productVariantId: item.productVariantId ?? null,
      description: item.description ?? item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: item.total,
      metadata: { size: item.size },
    }));

    await db.insert(invoiceItems).values(lineItems);

    return Response.json({ id: invoiceId, invoiceNumber }, { status: 201 });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ownerId = searchParams.get('ownerId');

    const rows = await db.query.invoices.findMany({
      with: { customer: true, items: true },
      where: ownerId ? eq(invoices.ownerId, ownerId) : undefined,
    });

    return Response.json({ invoices: rows });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
