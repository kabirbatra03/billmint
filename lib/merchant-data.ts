import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '@/lib/api';
import { useSession } from '@/lib/auth';
import type { SalesPeriod, SalesReport } from '@/lib/sales-reports';
import type { Customer, Invoice, InvoiceItem, Product, ProductVariant } from '@/db/schema';

type ProductData = Pick<Product, 'id' | 'name' | 'sku' | 'description' | 'metadata'>;
export type VariantData = Pick<ProductVariant, 'id' | 'name' | 'sku' | 'price' | 'cost' | 'metadata'>;
export type CatalogProduct = ProductData & { variants: VariantData[] };
export type CustomerData = Pick<Customer, 'id' | 'name' | 'phone'>;
export type ShopTaxProfile = { gstin: string; stateCode: string };
export type InvoiceData = Pick<Invoice, 'id' | 'invoiceNumber' | 'status' | 'subtotal' | 'taxAmount' | 'total' | 'metadata' |
  'shopGstin' | 'shopStateCode' | 'placeOfSupply'> & {
  issueDate: string;
  customer: CustomerData | null;
  items: Pick<InvoiceItem, 'id' | 'description' | 'quantity' | 'unitPrice' | 'total' | 'metadata'>[];
};

type Result<T> = { key: string; data?: T; error?: string };

function useResource<T>(path: `/api/${string}` | null, field: string) {
  const { data: session } = useSession();
  const key = session && path ? `${session.user.id}:${session.session.id}:${path}` : null;
  const [result, setResult] = useState<Result<T>>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useFocusEffect(useCallback(() => {
    if (!key || !path) return;
    const controller = new AbortController();
    api<Record<string, T>>(path, { signal: controller.signal }).then(
      (payload) => {
        if (!controller.signal.aborted) setResult({ key, data: payload[field] });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setResult({ key, error: error.message });
      },
    );
    return () => controller.abort();
  }, [key, path, field, revision]));

  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(key && !current),
    refresh,
  };
}

export const useProducts = () => useResource<CatalogProduct[]>('/api/products', 'products');
export const useCustomers = () => useResource<CustomerData[]>('/api/customers', 'customers');
export const useShopTaxProfile = () => useResource<ShopTaxProfile | null>('/api/shop-tax-profile', 'profile');
export const useInvoices = () => useResource<InvoiceData[]>('/api/invoices', 'invoices');
export const useSalesReport = (period: SalesPeriod, date: string) =>
  useResource<SalesReport>(`/api/reports/sales?period=${period}&date=${encodeURIComponent(date)}`, 'report');
export const useProduct = (id?: string) =>
  useResource<CatalogProduct>(id ? `/api/products/${encodeURIComponent(id)}` : null, 'product');
export const useInvoice = (id?: string) =>
  useResource<InvoiceData>(id ? `/api/invoices/${encodeURIComponent(id)}` : null, 'invoice');
