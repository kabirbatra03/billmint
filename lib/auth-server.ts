import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { expo } from '@better-auth/expo';
import { db } from '@/db/client';
import * as schema from '@/db/schema';

const baseURL = process.env.BETTER_AUTH_URL;

export const auth = betterAuth({
  appName: 'billmint',
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL,
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: { enabled: true, autoSignIn: true },
  trustedOrigins: ['billmint://', 'http://localhost:8081', ...(baseURL ? [baseURL] : [])],
  plugins: [expo()],
  socialProviders: {},
});
