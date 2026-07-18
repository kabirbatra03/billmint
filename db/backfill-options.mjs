// One-time backfill for the flexible-inventory model.
// Converts the legacy clothing-only columns into the new generic shape:
//   products.sizes / products.colors  ->  products.options  [{name,values[]}]
//   product_variants.size / .color    ->  product_variants.attributes {Name:Value}
//                                          + product_variants.label ("L · Red")
// The legacy columns are left untouched. Idempotent: only migrates products
// whose `options` is still empty, and only fills variant attributes still '{}'.
// Run AFTER db/migrate.mjs (which adds the new columns).
// Usage:  node db/backfill-options.mjs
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

const isEmptyAttrs = (s) => s == null || s === '' || s === '{}';

// Distinct values in insertion order (drops null/empty).
function distinct(values) {
  const seen = new Set();
  const out = [];
  for (const v of values) {
    if (v == null || v === '') continue;
    const s = String(v);
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

// Attributes/label for one variant from its legacy size/color, in option order.
function variantFromLegacy(size, color) {
  const attributes = {};
  if (size != null && size !== '') attributes.Size = String(size);
  if (color != null && color !== '') attributes.Color = String(color);
  const label = Object.values(attributes).join(' · ') || null;
  return { attributes, label };
}

const { rows: products } = await db.execute('select id from products');

let migratedProducts = 0;
let migratedVariants = 0;
let skipped = 0;

for (const p of products) {
  const { rows: variants } = await db.execute({
    sql: 'select id, attributes, size, color from product_variants where product_id = ?',
    args: [p.id],
  });

  // If any variant is already in the new model, this product was migrated (or
  // created by the new UI) — never clobber it. Keeps the script re-runnable.
  if (variants.some((v) => !isEmptyAttrs(v.attributes))) {
    skipped += 1;
    continue;
  }

  // Derive options from the VARIANT rows (the source of truth for stock), not
  // from products.sizes/colors — so options and variants can't disagree. A
  // product whose only variant carries no size/color is genuinely simple and
  // ends up with options '[]', even if legacy sizes/colors were declared.
  const sizes = distinct(variants.map((v) => v.size));
  const colors = distinct(variants.map((v) => v.color));
  const options = [];
  if (sizes.length > 0) options.push({ name: 'Size', values: sizes });
  if (colors.length > 0) options.push({ name: 'Color', values: colors });

  await db.execute({
    sql: 'update products set options = ? where id = ?',
    args: [JSON.stringify(options), p.id],
  });
  if (options.length > 0) migratedProducts += 1;
  else skipped += 1; // simple product

  // Backfill each variant's attributes/label from its legacy size/color.
  for (const v of variants) {
    const hasLegacy = (v.size != null && v.size !== '') || (v.color != null && v.color !== '');
    if (!hasLegacy) continue; // simple variant, leave attributes '{}'
    const { attributes, label } = variantFromLegacy(v.size, v.color);
    await db.execute({
      sql: 'update product_variants set attributes = ?, label = ? where id = ?',
      args: [JSON.stringify(attributes), label, v.id],
    });
    migratedVariants += 1;
  }
}

console.log(
  `✓ backfill complete. products migrated: ${migratedProducts}, variants migrated: ${migratedVariants}, products skipped (simple/already-done): ${skipped}`,
);
