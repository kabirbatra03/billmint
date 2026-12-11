import Database from 'better-sqlite3';
import { openSqlite } from './sqlite';

const databaseUrl = process.env.DATABASE_URL ?? 'sqlite://./billmint.db';

function createClient() {
  if (databaseUrl.startsWith('postgres')) {
    throw new Error(
      'Postgres requested but the default build uses better-sqlite3. See db/client.pg.ts for the pg variant.'
    );
  }

  const filePath = databaseUrl.replace(/^sqlite:\/\//, '').replace(/^file:/, '');
  return openSqlite(new Database(filePath));
}

// The Cloudflare Worker build swaps this module for db/client.d1.ts (see wrangler.toml).
export const db = createClient();
