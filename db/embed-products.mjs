// Backfill Voyage scan embeddings for products that don't have one yet.
// Run once after setting VOYAGE_API_KEY (and after node db/migrate.mjs):
//   node db/embed-products.mjs
// Idempotent — only touches products where embedding is null.
import fs from 'fs';
import { createClient } from '@libsql/client';

const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
);
const VOYAGE_KEY = env.VOYAGE_API_KEY || process.env.VOYAGE_API_KEY;
const MODEL = env.VOYAGE_MODEL || 'voyage-multimodal-3.5';
if (!VOYAGE_KEY) { console.error('VOYAGE_API_KEY missing in .env.local'); process.exit(1); }

const c = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });

// Keep in sync with productEmbeddingText() in src/lib/embeddings.ts.
function productText(name, category, sizes, colors) {
  const parts = [String(name).trim()];
  if (category) parts.push(`Category: ${category}`);
  if (sizes.length) parts.push(`Sizes: ${sizes.join(', ')}`);
  if (colors.length) parts.push(`Colours: ${colors.join(', ')}`);
  return parts.join('. ') + '.';
}

async function embed(text) {
  const res = await fetch('https://api.voyageai.com/v1/multimodalembeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${VOYAGE_KEY}` },
    body: JSON.stringify({ model: MODEL, input_type: 'document', inputs: [{ content: [{ type: 'text', text }] }] }),
  });
  if (!res.ok) throw new Error(`Voyage ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  return j.data[0].embedding;
}

const { rows } = await c.execute('select id, name, category, sizes, colors from products where embedding is null');
console.log(`Embedding ${rows.length} product(s)...`);
let done = 0;
for (const r of rows) {
  const sizes = r.sizes ? JSON.parse(r.sizes) : [];
  const colors = r.colors ? JSON.parse(r.colors) : [];
  try {
    const vec = await embed(productText(r.name, r.category, sizes, colors));
    await c.execute({ sql: 'update products set embedding = vector32(?) where id = ?', args: [`[${vec.join(',')}]`, r.id] });
    done++;
    console.log(`  ✓ ${r.name}`);
  } catch (e) {
    console.error(`  ✗ ${r.name}: ${e.message}`);
  }
}
console.log(`Done: ${done}/${rows.length} embedded.`);
