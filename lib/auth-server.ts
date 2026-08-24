import { betterAuth } from 'better-auth';
import { expo } from '@better-auth/expo';

const databaseUrl = process.env.DATABASE_URL ?? './billmint.db';
const sqlitePath = databaseUrl.replace(/^sqlite:\/\//, '').replace(/^file:/, '');

export const auth = betterAuth({
  appName: 'billmint',
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  database: {
    // BetterAuth manages its own tables (user, account, session, verification).
    // In production, switch this to a Postgres connection string and use the
    // Drizzle adapter if you want to share the schema with your app tables.
    provider: 'sqlite',
    url: sqlitePath,
  },
  plugins: [expo()],
  socialProviders: {},
});
