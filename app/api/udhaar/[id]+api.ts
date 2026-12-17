import { db } from '@/db/client';
import { guard, retryOnConflict, runBatch, type Statement } from '@/db/database';
import { customers, invoices, shopTaxProfiles, udhaarRepayments } from '@/db/schema';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { roundMoney } from '@/lib/money';
import { nanoid } from '@/lib/nanoid';
import { requireShopAccess } from '@/lib/session-server';
import { isMoneyAmount } from '@/lib/udhaar';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

function customerScope(owner: string, id: string) {
  return and(eq(customers.ownerId, owner), eq(customers.id, id));
}

function outstandingScope(owner: string, id: string) {
  return and(eq(invoices.ownerId, owner), eq(invoices.customerId, id), sql`${invoices.balanceDue} > 0`);
}

function outstandingInvoices(owner: string, id: string) {
  return db.select({
    id: invoices.id,
    invoiceNumber: invoices.invoiceNumber,
    issueDate: invoices.issueDate,
    total: invoices.total,
    paidAmount: invoices.paidAmount,
    balanceDue: invoices.balanceDue,
  }).from(invoices)
    .where(outstandingScope(owner, id))
    .orderBy(asc(invoices.issueDate), asc(invoices.invoiceNumber), asc(invoices.id));
}

function totalDue(rows: { balanceDue: number }[]) {
  return roundMoney(rows.reduce((sum, row) => sum + row.balanceDue, 0));
}

export async function GET(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;

    const [[customer], outstanding, repayments, [tax]] = await db.batch([
      db.select({ id: customers.id, name: customers.name, phone: customers.phone })
        .from(customers).where(customerScope(access.shopId, id)).limit(1),
      outstandingInvoices(access.shopId, id),
      db.select({
        id: udhaarRepayments.id, amount: udhaarRepayments.amount, createdAt: udhaarRepayments.createdAt,
      }).from(udhaarRepayments)
        .where(and(eq(udhaarRepayments.ownerId, access.shopId), eq(udhaarRepayments.customerId, id)))
        .orderBy(desc(udhaarRepayments.createdAt), desc(udhaarRepayments.id)),
      db.select({ gstin: shopTaxProfiles.gstin }).from(shopTaxProfiles)
        .where(eq(shopTaxProfiles.ownerId, access.shopId)).limit(1),
    ]);
    if (!customer) return apiError('Customer not found.', 404);

    return Response.json({
      ledger: {
        customer, invoices: outstanding, balanceDue: totalDue(outstanding), repayments,
        shop: { name: access.shop.name, gstin: tax?.gstin ?? null },
      },
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request, { id }: { id: string }) {
  try {
    const access = await requireShopAccess(request, 'billing');
    if (access instanceof Response) return access;
    const { amount } = await readBody(request);
    if (!isMoneyAmount(amount) || amount <= 0) return apiError('Enter a repayment amount greater than zero.');

    return retryOnConflict(async () => {
      if (!await db.select({ id: customers.id }).from(customers).where(customerScope(access.shopId, id)).get()) {
        return apiError('Customer not found.', 404);
      }
      const outstanding = await outstandingInvoices(access.shopId, id);
      const balanceDue = totalDue(outstanding);
      if (amount > balanceDue) return apiError('Repayment exceeds the current udhaar balance.', 409);

      const now = new Date();
      // Oldest-first allocation is only right if no invoice was added, paid or changed since the read.
      const statements: Statement[] = [guard(db, sql`(select count(*) from ${invoices}
        where ${outstandingScope(access.shopId, id)}) = ${outstanding.length}`)];
      for (const invoice of outstanding) {
        statements.push(guard(db, sql`(select ${invoices.balanceDue} from ${invoices}
          where ${invoices.id} = ${invoice.id}) = ${invoice.balanceDue}`));
      }
      let remaining = amount;
      for (const invoice of outstanding) {
        if (remaining <= 0) break;
        const applied = Math.min(invoice.balanceDue, remaining);
        statements.push(db.update(invoices).set({
          paidAmount: roundMoney(invoice.paidAmount + applied),
          balanceDue: roundMoney(invoice.balanceDue - applied),
          updatedAt: now,
        }).where(and(outstandingScope(access.shopId, id), eq(invoices.id, invoice.id))));
        remaining = roundMoney(remaining - applied);
      }
      const repayment = { id: nanoid(), amount, createdAt: now };
      statements.push(db.insert(udhaarRepayments).values({ ...repayment, ownerId: access.shopId, customerId: id }));
      await runBatch(db, statements);
      return Response.json({ repayment, balanceDue: roundMoney(balanceDue - amount) }, { status: 201 });
    });
  } catch (error) {
    return serverError(error);
  }
}
