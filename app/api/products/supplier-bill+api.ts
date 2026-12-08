import { db } from '@/db/client';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { requireUser } from '@/lib/session-server';
import { readSupplierBillStock, receiveSupplierBillStock } from '@/lib/supplier-bill-stock';

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;
    const bill = readSupplierBillStock(await readBody(request));
    if (!bill) return apiError('Enter a product name, a positive whole quantity and a valid unit cost for every row, and a GST rate for each new product.');
    const result = receiveSupplierBillStock(db, user.id, bill);
    return result.error ? apiError(result.error, result.status) : Response.json({ count: result.count });
  } catch (error) {
    return serverError(error);
  }
}
