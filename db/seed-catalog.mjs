// Seed a larger test catalog (products + reference photos) so scan accuracy can
// be evaluated against a realistic inventory. Each product is inserted for a
// given user (matching the /api/products POST shape: a products row plus a
// default variant row), then its reference PHOTO is embedded through Voyage
// (input_type:'document') and stored as `embedding` + `image_uri` exactly like
// updateProductEmbedding() in src/app/api/products+api.ts.
//
// Convention: put one JPEG per product at db/seed-images/<image>.jpg and list it
// in the CATALOG manifest below (image → { name, category, sizes, colors,
// cost_paise, sell_paise, qty }). Filenames in the manifest are relative to
// db/seed-images/.
//
// Usage:
//   node db/seed-catalog.mjs --user <userId>     # throttled (safe on free tier)
//   SEED_USER_ID=<userId> node db/seed-catalog.mjs
//   node db/seed-catalog.mjs --user <userId> --fast   # no throttle (paid tier)
//
// Voyage FREE TIER = 3 requests/min. By default we sleep >=21s between embeds to
// stay under that. Pass --fast only if a payment method is on the Voyage account.
//
// Idempotent-ish: a product whose name already exists for the user is SKIPPED
// (no insert, no embed). Delete the product first to re-seed it.
//
// DO NOT run without real images in db/seed-images/ and a real SEED_USER_ID.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient } from '@libsql/client';

// --- env loading (mirrors db/embed-products.mjs) ---------------------------
const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }),
);
const VOYAGE_KEY = env.VOYAGE_API_KEY || process.env.VOYAGE_API_KEY;
const MODEL = env.VOYAGE_MODEL || 'voyage-multimodal-3.5';
if (!VOYAGE_KEY) { console.error('VOYAGE_API_KEY missing in .env.local'); process.exit(1); }

// --- args ------------------------------------------------------------------
const argv = process.argv.slice(2);
const FAST = argv.includes('--fast');
const userArgIdx = argv.indexOf('--user');
const USER_ID =
  (userArgIdx >= 0 ? argv[userArgIdx + 1] : undefined) ||
  process.env.SEED_USER_ID ||
  env.SEED_USER_ID;
if (!USER_ID) {
  console.error('Missing user id. Pass --user <id> or set SEED_USER_ID.');
  process.exit(1);
}

// Free tier = 3 req/min → >=20s apart. Use 21s for headroom. --fast disables it.
const THROTTLE_MS = FAST ? 0 : 21_000;
const IMAGES_DIR = path.join('db', 'seed-images');

// --- catalog manifest ------------------------------------------------------
// filename (in db/seed-images/) → product definition. Money is integer PAISE.
// Extend this list; drop the matching JPEG in db/seed-images/.
const CATALOG = [
  { image: 'blue-tshirt.jpg',    name: 'Blue Cotton T-Shirt',   category: 'Apparel',    sizes: ['S', 'M', 'L'], colors: ['Blue'],        cost_paise: 15000, sell_paise: 29900, qty: 40 },
  { image: 'red-hoodie.jpg',     name: 'Red Pullover Hoodie',   category: 'Apparel',    sizes: ['M', 'L', 'XL'], colors: ['Red'],        cost_paise: 45000, sell_paise: 79900, qty: 25 },
  { image: 'running-shoes.jpg',  name: 'Grey Running Shoes',    category: 'Footwear',   sizes: ['7', '8', '9', '10'], colors: ['Grey'],  cost_paise: 90000, sell_paise: 149900, qty: 18 },
  { image: 'leather-wallet.jpg', name: 'Brown Leather Wallet',  category: 'Accessories', sizes: [], colors: ['Brown'],                    cost_paise: 30000, sell_paise: 59900, qty: 30 },
  { image: 'coffee-mug.jpg',     name: 'Ceramic Coffee Mug',    category: 'Home',       sizes: [], colors: ['White'],                     cost_paise: 8000,  sell_paise: 19900, qty: 60 },
  { image: 'notebook.jpg',       name: 'A5 Ruled Notebook',     category: 'Stationery', sizes: [], colors: ['Black'],                     cost_paise: 4000,  sell_paise: 9900,  qty: 100 },
  { image: 'water-bottle.jpg',   name: 'Steel Water Bottle',    category: 'Home',       sizes: ['750ml'], colors: ['Silver'],            cost_paise: 25000, sell_paise: 49900, qty: 45 },
  { image: 'sunglasses.jpg',     name: 'Black Aviator Sunglasses', category: 'Accessories', sizes: [], colors: ['Black'],                cost_paise: 20000, sell_paise: 44900, qty: 35 },
];

