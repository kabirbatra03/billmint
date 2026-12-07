export function readBillingValue(key: string) {
  return globalThis.localStorage?.getItem(key) ?? null;
}

export function writeBillingValue(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
}

export async function withBillingLock<T>(key: string, action: () => T | Promise<T>): Promise<T> {
  if (navigator.locks) return await navigator.locks.request(key, async () => await action());
  return await action();
}

export function subscribeBillingStorage(key: string, listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === key) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
