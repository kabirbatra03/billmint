import { defineConfig } from 'drizzle-kit';

const databaseUrl = process.env.DATABASE_URL ?? 'sqlite://./billmint.db';
const isPostgres = databaseUrl.startsWith('postgres');

export default defineConfig({
  dialect: isPostgres ? 'postgresql' : 'sqlite',
  schema: './db/schema.ts',
  out: './drizzle',
  dbCredentials: isPostgres
    ? { url: databaseUrl }
    : { url: databaseUrl.replace(/^sqlite:\/\//, '').replace(/^file:/, '') },
});
