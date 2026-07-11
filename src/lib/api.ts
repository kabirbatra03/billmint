// Authenticated client → API-route fetch helper. Attaches the Better Auth
// session cookie manually (per the Expo integration guide) so the server routes
// can resolve the vendor. Throws Error(message) on non-2xx.

import { authClient } from '@/lib/auth-client';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8081';

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const cookie = authClient.getCookie();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(init.headers ?? {}),
    },
    // Cookies are sent explicitly via the header above.
    credentials: 'omit',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  // 204 No Content
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}
