import { db } from '@/db/client';
import { retryOnConflict } from '@/db/database';
import { apiError, readBody, serverError } from '@/lib/api-server';
import { requireShopAccess } from '@/lib/session-server';
import { readSupplierBillStock, receiveSupplierBillStock } from '@/lib/supplier-bill-stock';

export async function POST(request: Request) {
  try {
    const access = await requireShopAccess(request, 'inventory');
    if (access instanceof Response) return access;
    const bill = readSupplierBillStock(await readBody(request));
    if (!bill) return apiError('Enter a product name, a positive whole quantity and a valid unit cost for every row, and a GST rate for each new product.');
    return retryOnConflict(async () => {
      const result = await receiveSupplierBillStock(db, access.shopId, bill);
      return result.error ? apiError(result.error, result.status) : Response.json({ count: result.count });
    });
  } catch (error) {
    return serverError(error);
  }
}
