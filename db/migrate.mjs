// Applies db/schema.sql (BillMint app tables) to the Turso database.
// Run Better Auth's own migration first:  npx @better-auth/cli migrate
// Usage:  node db/migrate.mjs
import { createClient } from '@libsql/client';
import { readFileSync } from 'node:fs';

// Load server secrets from .env.local (not auto-loaded outside Expo).
const envFile = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
for (const line of envFile.split('\n')) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}

const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const sql = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
await db.executeMultiple(sql);

const { rows } = await db.execute(
  "select name from sqlite_master where type='table' order by name",
);
console.log('✓ app schema applied. tables:', rows.map((r) => r.name).join(', '));
