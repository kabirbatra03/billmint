import { useCallback, useSyncExternalStore } from 'react';
import { api, ApiError } from '@/lib/api';
import { readBillingValue, subscribeBillingStorage, withBillingLock, writeBillingValue } from '@/lib/billing-storage';
import { acknowledgeBill, checkoutForSync, emptyBillingData, enqueueBill, reconcileStock, rejectBill, type BillingData, type PendingBill } from '@/lib/offline-billing-model';
import type { CatalogProduct, InvoiceData, ShopTaxProfile } from '@/lib/merchant-data';
import type { ShopContext } from '@/lib/shop-access';

type Snapshot = {
  data: BillingData;
  storageError?: string;
  syncError?: string;
  unreachable?: boolean;
  errors?: Partial<Record<Resource, string>>;
};

type Resource = 'products' | 'customers' | 'profile';
const resources = { products: '/api/products', customers: '/api/customers', profile: '/api/shop-tax-profile' } as const;
const emptySnapshot: Snapshot = { data: emptyBillingData };
const snapshots = new Map<string, Snapshot>();
const listeners = new Map<string, Set<() => void>>();
const syncs = new Map<string, Promise<void>>();
const fetches = new Map<string, Promise<void>>();
const signingOut = new Set<string>();
const sessionKey = 'billmint.last-session';
const storageKey = (owner: string) => `billmint.billing.${owner}`;

type CachedSession = { owner: string; expiresAt: number; shop?: ShopContext };

export function cachedBillingSession(): CachedSession | null {
  try {
    const value = readBillingValue(sessionKey);
    const session = value ? JSON.parse(value) as CachedSession : null;
    return session && session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export function cacheBillingSession(session: CachedSession | null) {
  writeBillingValue(sessionKey, session ? JSON.stringify(session) : null);
}

function readData(owner: string): BillingData {
  const raw = readBillingValue(storageKey(owner));
  if (!raw) return emptyBillingData;
  const data = JSON.parse(raw) as BillingData;
  if (!Array.isArray(data?.pending) || !Array.isArray(data.receipts) || !Number.isSafeInteger(data.stockVersion)) {
    throw new Error('Saved bills could not be read on this device. Do not clear app data.');
  }
  return data;
}

function restore(owner: string, previous = emptySnapshot): Snapshot {
  try {
    return { ...previous, data: readData(owner), storageError: undefined };
  } catch {
    return { ...previous, storageError: 'Saved bills could not be read on this device. Do not clear app data.' };
  }
}

function snapshot(owner: string) {
  const current = snapshots.get(owner);
  if (current) return current;
  const restored = restore(owner);
  snapshots.set(owner, restored);
  return restored;
}

function publish(owner: string, update: Snapshot) {
  snapshots.set(owner, update);
  listeners.get(owner)?.forEach((listener) => listener());
}

export function useBillingSnapshot(owner: string | undefined) {
  const subscribe = useCallback((listener: () => void) => {
    if (!owner) return () => {};
    const subscriptions = listeners.get(owner) ?? new Set();
    listeners.set(owner, subscriptions);
    subscriptions.add(listener);
    const unsubscribe = subscribeBillingStorage(storageKey(owner), () => {
      publish(owner, restore(owner, snapshot(owner)));
    });
    return () => {
      subscriptions.delete(listener);
      unsubscribe();
    };
  }, [owner]);
  const current = useCallback(() => owner ? snapshot(owner) : emptySnapshot, [owner]);
  return useSyncExternalStore(subscribe, current, () => emptySnapshot);
}

async function updateBilling(owner: string, change: (data: BillingData) => BillingData) {
  await withBillingLock(storageKey(owner), () => {
    const previous = readData(owner);
    const data = change(previous);
    if (data !== previous) writeBillingValue(storageKey(owner), JSON.stringify(data));
    publish(owner, { ...snapshot(owner), data, storageError: undefined });
  });
}

export async function saveLocalBill(owner: string, bill: PendingBill) {
  await updateBilling(owner, (data) => {
    if (signingOut.has(owner) || cachedBillingSession()?.owner !== owner) {
      throw new Error('Sign back in to save this bill.');
    }
    return enqueueBill(data, bill);
  });
}

export function saveCachedShopTaxProfile(owner: string, profile: ShopTaxProfile | null) {
  return updateBilling(owner, (data) => ({ ...data, profile }));
}

export async function clearBillingCache(owner: string) {
  await withBillingLock(storageKey(owner), () => {
    writeBillingValue(storageKey(owner), null);
    publish(owner, emptySnapshot);
  });
}

export async function allowBillingSignOut<T>(owner: string, signOut: () => Promise<T>) {
  signingOut.add(owner);
  try {
    return await withBillingLock(storageKey(owner), async () => {
      if (readData(owner).pending.length) {
        throw new Error('Some bills are not synced. Reconnect and let them upload before signing out.');
      }
      const result = await signOut();
      cacheBillingSession(null);
      return result;
    });
  } finally {
    signingOut.delete(owner);
  }
}

async function billingApi<T>(owner: string, path: `/api/${string}`, init?: RequestInit) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    return await api<T>(path, { ...init, signal: controller.signal, headers: { 'X-BillMint-Owner': owner } });
  } finally {
    clearTimeout(timer);
  }
}

