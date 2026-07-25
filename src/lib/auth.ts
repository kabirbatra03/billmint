// Better Auth server instance — runs ONLY inside API routes (server side).
// Self-contained (reads process.env directly, no @/ imports) so the Better Auth
// CLI can load it for migrations. The Turso token lives here and never ships.

import { betterAuth } from 'better-auth';
import { expo } from '@better-auth/expo';
import { LibsqlDialect } from '@libsql/kysely-libsql';

const dialect = new LibsqlDialect({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});

export const auth = betterAuth({
  database: { dialect, type: 'sqlite' },
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL ?? process.env.EXPO_PUBLIC_API_URL,

  // Email + password, no verification: signup returns a session immediately.
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    autoSignIn: true,
    minPasswordLength: 8,
  },

  // Vendor profile fields ride on the user row — no separate profiles table.
  user: {
    additionalFields: {
      shop_name: { type: 'string', required: true, input: true },
      owner_name: { type: 'string', required: true, input: true },
      phone: { type: 'string', required: false, input: true },
      // Vendor's sector (see lib/business-types.ts) — seeds Add-Item defaults.
      // Optional: existing accounts have none and fall back to "General".
      business_type: { type: 'string', required: false, input: true },
      // Gates the app behind the profile-completion step. Defaults true, so
      // email signups (which collect shop/owner up front) skip it; Google
      // sign-ups are set false below and must finish the second step.
      profile_completed: { type: 'boolean', required: false, input: true, defaultValue: true },
      // Shop-wide low-stock default: the threshold a new item starts with, and
      // whether the low-stock alert shows at all. Per-item overrides live on
      // products.low_stock_threshold; these are only the shop's defaults.
      // 5 duplicates DEFAULT_LOW_STOCK_THRESHOLD in lib/format.ts — this file
      // stays import-free so the Better Auth CLI can load it.
      low_stock_threshold: { type: 'number', required: false, input: true, defaultValue: 5 },
      low_stock_alerts: { type: 'boolean', required: false, input: true, defaultValue: true },
    },
  },

  // Google OAuth. Google doesn't supply BillMint's vendor fields, and shop_name
  // is NOT NULL, so seed owner_name from the profile and shop_name with a
  // placeholder, then flag the account incomplete → the app routes it through
  // the profile-completion step where the vendor sets their real shop name.
  socialProviders: {
    google: {
      // Accept ID tokens minted by any of our platform clients (web redirect +
      // native iOS/Android pickers). Better Auth validates the token's audience
      // against this list; the first entry (web) drives the server redirect flow.
      clientId: [
        process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
        process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
        process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
      ].filter((v): v is string => !!v),
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      mapProfileToUser: (profile) => ({
        owner_name: profile.name || profile.email,
        shop_name: profile.name ? `${profile.name}'s Shop` : 'My Shop',
        profile_completed: false,
      }),
    },
  },

  plugins: [expo()],

  // Allow the app's custom scheme + Expo Go's exp:// origins during dev.
  trustedOrigins: [
    'billmintnew://',
    ...(process.env.NODE_ENV !== 'production'
      ? ['exp://', 'exp://**', 'exp://192.168.*.*:*/**']
      : []),
  ],
});
