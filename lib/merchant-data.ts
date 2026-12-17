import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '@/lib/api';
import { useBillingSession } from '@/lib/billing-session';
import { refreshBillingResource, useBillingSnapshot } from '@/lib/offline-billing';
import { availableProducts, type BillingData } from '@/lib/offline-billing-model';
import type { SalesPeriod, SalesReport } from '@/lib/sales-reports';
import type { SafeMarketplaceConnection, Marketplace, SyncJobStatus } from '@/lib/marketplace-sync';
import type { UdhaarLedger, UdhaarSummary } from '@/lib/udhaar';
import type { Customer, Invoice, InvoiceItem, Product, ProductVariant } from '@/db/schema';

export type MarketplaceMappingItem = {
  id: string;
  marketplace: Marketplace;
  productVariantId: string;
  externalSku: string;
  externalProductId: string | null;
  productId: string;
  productName: string;
  variantName: string;
  billmintSku: string;
  stockQty: number;
  updatedAt: string;
};

export type MarketplaceSyncJobItem = {
  id: string;
  marketplace: Marketplace;
  productVariantId: string;
  externalSku: string;
  externalProductId: string | null;
  targetQuantity: number;
  syncedQuantity: number | null;
  status: SyncJobStatus;
  triggerSource: string;
  attempts: number;
  lastError: string | null;
  lastAttemptAt: string | null;
  lastSyncedAt: string | null;
  updatedAt: string;
  productName: string;
  variantName: string;
  billmintSku: string;
};

export type MarketplaceSyncSummary = {
  pending: number;
  synced: number;
  failed: number;
};

type ProductData = Pick<Product, 'id' | 'name' | 'sku' | 'description' | 'metadata'>;
export type VariantData = Pick<ProductVariant, 'id' | 'name' | 'sku' | 'price' | 'cost' | 'metadata'>;
export type CatalogProduct = ProductData & { variants: VariantData[] };
export type CustomerData = Pick<Customer, 'id' | 'name' | 'phone'>;
export type ShopTaxProfile = { gstin: string; stateCode: string };
export type InvoiceData = Pick<Invoice, 'id' | 'invoiceNumber' | 'status' | 'subtotal' | 'taxAmount' | 'total' | 'metadata' |
  'shopGstin' | 'shopStateCode' | 'placeOfSupply'> & {
  issueDate: string;
  pendingSync?: boolean;
  pendingSyncError?: string;
  paidAmount?: number;
  balanceDue?: number;
  customer: CustomerData | null;
  items: Pick<InvoiceItem, 'id' | 'description' | 'quantity' | 'unitPrice' | 'total' | 'metadata'>[];
};

type Result<T> = { key: string; data?: T; error?: string };

function useResource<T>(path: `/api/${string}` | null, field: string, options?: { syncedId?: string; clearOnBlur?: boolean }) {
  const { owner, online } = useBillingSession();
  const { syncedId, clearOnBlur } = options ?? {};
  const key = owner && path ? `${owner}:${path}` : null;
  const [result, setResult] = useState<Result<T>>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const reload = useCallback(() => {
    setResult(undefined);
    refresh();
  }, [refresh]);

  useFocusEffect(useCallback(() => {
    if (!key || !path || !online || !owner) return;
    const controller = new AbortController();
    api<Record<string, T>>(path, {
      signal: controller.signal, headers: { 'X-BillMint-Owner': owner },
    }).then(
      (payload) => {
        if (!controller.signal.aborted) setResult({ key, data: payload[field] });
      },
      (error: Error) => {
        if (!controller.signal.aborted) setResult({ key, error: error.message });
      },
    );
    return () => {
      controller.abort();
      if (clearOnBlur) setResult(undefined);
    };
  }, [key, path, field, revision, owner, online, syncedId, clearOnBlur]));

  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(key && !current && online),
    refresh,
    reload,
  };
}

