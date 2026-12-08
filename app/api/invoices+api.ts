import { db } from '@/db/client';
import { customers, invoiceItems, invoices, products, productVariants, shopTaxProfiles, stockTransactions } from '@/db/schema';
import { apiError, isNonNegativeNumber, isRecord, readBody, serverError } from '@/lib/api-server';
import { gstinStateCode, gstStateName } from '@/lib/gst';
import { isLocalInvoiceId, nanoid } from '@/lib/nanoid';
import { invoiceTotals, productGstRate, roundMoney } from '@/lib/money';
import { requireUser } from '@/lib/session-server';
import { checkoutPayment } from '@/lib/udhaar';
import { and, desc, eq, sql } from 'drizzle-orm';

type CheckoutItem = { quantity: number } & (
  | { productId: string; productVariantId: string; unitPrice?: number; taxRate?: number }
  | { productId?: never; productVariantId?: never; description: string; unitPrice: number; taxRate?: number }
);

function isCheckoutItem(item: unknown): item is CheckoutItem {
  if (!isRecord(item) || !isNonNegativeNumber(item.quantity) ||
    !Number.isSafeInteger(item.quantity) || item.quantity <= 0) return false;

  if (item.productId !== undefined || item.productVariantId !== undefined) {
    return typeof item.productId === 'string' && !!item.productId.trim() &&
      typeof item.productVariantId === 'string' && !!item.productVariantId.trim();
  }
  return typeof item.description === 'string' && !!item.description.trim() &&
    isNonNegativeNumber(item.unitPrice) &&
    Number.isSafeInteger(Math.round(roundMoney(item.unitPrice) * item.quantity * 100)) &&
    (item.taxRate === undefined || isPercentage(item.taxRate));
}

