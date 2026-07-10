# BillMint — Backend Setup (Phase 2)

Stack: **Supabase** (Postgres + Auth + Storage + Edge Functions), online-first,
**Phone OTP** login. The app throws a clear error on launch until the two env
vars below are set — that's expected.

## 1. Create the Supabase project (free)

1. Go to <https://supabase.com> → sign in → **New project**.
2. Pick a name (e.g. `billmint`), a strong DB password, and region
   **`ap-south-1` (Mumbai)** — closest to Indian vendors.
3. Wait ~2 min for it to provision.

## 2. Add the app credentials

1. In the dashboard: **Project Settings → API Keys**.
2. Copy the **Project URL** and the **publishable** key (`sb_publishable_...`).
   Prefer this over the legacy `anon` key — it can be rotated/revoked
   independently without invalidating active sessions. Both work, but
   publishable is the current recommendation for new projects.
3. In the repo, copy `.env.example` → **`.env.local`** and paste them:
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   `.env.local` is git-ignored. The publishable key is safe on-device **because
   RLS gates every table** — never commit or ship the **secret** key
   (`sb_secret_...`); it bypasses RLS and belongs only in Edge Functions.
4. Restart Expo: `npx expo start --clear`.

## 3. Run the schema migration

**Dashboard → SQL Editor → New query**, paste the contents of
`supabase/migrations/0001_init_auth_profiles.sql`, and **Run**.
This creates the `profiles` table, RLS policies, and the trigger that
auto-creates a profile from the shop/owner name entered at signup.

> Later you can switch to the Supabase CLI (`supabase db push`) to apply
> migrations automatically instead of pasting SQL.

## 4. Email + password login (dev — ₹0, no SMTP, no templates)

The app uses **email + password** for login — chosen because Supabase's built-in
mailer *locks* email templates behind custom SMTP (the OTP-code approach needs
SMTP), whereas password login needs no email at all. Phone OTP is the production
plan; see "Switching to phone auth" below.

1. **Authentication → Sign In / Providers → Email → Enable** (on by default).
2. **Turn OFF "Confirm email"** (same Email provider settings). This is the key
   step: with it off, signup creates the account and logs in **immediately** —
   no confirmation email, nothing to click. (Leave it on and new users can't
   sign in until they confirm via an emailed link.)

That's it — no SMTP, no template editing, no SMS.

> For production you'd re-enable email confirmation (or move to phone OTP) and
> add your own SMTP under **Project Settings → Auth → SMTP** if you keep email.

### Switching to phone auth (later, for production)
To move to phone OTP: in `login.tsx` / `signup.tsx`, swap
`signInWithPassword` / `signUp` for `signInWithOtp({ phone })`, re-add a code
screen (`verifyOtp({ phone, token, type: 'sms' })`), and swap the email/password
fields for a phone field. Then wire an SMS provider — **MSG91** for cheap India
rates (~₹0.10–0.25/SMS, needs DLT registration) or **Twilio** to start
(~₹3–4/SMS, easy). Google sign-in is another free option (needs Google Cloud
OAuth client IDs + a dev build).

## 5. Verify the loop

1. `npx expo start --clear`, open on the sim/device.
2. Signup → enter shop / owner / email / password → you land on the tabs
   immediately. Check the `profiles` table has a new row with your shop name.
3. Settings → **Sign Out** → back to onboarding → Sign in with the same
   email + password.
3. Settings → **Sign Out** → returns to onboarding.

## What's wired in the app

| Piece | File |
|---|---|
| Supabase client (AsyncStorage session, auto-refresh) | `src/lib/supabase.ts` |
| Auth session context | `src/providers/auth-provider.tsx` |
| React Query provider | `src/providers/query-provider.tsx` |
| Route protection (authed vs onboarding) | `src/app/_layout.tsx` |
| Phone OTP screens | `src/app/(onboarding)/login.tsx`, `signup.tsx`, `verify.tsx` |
| Profile query hook (example) | `src/hooks/use-profile.ts` |
| Schema + RLS + trigger | `supabase/migrations/0001_init_auth_profiles.sql` |
| Inventory/billing schema + RPC | `supabase/migrations/0002_*.sql`, `0003_*.sql` |
| Data CRUD hooks | `src/hooks/use-products.ts`, `use-customers.ts`, `use-invoices.ts` |
| AI parse Edge Function (Claude proxy) | `supabase/functions/ai-parse/index.ts` |
| AI parse client hooks | `src/hooks/use-ai-parse.ts` |

## 6. AI Edge Function (natural-language inventory / billing)

The `ai-parse` function turns vendor text ("add 24 floral kurti S M L cost 1000
sell 1750", or "2 kurti L aur 1 banarasi saree") into structured JSON via Claude.
**The Claude API key lives only in Supabase — never in the app.**

You need the Supabase CLI for this part:
```
brew install supabase/tap/supabase
supabase login
supabase link --project-ref YOUR-PROJECT-REF
```

Then set secrets and deploy:
```
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
# optional: cheaper model for this high-volume, simple extraction
# supabase secrets set AI_MODEL=claude-haiku-4-5
supabase functions deploy ai-parse
```

**Model & cost:** the function defaults to `claude-opus-4-8`. Parsing a short
line is a simple extraction task, so **Haiku (`claude-haiku-4-5`) or Sonnet
(`claude-sonnet-5`) will be much cheaper per call** with little quality loss —
set `AI_MODEL` to switch, no redeploy of app code needed. Get an Anthropic key
at <https://console.anthropic.com>. Pin the `npm:@anthropic-ai/sdk` version in
`index.ts` to whatever the first deploy resolves (Deno prints it).

Test it:
```
supabase functions invoke ai-parse --no-verify-jwt \
  --body '{"mode":"inventory_item","text":"add 24 floral kurti S M L cost 1000 sell 1750"}'
```
(In the app the JWT is sent automatically; `--no-verify-jwt` is only for this CLI probe.)
