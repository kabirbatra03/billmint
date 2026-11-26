import { drizzle } from 'drizzle-orm/better-sqlite3';
import Database from 'better-sqlite3';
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
  const sqlite = new Database(filePath);
  return drizzle(sqlite, { schema });
}

export const db = createClient();
