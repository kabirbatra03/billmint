import type { CatalogProduct, CustomerData, InvoiceData, ShopTaxProfile } from '@/lib/merchant-data';
import type { CartItem } from '@/store/cartStore';
import { variantStock } from '@/lib/catalog';
import { invoiceTotals } from '@/lib/money';
import { checkoutPayment } from '@/lib/udhaar';

type CheckoutLine = { quantity: number; unitPrice: number; taxRate: number } & (
  { productId: string; productVariantId: string } | { description: string }
);

export type PendingBill = {
  invoice: InvoiceData;
  shopProfileUnavailable?: true;
  checkout: {
    clientId: string;
    savedAt: string;
    customerId: string | null;
    items: CheckoutLine[];
    discountPercent: number;
    placeOfSupply?: string;
    paidAmount?: number;
  };
};

export type BillingData = {
  products?: CatalogProduct[];
  customers?: CustomerData[];
  profile?: ShopTaxProfile | null;
  pending: PendingBill[];
  receipts: InvoiceData[];
  stockVersion: number;
};

export const emptyBillingData: BillingData = { pending: [], receipts: [], stockVersion: 0 };

export function makePendingBill(
  id: string,
  savedAt: string,
  items: CartItem[],
  customer: CustomerData | null,
  discountPercent: number,
  placeOfSupply: string | undefined,
  shop: ShopTaxProfile | null | undefined,
  paidAmount?: number,
): PendingBill {
  const { subtotal, taxAmount, discountAmount, total } = invoiceTotals(items, discountPercent);
  if (![subtotal, taxAmount, total].every((amount) => Number.isSafeInteger(Math.round(amount * 100)))) {
    throw new Error('Invoice amounts are too large.');
  }
  const payment = checkoutPayment(total, paidAmount, Boolean(customer));
  if ('error' in payment) throw new Error(payment.error);

  const descriptions = items.map((item) => item.productId === undefined && item.description
    ? `${item.name} — ${item.description}` : item.name);
  return {
    ...(shop === undefined && { shopProfileUnavailable: true }),
    invoice: {
      id, invoiceNumber: `OFF-${id.slice('local-'.length).toUpperCase()}`, status: 'unsent', pendingSync: true,
      issueDate: savedAt, customer, subtotal, taxAmount, total,
      metadata: { discountPercent, discountAmount, paidAtCheckout: payment.paidAmount },
      ...payment,
      shopGstin: shop?.gstin ?? null, shopStateCode: shop?.stateCode ?? null,
      placeOfSupply: placeOfSupply ?? shop?.stateCode ?? null,
      items: items.map((item, index) => ({
        id: item.id, description: descriptions[index], quantity: item.quantity,
        unitPrice: item.unitPrice, total: item.total, metadata: { size: item.size, taxRate: item.taxRate ?? 0 },
      })),
    },
    checkout: {
      clientId: id, savedAt, customerId: customer?.id ?? null, discountPercent,
      ...(paidAmount !== undefined && { paidAmount }),
      placeOfSupply: placeOfSupply ?? shop?.stateCode,
      items: items.map((item, index) => ({
        quantity: item.quantity, unitPrice: item.unitPrice, taxRate: item.taxRate ?? 0,
        ...(item.productId === undefined ? { description: descriptions[index] }
          : { productId: item.productId, productVariantId: item.productVariantId }),
      })),
    },
  };
}

export function checkoutForSync({ checkout, invoice, shopProfileUnavailable }: PendingBill) {
  return {
    ...checkout,
    ...(!shopProfileUnavailable && {
      shopGstin: invoice.shopGstin,
      shopStateCode: invoice.shopStateCode,
      placeOfSupply: invoice.placeOfSupply,
    }),
  };
}

export function soldQuantities(bills: PendingBill[]) {
  const quantities = new Map<string, number>();
  for (const bill of bills) {
    for (const line of bill.checkout.items) {
      if ('productVariantId' in line) {
        quantities.set(line.productVariantId, (quantities.get(line.productVariantId) ?? 0) + line.quantity);
      }
    }
  }
  return quantities;
}

function subtractStock(products: CatalogProduct[] | undefined, bills: PendingBill[]) {
  const quantities = soldQuantities(bills);
  if (!quantities.size) return products;
  return products?.map((product) => ({
    ...product,
    variants: product.variants.map((variant) => {
      const sold = quantities.get(variant.id);
      return sold === undefined ? variant : {
        ...variant,
        metadata: { ...variant.metadata, stockQty: Math.max(0, variantStock(variant) - sold) },
      };
    }),
  }));
}

export function availableProducts(data: BillingData) {
  return subtractStock(data.products, data.pending);
}

export function enqueueBill(data: BillingData, bill: PendingBill): BillingData {
  const products = availableProducts(data);
  const quantities = soldQuantities([bill]);
  for (const line of bill.checkout.items) {
    if (!('productVariantId' in line)) continue;
    const product = products?.find((item) => item.id === line.productId);
    const variant = product?.variants.find((item) => item.id === line.productVariantId);
    if (!variant || (quantities.get(variant.id) ?? 0) > variantStock(variant)) {
      throw new Error(product && variant
        ? `Not enough stock for ${product.name} (${variant.name}).`
        : 'An item is missing from the saved catalog. Reconnect and refresh stock.');
    }
  }
  return { ...data, pending: [...data.pending, bill], stockVersion: data.stockVersion + 1 };
}

export function acknowledgeBill(data: BillingData, invoice: InvoiceData): BillingData {
  const bill = data.pending.find((item) => item.invoice.id === invoice.id);
  if (!bill) return data;
  return {
    ...data,
    products: subtractStock(data.products, [bill]),
    pending: data.pending.filter((item) => item !== bill),
    receipts: [invoice, ...data.receipts].slice(0, 100),
    stockVersion: data.stockVersion + 1,
  };
}

export function rejectBill(data: BillingData, id: string, message: string): BillingData {
  const bill = data.pending.find((item) => item.invoice.id === id);
  if (!bill || bill.invoice.pendingSyncError === message) return data;
  return {
    ...data,
    pending: data.pending.map((item) => item === bill
      ? { ...item, invoice: { ...item.invoice, pendingSyncError: message } } : item),
  };
}

export function reconcileStock(data: BillingData, products: CatalogProduct[], confirmedInvoices: InvoiceData[]): BillingData {
  return { ...confirmedInvoices.reduce(acknowledgeBill, data), products };
}
