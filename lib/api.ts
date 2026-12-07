import { Platform } from 'react-native';
import { authClient, nativeApiOrigin } from '@/lib/auth';

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: `/api/${string}`, options: RequestInit = {}): Promise<T> {
  const web = Platform.OS === 'web';
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!web) {
    const cookie = authClient.getCookie();
    if (cookie) headers.set('Cookie', cookie);
  }
  const response = await fetch(web ? path : `${nativeApiOrigin.replace(/\/$/, '')}${path}`, {
    ...options,
    headers,
    credentials: web ? 'include' : 'omit',
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(typeof payload?.error === 'string' ? payload.error : `Request failed (${response.status}).`, response.status);
  }
  if (payload === null) throw new Error('The server returned an invalid response.');
  return payload as T;
}
