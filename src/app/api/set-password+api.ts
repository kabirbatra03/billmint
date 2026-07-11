// POST /api/set-password — lets a signed-in vendor (e.g. one who joined via
// Google and has no password yet) set an email+password credential, so they can
// also log in the classic way. Requires an active session; setPassword resolves
// the user from the same session cookie forwarded in the request headers.
import { auth } from '@/lib/auth';
import { withUser } from '@/lib/server-auth';

export async function POST(request: Request) {
  return withUser(request, async () => {
    const { password } = (await request.json().catch(() => ({}))) as { password?: string };
    if (!password || password.length < 8) {
      return Response.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    }
    await auth.api.setPassword({ body: { newPassword: password }, headers: request.headers });
    return Response.json({ ok: true });
  });
}
