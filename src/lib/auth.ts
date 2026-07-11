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
