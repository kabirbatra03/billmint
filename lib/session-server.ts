import { auth } from '@/lib/auth-server';

export async function requireUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) return Response.json({ error: 'Sign in required.' }, { status: 401 });
  const expectedOwner = request.headers.get('X-BillMint-Owner');
  if (expectedOwner && expectedOwner !== session.user.id) {
    return Response.json({ error: 'Sign back in to the shop that saved this bill.' }, { status: 403 });
  }
  return session.user;
}