function useCachedResource<K extends 'products' | 'customers' | 'profile'>(resource: K) {
  const { owner, online, shop } = useBillingSession();
  const allowed = shop?.status === 'active' && (
    resource === 'products'
      ? (shop.permissions.canBill || shop.permissions.canInventory)
      : shop.permissions.canBill
  );
  const { data, errors, unreachable, storageError } = useBillingSnapshot(owner);
  const refresh = useCallback(() => {
    if (owner && online && allowed) void refreshBillingResource(owner, resource);
  }, [owner, online, allowed, resource]);
  useFocusEffect(refresh);
  const error = errors?.[resource] ?? storageError ?? (!online || unreachable ? 'No saved copy yet. Reconnect to load shop data.' : undefined);
  return {
    data: useMemo(() => {
      if (!allowed) return undefined;
      if (resource === 'products') {
        return (shop?.permissions.canBill ? availableProducts(data) : data.products) as BillingData[K];
      }
      return data[resource];
    }, [allowed, data, resource, shop?.permissions.canBill]),
    error: data[resource] === undefined ? error : undefined,
    loading: Boolean(owner && allowed && data[resource] === undefined && !error),
    refresh,
  };
}

export function useUdhaarCustomers() {
  const { owner } = useBillingSession();
  const { data } = useBillingSnapshot(owner);
  const pendingCount = data.pending.filter(({ invoice }) => (invoice.balanceDue ?? 0) > 0).length;
  const remote = useResource<UdhaarSummary[]>('/api/udhaar', 'customers', { syncedId: data.receipts[0]?.id });
  return { ...remote, pendingCount };
}

export function useUdhaarLedger(id: string | undefined) {
  const { owner } = useBillingSession();
  const { data } = useBillingSnapshot(owner);
  return useResource<UdhaarLedger>(id ? `/api/udhaar/${encodeURIComponent(id)}` : null, 'ledger', { syncedId: data.receipts[0]?.id });
}

export const useProducts = () => useCachedResource('products');
export const useCustomers = () => useCachedResource('customers');
export const useShopTaxProfile = () => useCachedResource('profile');
export const useShopUpiId = () => useResource<string | null>('/api/shop-payment-profile', 'upiId', { clearOnBlur: true });
export const useMarketplaceConnections = () =>
  useResource<SafeMarketplaceConnection[]>('/api/marketplaces/connections', 'connections');
export const useMarketplaceMappings = () =>
  useResource<MarketplaceMappingItem[]>('/api/marketplaces/mappings', 'mappings');
export const useMarketplaceSyncJobs = () =>
  useResource<MarketplaceSyncJobItem[]>('/api/marketplaces/sync', 'jobs');

export function useInvoices() {
  const { owner, shop } = useBillingSession();
  const canBill = Boolean(shop?.status === 'active' && shop.permissions.canBill);
  const { data } = useBillingSnapshot(owner);
  const remote = useResource<InvoiceData[]>(canBill ? '/api/invoices' : null, 'invoices', { syncedId: data.receipts[0]?.id });
  const invoices = useMemo(() => {
    if (!canBill) return [];
    const local = [...data.receipts, ...data.pending.map((bill) => bill.invoice)];
    if (!local.length) return remote.data;
    const merged = new Map(local.map((bill) => [bill.id, bill]));
    for (const invoice of remote.data ?? []) {
      if (!merged.get(invoice.id)?.pendingSync) merged.set(invoice.id, invoice);
    }
    return [...merged.values()].sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.invoiceNumber.localeCompare(a.invoiceNumber));
  }, [canBill, data, remote.data]);
  return { ...remote, data: invoices, error: invoices ? undefined : remote.error };
}

export const useSalesReport = (period: SalesPeriod, date: string) =>
  useResource<SalesReport>(`/api/reports/sales?period=${period}&date=${encodeURIComponent(date)}`, 'report');

export function useProduct(id?: string) {
  const catalog = useProducts();
  return { ...catalog, data: catalog.data?.find((product) => product.id === id) };
}

export function useInvoice(id?: string) {
  const { owner, shop } = useBillingSession();
  const canBill = Boolean(shop?.status === 'active' && shop.permissions.canBill);
  const { data } = useBillingSnapshot(owner);
  const pending = canBill ? data.pending.find((bill) => bill.invoice.id === id)?.invoice : undefined;
  const receipt = canBill ? data.receipts.find((bill) => bill.id === id) : undefined;
  const remote = useResource<InvoiceData>(canBill && id && !pending ? `/api/invoices/${encodeURIComponent(id)}` : null, 'invoice');
  return { ...remote, data: canBill ? (pending ?? remote.data ?? receipt) : undefined };
}
