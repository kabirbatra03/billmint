import { drizzle } from 'drizzle-orm/better-sqlite3';
import type Database from 'better-sqlite3';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import * as schema from './schema';

// Default to a local SQLite file for development.
// For Postgres, swap this file to use `drizzle-orm/node-postgres` and `pg`.
const databaseUrl = process.env.DATABASE_URL ?? 'sqlite://./billmint.db';

function createClient() {
  if (databaseUrl.startsWith('postgres')) {
    throw new Error(
      'Postgres requested but the default build uses better-sqlite3. See db/client.pg.ts for the pg variant.'
    );
  }

  const filePath = databaseUrl.replace(/^sqlite:\/\//, '').replace(/^file:/, '');
  const loadNative = createRequire(resolve('package.json'));
  const SQLite: typeof Database = loadNative('better-sqlite3');
  const sqlite = new SQLite(filePath);
  return drizzle(sqlite, { schema });
}

export const db = createClient();