function isPercentage(value: unknown): value is number {
  return isNonNegativeNumber(value) && value <= 100;
}

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const { clientId, savedAt, customerId = null, items, discountPercent = 0, placeOfSupply, shopGstin, shopStateCode, paidAmount } = await readBody(request);
    if (clientId !== undefined && !isLocalInvoiceId(clientId)) {
      return apiError('Invalid local invoice identifier.');
    }
    const issueDate = typeof savedAt === 'string' ? new Date(savedAt) : null;
    if (clientId && (!issueDate || !Number.isFinite(issueDate.getTime()) ||
      issueDate.getTime() <= 0 || issueDate.getTime() > Date.now() + 24 * 60 * 60 * 1000)) {
      return apiError('Check the device date before syncing this invoice.');
    }
    if (customerId !== null && (typeof customerId !== 'string' || !customerId)) {
      return apiError('Select a valid customer or leave it blank.');
    }
    if (!Array.isArray(items) || !items.length || !items.every(isCheckoutItem)) {
      return apiError('Add valid inventory or custom items with positive whole-number quantities.');
    }
    if (!isPercentage(discountPercent)) {
      return apiError('Discount percentage must be between 0 and 100.');
    }
    let savedShop: { gstin: string | null; stateCode: string | null } | undefined;
    if (clientId && (shopGstin !== undefined || shopStateCode !== undefined)) {
      if (shopGstin === null && shopStateCode === null) {
        savedShop = { gstin: null, stateCode: null };
      } else if (typeof shopGstin === 'string' && typeof shopStateCode === 'string' &&
        gstinStateCode(shopGstin) === shopStateCode) {
        savedShop = { gstin: shopGstin, stateCode: shopStateCode };
      } else {
        return apiError('Invalid saved shop GST details.');
      }
    }
    if (placeOfSupply !== undefined && !(savedShop && placeOfSupply === null) &&
      (typeof placeOfSupply !== 'string' || !gstStateName(placeOfSupply))) {
      return apiError('Select a valid place of supply.');
    }

    return db.transaction((tx) => {
      const invoiceId = clientId ?? nanoid();
      const ownedInvoice = () => tx.query.invoices.findFirst({
        where: and(eq(invoices.id, invoiceId), eq(invoices.ownerId, user.id)),
        with: { customer: true, items: true },
      }).sync();
      if (clientId) {
        const existing = ownedInvoice();
        if (existing) return Response.json({ id: existing.id, invoiceNumber: existing.invoiceNumber, invoice: existing });
      }
      if (customerId !== null && !tx.query.customers.findFirst({
        where: and(eq(customers.id, customerId), eq(customers.ownerId, user.id)),
      }).sync()) {
        return apiError('Customer not found.', 404);
      }

      const now = new Date();
      const changes = new Map<string, {
        metadata: Record<string, unknown>;
        available: number;
        sold: number;
      }>();
      const lineItems: ((typeof invoiceItems.$inferInsert) & { total: number; taxRate: number })[] = [];
      for (const item of items) {
        if (item.productId === undefined) {
          const unitPrice = roundMoney(item.unitPrice);
          lineItems.push({
            id: nanoid(),
            invoiceId,
            description: item.description.trim(),
            quantity: item.quantity,
            unitPrice,
            total: roundMoney(unitPrice * item.quantity),
            taxRate: item.taxRate ?? 0,
          });
          continue;
        }
        const row = tx.select({ product: products, variant: productVariants })
          .from(productVariants)
          .innerJoin(products, eq(products.id, productVariants.productId))
          .where(and(
            eq(productVariants.id, item.productVariantId),
            eq(products.id, item.productId),
            eq(products.ownerId, user.id),
          )).get();
        if (!row) return apiError('Product variant not found.', 404);

        const metadata = row.variant.metadata ?? {};
        const change = changes.get(row.variant.id) ?? {
          metadata,
          available: isNonNegativeNumber(metadata.stockQty) ? metadata.stockQty : 0,
          sold: 0,
        };
        change.sold += item.quantity;
        if (change.sold > change.available) {
          return apiError(`Not enough stock for ${row.product.name} (${row.variant.name}).`, 409);
        }
        changes.set(row.variant.id, change);

        if (clientId && (!isNonNegativeNumber(item.unitPrice) || !isPercentage(item.taxRate))) {
          return apiError('Invalid saved price or tax rate.');
        }
        const unitPrice = clientId ? item.unitPrice! : row.variant.price;
        lineItems.push({
          id: nanoid(),
          invoiceId,
          productId: row.product.id,
          productVariantId: row.variant.id,
          description: row.product.name,
          quantity: item.quantity,
          unitPrice,
          total: roundMoney(unitPrice * item.quantity),
          taxRate: clientId ? item.taxRate! : productGstRate(row.product.metadata?.gstRate),
          metadata: { size: metadata.size ?? row.variant.name, hsn: row.product.metadata?.hsn },
        });
      }

      const { subtotal, discountAmount, taxRate, taxAmount, total } = invoiceTotals(lineItems, discountPercent);
      if (![subtotal, taxAmount, total].every((amount) => Number.isSafeInteger(Math.round(amount * 100)))) {
        return apiError('Invoice amounts are too large.');
      }
      const payment = checkoutPayment(total, paidAmount, customerId !== null);
      if ('error' in payment) return apiError(payment.error);

      const sequence = tx.select({
        last: sql<number>`coalesce(max(cast(substr(${invoices.invoiceNumber}, 5) as integer)), 0)`,
      }).from(invoices).where(eq(invoices.ownerId, user.id)).get()?.last ?? 0;
      const invoiceNumber = `INV-${String(sequence + 1).padStart(4, '0')}`;
      const shop = savedShop ?? tx.select().from(shopTaxProfiles).where(eq(shopTaxProfiles.ownerId, user.id)).get();
      const supply = typeof placeOfSupply === 'string' ? placeOfSupply
        : savedShop && placeOfSupply === null ? null : shop?.stateCode ?? null;

      tx.insert(invoices).values({
        id: invoiceId,
        ownerId: user.id,
        customerId,
        invoiceNumber,
        status: 'unsent',
        issueDate: clientId ? issueDate! : now,
        dueDate: new Date((clientId ? issueDate! : now).getTime() + 7 * 24 * 60 * 60 * 1000),
        subtotal,
        taxRate,
        taxAmount,
        shopGstin: shop?.gstin ?? null,
        shopStateCode: shop?.stateCode ?? null,
        placeOfSupply: supply,
        total,
        ...payment,
        metadata: { discountPercent, discountAmount, paidAtCheckout: payment.paidAmount },
      }).run();
      tx.insert(invoiceItems).values(lineItems.map(({ taxRate, ...line }) => ({
        ...line,
        metadata: { ...line.metadata, taxRate },
      }))).run();
      for (const [variantId, { metadata, available, sold }] of changes) {
        tx.update(productVariants)
          .set({ metadata: { ...metadata, stockQty: available - sold }, updatedAt: now })
          .where(eq(productVariants.id, variantId)).run();
        tx.insert(stockTransactions).values({
          id: nanoid(),
          ownerId: user.id,
          productVariantId: variantId,
          type: 'out',
          quantity: sold,
          referenceId: invoiceId,
        }).run();
      }

      return Response.json({ id: invoiceId, invoiceNumber, ...(clientId && { invoice: ownedInvoice() }) }, { status: 201 });
    }, { behavior: 'immediate' });
  } catch (error) {
    return serverError(error);
  }
}

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const rows = await db.query.invoices.findMany({
      where: eq(invoices.ownerId, user.id),
      orderBy: [desc(invoices.issueDate), desc(invoices.invoiceNumber)],
      with: { customer: true, items: true },
    });

    return Response.json({
      invoices: rows.map((invoice) => invoice.customer?.ownerId === user.id
        ? invoice : { ...invoice, customerId: null, customer: null }),
    });
  } catch (error) {
    return serverError(error);
  }
}
