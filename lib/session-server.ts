import { auth } from '@/lib/auth-server';

export async function requireUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user ?? Response.json({ error: 'Sign in required.' }, { status: 401 });
}
