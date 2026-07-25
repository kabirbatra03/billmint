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

// Additive column migrations: `create table if not exists` won't add columns to
// tables that already exist, so ALTER them in — guarded, since SQLite errors if
// the column is already there.
async function addColumnIfMissing(table, column, ddl) {
  const info = await db.execute(`pragma table_info(${table})`);
  if (info.rows.some((r) => r.name === column)) return;
  await db.execute(`alter table ${table} add column ${ddl}`);
  console.log(`  + ${table}.${column}`);
}
await addColumnIfMissing('products', 'colors', "colors text not null default '[]'");
await addColumnIfMissing('invoice_items', 'variant_id', 'variant_id text');
await addColumnIfMissing('products', 'embedding', 'embedding F32_BLOB(1024)');
await addColumnIfMissing('products', 'image_uri', 'image_uri text');
// Flexible-inventory model: generic options/attributes replace the fixed
// size×color axes. Legacy sizes/colors + variants.size/color columns stay for
// back-compat; db/backfill-options.mjs migrates existing rows into these.
// Vendor sector on the Better Auth `user` row (a business_type additionalField).
// Added here (not via the Better Auth CLI) to keep migrations non-interactive.
await addColumnIfMissing('user', 'business_type', 'business_type text');
// Shop-wide low-stock defaults (Better Auth additionalFields on the user row):
// the threshold new items start from, and whether the alert shows at all.
await addColumnIfMissing('user', 'low_stock_threshold', 'low_stock_threshold integer');
await addColumnIfMissing('user', 'low_stock_alerts', 'low_stock_alerts integer');
await addColumnIfMissing('products', 'options', "options text not null default '[]'");
await addColumnIfMissing('product_variants', 'attributes', "attributes text not null default '{}'");
await addColumnIfMissing('product_variants', 'label', 'label text');
await addColumnIfMissing('product_variants', 'sell_paise', 'sell_paise integer');
await addColumnIfMissing('product_variants', 'cost_paise', 'cost_paise integer');

// GST: a per-product rate, added on top of the listed price at billing time.
// invoice_items snapshot the rate + their tax share so a later product edit
// can't restate an issued bill.
await addColumnIfMissing('products', 'gst_rate', 'gst_rate integer not null default 0');
await addColumnIfMissing('invoices', 'tax_paise', 'tax_paise integer not null default 0');
await addColumnIfMissing('invoice_items', 'gst_rate', 'gst_rate integer not null default 0');
await addColumnIfMissing('invoice_items', 'tax_paise', 'tax_paise integer not null default 0');

const { rows } = await db.execute(
  "select name from sqlite_master where type='table' order by name",
);
console.log('✓ app schema applied. tables:', rows.map((r) => r.name).join(', '));