function connectionFailed(error: unknown) {
  return error instanceof TypeError || (error instanceof Error && error.name === 'AbortError') ||
    (error instanceof ApiError && [502, 503, 504].includes(error.status));
}

export function refreshBillingResource(owner: string, resource: Resource) {
  const key = `${owner}:${resource}`;
  const existing = fetches.get(key);
  if (existing) return existing;
  const task = (async () => {
    try {
      if (resource === 'products') {
        const { stockVersion, pending } = readData(owner);
        const pendingIds = pending.map(({ invoice }) => invoice.id);
        const stock = pendingIds.length
          ? await billingApi<{ products: CatalogProduct[]; confirmedInvoices: InvoiceData[] }>(owner, '/api/products/stock-snapshot', {
              method: 'POST', body: JSON.stringify({ pendingIds }),
            })
          : { ...await billingApi<{ products: CatalogProduct[] }>(owner, resources.products), confirmedInvoices: [] };
        await updateBilling(owner, (data) => data.stockVersion === stockVersion
          ? reconcileStock(data, stock.products, stock.confirmedInvoices) : data);
      } else {
        const payload = await billingApi<Pick<BillingData, Resource>>(owner, resources[resource]);
        await updateBilling(owner, (data) => ({ ...data, [resource]: payload[resource] }));
      }
      const current = snapshot(owner);
      publish(owner, { ...current, unreachable: current.data.pending.length ? current.unreachable : false,
        errors: { ...current.errors, [resource]: undefined } });
    } catch (error) {
      const current = snapshot(owner);
      publish(owner, {
        ...current,
        unreachable: connectionFailed(error) || current.unreachable,
        errors: { ...current.errors, [resource]: error instanceof Error ? error.message : 'Could not refresh shop data.' },
      });
    }
  })().finally(() => fetches.delete(key));
  fetches.set(key, task);
  return task;
}

export function syncBilling(owner: string) {
  const existing = syncs.get(owner);
  if (existing) return existing;

  const task = (async () => {
    try {
      for (const bill of readData(owner).pending) {
        if (signingOut.has(owner) || cachedBillingSession()?.owner !== owner) return;
        let invoice: InvoiceData;
        try {
          ({ invoice } = await billingApi<{ invoice: InvoiceData }>(owner, '/api/invoices', {
            method: 'POST',
            body: JSON.stringify(checkoutForSync(bill)),
          }));
        } catch (error) {
          if (!(error instanceof ApiError) || ![400, 404, 409].includes(error.status)) throw error;
          await updateBilling(owner, (data) => rejectBill(data, bill.invoice.id, error.message));
          publish(owner, { ...snapshot(owner), unreachable: false });
          continue;
        }
        if (invoice?.id !== bill.invoice.id || !invoice.invoiceNumber?.startsWith('INV-')) {
          throw new Error('The server did not confirm this bill.');
        }
        await updateBilling(owner, (data) => acknowledgeBill(data, invoice));
        publish(owner, { ...snapshot(owner), unreachable: false });
      }
      publish(owner, { ...snapshot(owner), syncError: undefined });
    } catch (error) {
      const unreachable = connectionFailed(error);
      publish(owner, {
        ...snapshot(owner),
        unreachable,
        syncError: unreachable ? undefined : error instanceof Error ? error.message : 'Bill upload failed.',
      });
    }
  })().finally(() => syncs.delete(owner));
  syncs.set(owner, task);
  return task;
}
