// Server-side helper for data API routes: resolve the signed-in vendor from the
// Better Auth session cookie, or throw a 401 Response. Every data route scopes
// its queries to the returned userId (this replaces Supabase RLS).

import { auth } from '@/lib/auth';

export async function requireUser(request: Request): Promise<{ userId: string }> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) {
    throw Response.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return { userId: session.user.id };
}

/** Wrap a route body so a thrown Response (e.g. 401) becomes the response. */
export async function withUser(
  request: Request,
  fn: (userId: string) => Promise<Response>,
): Promise<Response> {
  try {
    const { userId } = await requireUser(request);
    return await fn(userId);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[api] error', err);
    return Response.json({ error: (err as Error)?.message ?? 'Internal error' }, { status: 500 });
  }
}
