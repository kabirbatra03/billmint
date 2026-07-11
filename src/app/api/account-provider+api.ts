// POST /api/account-provider — given an email, reports whether the account is
// social-only (has an OAuth provider but no password). The login screen uses
// this after a failed password sign-in to show "You signed up with Google"
// instead of a misleading "wrong password". Public by design; it only reveals a
// provider hint (mild account-enumeration tradeoff we accept for the UX win).
import { db } from '@/lib/db';

export async function POST(request: Request) {
  const { email } = (await request.json().catch(() => ({}))) as { email?: string };
  if (!email) return Response.json({ socialOnly: false, google: false });

  const res = await db.execute({
    sql: `select a.providerId as p
          from account a join user u on u.id = a.userId
          where lower(u.email) = lower(?)`,
    args: [email.trim()],
  });

  const providers = res.rows.map((r) => String(r.p));
  const hasCredential = providers.includes('credential');
  const socialOnly = providers.length > 0 && !hasCredential;
  return Response.json({ socialOnly, google: socialOnly && providers.includes('google') });
}