// --- helpers ---------------------------------------------------------------
const c = createClient({ url: env.TURSO_DATABASE_URL, authToken: env.TURSO_AUTH_TOKEN });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function mediaTypeFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg';
}

// Embed a reference photo as a catalog 'document' (photo↔photo matching).
async function embedImage(base64, mediaType) {
  const res = await fetch('https://api.voyageai.com/v1/multimodalembeddings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${VOYAGE_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      input_type: 'document',
      inputs: [{ content: [{ type: 'image_base64', image_base64: `data:${mediaType};base64,${base64}` }] }],
    }),
  });
  if (!res.ok) throw new Error(`Voyage ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  const vec = j.data?.[0]?.embedding;
  if (!vec) throw new Error('Voyage returned no embedding');
  return vec;
}

async function productExists(name) {
  const { rows } = await c.execute({
    sql: 'select 1 from products where user_id = ? and name = ? limit 1',
    args: [USER_ID, name],
  });
  return rows.length > 0;
}

// Insert a products row + a single default variant, mirroring products+api POST.
async function insertProduct(p) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await c.batch(
    [
      {
        sql: `insert into products
          (id, user_id, name, code, category, sizes, colors, qty, unit, cost_paise, sell_paise, low_stock_threshold, created_at, updated_at)
          values (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        args: [
          id, USER_ID, p.name, null, p.category ?? null,
          JSON.stringify(p.sizes ?? []), JSON.stringify(p.colors ?? []),
          p.qty ?? 0, 'pcs', p.cost_paise ?? 0, p.sell_paise ?? 0, 5, now, now,
        ],
      },
      {
        sql: 'insert into product_variants (id, product_id, size, color, qty, created_at, updated_at) values (?,?,?,?,?,?,?)',
        args: [crypto.randomUUID(), id, null, null, p.qty ?? 0, now, now],
      },
    ],
    'write',
  );
  return id;
}

// --- main ------------------------------------------------------------------
console.log(`Seeding ${CATALOG.length} product(s) for user ${USER_ID}${FAST ? ' (fast)' : ` (throttled ${THROTTLE_MS / 1000}s/embed)`}...`);
let inserted = 0, skipped = 0, failed = 0;

for (let i = 0; i < CATALOG.length; i++) {
  const p = CATALOG[i];
  let embedded = false;
  try {
    if (await productExists(p.name)) {
      console.log(`  - skip (exists): ${p.name}`);
      skipped++;
      continue;
    }
    const imgPath = path.join(IMAGES_DIR, p.image);
    if (!fs.existsSync(imgPath)) {
      console.error(`  ✗ ${p.name}: image not found at ${imgPath}`);
      failed++;
      continue;
    }
    const base64 = fs.readFileSync(imgPath).toString('base64');
    const mediaType = mediaTypeFor(p.image);

    const id = await insertProduct(p);

    // Embed the reference photo and store embedding + image_uri (matches
    // updateProductEmbedding). This is the throttled Voyage call.
    const vec = await embedImage(base64, mediaType);
    embedded = true;
    await c.execute({
      sql: 'update products set embedding = vector32(?), image_uri = ? where id = ? and user_id = ?',
      args: [`[${vec.join(',')}]`, `data:${mediaType};base64,${base64}`, id, USER_ID],
    });
    inserted++;
    console.log(`  ✓ ${p.name}  (${i + 1}/${CATALOG.length})`);
  } catch (e) {
    failed++;
    console.error(`  ✗ ${p.name}: ${e.message}`);
  }

  // Throttle ONLY after an actual Voyage call, and never after the last item.
  if (embedded && THROTTLE_MS > 0 && i < CATALOG.length - 1) {
    await sleep(THROTTLE_MS);
  }
}

console.log(`Done: ${inserted} inserted, ${skipped} skipped, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
