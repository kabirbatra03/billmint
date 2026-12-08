import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { encode } from 'jpeg-js';
import { photoMatchCartLine } from './catalog';
import { fingerprintPixels, isFingerprint, rankPhotoMatches } from './product-vision';

function itemPhoto(rgb: readonly number[], background = 220, brightness = 0) {
  const width = 50, height = 50;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inside = x >= 10 && x < 40 && y >= 10 && y < 40;
      const pixel = inside ? rgb.map((channel) => channel + brightness) : [background, background, background];
      data.set([...pixel, 255], (y * width + x) * 4);
    }
  }
  return {
    jpeg: Buffer.from(encode({ width, height, data }).data).toString('base64'),
    fingerprint: fingerprintPixels(data, width, height),
  };
}

test('photo billing uses the live price without ignoring stock reserved in the local billing catalog', () => {
  const matched = {
    id: 'item', name: 'Red item', sku: 'RED', description: null, metadata: {},
    variants: [{ id: 'red-default', name: 'Default', sku: 'RED-D', price: 150, cost: 25, metadata: { stockQty: 4 } }],
  };
  const [current] = matched.variants;
  const cached = { ...current, price: 100, metadata: { stockQty: 1 } };
  const line = photoMatchCartLine(matched, current, [], cached);
  assert.ok(line);
  assert.equal(line.unitPrice, 150);
  assert.equal(photoMatchCartLine(matched, current, [{ ...line, id: 'cart-line', total: 150 }], cached), null);
});

test('photo ranking favors a close item with a new background and rejects a different color', () => {
  const saved = itemPhoto([210, 35, 35]);
  const query = itemPhoto([210, 35, 35], 165, 12);
  const similar = itemPhoto([180, 75, 35]);
  const different = itemPhoto([25, 60, 200], 165);
  assert.ok(isFingerprint(saved.fingerprint));
  assert.deepEqual(rankPhotoMatches(query.fingerprint, [similar, different, saved]), [saved, similar]);
  assert.deepEqual(rankPhotoMatches(query.fingerprint, Array(8).fill(saved)), Array(5).fill(saved));
  assert.deepEqual(rankPhotoMatches('not a fingerprint', [saved]), []);
});

test('the match and photo endpoints isolate merchants and preserve a photo saved with a new product', async () => {
  process.env.DATABASE_URL = 'sqlite://:memory:';
  process.env.BETTER_AUTH_URL = 'http://localhost:8081';
  process.env.BETTER_AUTH_SECRET = 'local-product-vision-test-secret-only-123456789';
  const { db } = await import('@/db/client');
  migrate(db, { migrationsFolder: './drizzle' });
  const { auth } = await import('@/lib/auth-server');
  const { POST: create } = await import('@/app/api/products+api');
  const { POST: match } = await import('@/app/api/products/match+api');
  const { GET: getPhoto, PUT: putPhoto } = await import('@/app/api/products/[id]/photo+api');

  async function signIn(name: string) {
    const response = await auth.api.signUpEmail({
      body: { name, email: `${name}@example.com`, password: 'valid-local-test-password' },
      asResponse: true,
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.getSetCookie().map((setCookie) => setCookie.split(';')[0]).join('; ');
    assert.ok(cookie);
    return cookie;
  }

  function request(path: string, cookie?: string, body?: unknown, method = 'POST') {
    return new Request(`http://localhost:8081/api/products${path}`, {
      method, body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    });
  }

  const merchant = await signIn('merchant');
  const otherMerchant = await signIn('other-merchant');
  const photo = itemPhoto([210, 35, 35]);
  const product = { name: 'Red item', sku: 'RED', variants: [{ name: 'Default', stockQty: 2 }] };
  const invalid = await create(request('', merchant, { ...product, photo: { ...photo, jpeg: 'invalid' } }));
  assert.equal(invalid.status, 400);
  const created = await create(request('', merchant, { ...product, photo }));
  assert.equal(created.status, 201);
  const { id } = await created.json();
  const otherProduct = await create(request('', otherMerchant, { ...product, name: 'Other shop item' }));
  assert.equal(otherProduct.status, 201);
  const { id: otherId } = await otherProduct.json();
  const attach = await putPhoto(request(`/${otherId}/photo`, otherMerchant, { photo }, 'PUT'), { id: otherId });
  assert.equal(attach.status, 200);

  const query = { fingerprint: photo.fingerprint };
  assert.equal((await match(request('/match', undefined, query))).status, 401);
  assert.equal((await match(request('/match', merchant, { fingerprint: [] }))).status, 400);
  const found = await match(request('/match', merchant, query));
  assert.equal(found.status, 200);
  assert.deepEqual(await found.json(), { matches: [{ id, name: 'Red item', sku: 'RED', jpeg: photo.jpeg }] });
  const otherFound = await match(request('/match', otherMerchant, query));
  assert.equal(otherFound.status, 200);
  assert.deepEqual(await otherFound.json(), {
    matches: [{ id: otherId, name: 'Other shop item', sku: 'RED', jpeg: photo.jpeg }],
  });
  const noMatch = await match(request('/match', merchant, { fingerprint: itemPhoto([25, 60, 200]).fingerprint }));
  assert.deepEqual(await noMatch.json(), { matches: [] });

  const saved = await getPhoto(request(`/${id}/photo`, merchant, undefined, 'GET'), { id });
  assert.deepEqual(await saved.json(), { jpeg: photo.jpeg });
  const forbiddenRead = await getPhoto(request(`/${id}/photo`, otherMerchant, undefined, 'GET'), { id });
  const forbiddenWrite = await putPhoto(request(`/${id}/photo`, otherMerchant, { photo }, 'PUT'), { id });
  assert.equal(forbiddenRead.status, 404);
  assert.equal(forbiddenWrite.status, 404);
});
