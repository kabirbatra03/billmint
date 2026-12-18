import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrateSqlite } from '@/db/sqlite';
import {
  EMPTY_PERMISSIONS,
  formatJoinCode,
  generateJoinCode,
  hasShopPermission,
  isJoinCode,
  normalizeJoinCode,
  permissionsForMembership,
} from './shop-access';

test('shop permission matrix and join code helpers enforce owner vs staff rules', () => {
  const owner = permissionsForMembership('owner', false, false, 'active');
  assert.deepEqual(owner, {
    canBill: true,
    canInventory: true,
    canViewReports: true,
    canManageShop: true,
    canManageMarketplaces: true,
    canDelete: true,
  });

  const billStaff = permissionsForMembership('staff', true, false, 'active');
  assert.equal(billStaff.canBill, true);
  assert.equal(billStaff.canInventory, false);
  assert.equal(billStaff.canViewReports, false);
  assert.equal(billStaff.canManageShop, false);
  assert.equal(billStaff.canManageMarketplaces, false);
  assert.equal(billStaff.canDelete, false);
  assert.equal(hasShopPermission(billStaff, 'billing'), true);
  assert.equal(hasShopPermission(billStaff, 'billing_or_inventory'), true);
  assert.equal(hasShopPermission(billStaff, 'inventory'), false);
  assert.equal(hasShopPermission(billStaff, 'owner'), false);

  const invStaff = permissionsForMembership('staff', false, true, 'active');
  assert.equal(hasShopPermission(invStaff, 'inventory'), true);
  assert.equal(hasShopPermission(invStaff, 'billing_or_inventory'), true);
  assert.equal(hasShopPermission(invStaff, 'billing'), false);
  assert.equal(hasShopPermission(invStaff, 'owner'), false);

  const revoked = permissionsForMembership('staff', true, true, 'revoked');
  assert.deepEqual(revoked, EMPTY_PERMISSIONS);

  assert.equal(normalizeJoinCode(' 482-913 '), '482913');
  assert.equal(normalizeJoinCode('482 913'), '482913');
  assert.equal(normalizeJoinCode('482 913 99'), '482913');
  assert.equal(isJoinCode('482913'), true);
  assert.equal(isJoinCode('48291'), false);
  assert.equal(formatJoinCode('482913'), '482 913');

  const generated = generateJoinCode();
  assert.equal(isJoinCode(generated), true);
});

test('multi-user shop APIs enforce join codes, shared data, staff permissions, revocation, and cross-shop isolation', async () => {
  process.env.DATABASE_URL = 'sqlite://:memory:';
  process.env.BETTER_AUTH_URL = 'http://localhost:8081';
  process.env.BETTER_AUTH_SECRET = 'local-shop-access-test-secret-12345678';
  const { db } = await import('@/db/client');
  migrateSqlite(db, './drizzle');
  const { auth } = await import('@/lib/auth-server');
  const { GET: getShopMe, PATCH: patchShopMe } = await import('@/app/api/shop/me+api');
  const { GET: listMembers } = await import('@/app/api/shop/members+api');
  const { PATCH: patchMember, DELETE: removeMember } = await import('@/app/api/shop/members/[userId]+api');
  const { POST: createInvite } = await import('@/app/api/shop/invites+api');
  const { DELETE: revokeInvite } = await import('@/app/api/shop/invites/[id]+api');
  const { POST: joinShop } = await import('@/app/api/shop/join+api');
  const { GET: getProducts, POST: createProduct } = await import('@/app/api/products+api');
  const { POST: stockSnapshot } = await import('@/app/api/products/stock-snapshot+api');
  const { PATCH: updateProduct } = await import('@/app/api/products/[id]+api');
  const { GET: getCustomers, POST: createCustomer } = await import('@/app/api/customers+api');
  const { GET: getInvoices, POST: createInvoice } = await import('@/app/api/invoices+api');
  const { GET: getUdhaar } = await import('@/app/api/udhaar+api');
  const { GET: getSalesReport } = await import('@/app/api/reports/sales+api');
  const { GET: getGstExport } = await import('@/app/api/reports/gst-export+api');
  const { PUT: putTaxProfile } = await import('@/app/api/shop-tax-profile+api');
  const { PUT: putPaymentProfile } = await import('@/app/api/shop-payment-profile+api');
  const { GET: getMarketplaces } = await import('@/app/api/marketplaces/connections+api');

  async function signUp(name: string) {
    const email = `${name.toLowerCase().replace(/\s+/g, '')}@example.com`;
    const response = await auth.api.signUpEmail({
      body: { name, email, password: 'valid-local-test-password' },
      asResponse: true,
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
    assert.ok(cookie);
    const payload = await response.json() as { user: { id: string } };
    return { cookie, userId: payload.user.id };
  }

  function req(path: string, cookie: string, method = 'GET', body?: unknown) {
    return new Request(`http://localhost:8081/api/${path}`, {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
    });
  }

  const ownerA = await signUp('Owner A');
  const billStaff = await signUp('Bill Staff');
  const invStaff = await signUp('Inv Staff');
  const ownerB = await signUp('Owner B');

  // 1. Owner A gets their own shop and can rename it
  const meA = await (await getShopMe(req('shop/me', ownerA.cookie))).json() as { shop: { shopId: string; role: string; shopName: string } };
  assert.equal(meA.shop.role, 'owner');
  assert.equal(meA.shop.shopId, ownerA.userId);

  const renameRes = await patchShopMe(req('shop/me', ownerA.cookie, 'PATCH', { name: 'Sharma Textiles' }));
  assert.equal(renameRes.status, 200);
  const renamed = await renameRes.json() as { shop: { shopName: string } };
  assert.equal(renamed.shop.shopName, 'Sharma Textiles');

  // Owner A adds a product
  const prodRes = await createProduct(req('products', ownerA.cookie, 'POST', {
    name: 'Cotton Kurti',
    sku: 'KURTI-01',
    category: 'Kurtis',
    variants: [{ name: 'M', sku: 'KURTI-01-M', price: 999, cost: 500, stockQty: 10 }],
  }));
  assert.equal(prodRes.status, 201);
  const { id: ownerProductId } = await prodRes.json() as { id: string };

  // 2. Owner A creates invites (rejects neither permission)
  const badInvite = await createInvite(req('shop/invites', ownerA.cookie, 'POST', { canBill: false, canInventory: false }));
  assert.equal(badInvite.status, 400);

  const billInviteRes = await createInvite(req('shop/invites', ownerA.cookie, 'POST', { canBill: true, canInventory: false }));
  assert.equal(billInviteRes.status, 201);
  const { invite: billInvite } = await billInviteRes.json() as { invite: { id: string; code: string } };
  assert.equal(isJoinCode(billInvite.code), true);

  const invInviteRes = await createInvite(req('shop/invites', ownerA.cookie, 'POST', { canBill: false, canInventory: true }));
  assert.equal(invInviteRes.status, 201);
  const { invite: invInvite } = await invInviteRes.json() as { invite: { id: string; code: string } };

  const revokedInviteRes = await createInvite(req('shop/invites', ownerA.cookie, 'POST', { canBill: true, canInventory: true }));
  const { invite: revokedInvite } = await revokedInviteRes.json() as { invite: { id: string; code: string } };
  assert.equal((await revokeInvite(req(`shop/invites/${revokedInvite.id}`, ownerA.cookie, 'DELETE'), { id: revokedInvite.id })).status, 200);

  // Revoked code cannot be redeemed
  const joinRevoked = await joinShop(req('shop/join', billStaff.cookie, 'POST', { code: revokedInvite.code }));
  assert.equal(joinRevoked.status, 404);

  // 3. Billing staff joins Owner A's shop
  const joinBillRes = await joinShop(req('shop/join', billStaff.cookie, 'POST', { code: billInvite.code }));
  assert.equal(joinBillRes.status, 200);
  const joinedBill = await joinBillRes.json() as { shop: { shopId: string; role: string; shopName: string; permissions: { canBill: boolean; canInventory: boolean } } };
  assert.equal(joinedBill.shop.shopId, ownerA.userId);
  assert.equal(joinedBill.shop.role, 'staff');
  assert.equal(joinedBill.shop.shopName, 'Sharma Textiles');
  assert.equal(joinedBill.shop.permissions.canBill, true);
  assert.equal(joinedBill.shop.permissions.canInventory, false);

  // Single-use invite cannot be reused
  const reuseBill = await joinShop(req('shop/join', invStaff.cookie, 'POST', { code: billInvite.code }));
  assert.equal(reuseBill.status, 404);

  // Billing staff sees Owner A's product (with wholesale cost redacted), creates a customer, and bills it!
  const billProds = await (await getProducts(req('products', billStaff.cookie))).json() as {
    products: { id: string; metadata: { costPrice?: number } | null; variants: { id: string; cost: number | null }[] }[];
  };
  assert.equal(billProds.products.length, 1);
  assert.equal(billProds.products[0].id, ownerProductId);
  assert.equal(billProds.products[0].metadata?.costPrice ?? 0, 0);
  assert.equal(billProds.products[0].variants[0].cost, 0);
  const ownerVariantId = billProds.products[0].variants[0].id;

  const custRes = await createCustomer(req('customers', billStaff.cookie, 'POST', { name: 'Riya Sharma', phone: '9876543210' }));
  assert.equal(custRes.status, 201);
  const { id: customerId } = await custRes.json() as { id: string };

  const invRes = await createInvoice(req('invoices', billStaff.cookie, 'POST', {
    customerId,
    items: [{ productId: ownerProductId, productVariantId: ownerVariantId, quantity: 2 }],
  }));
  assert.equal(invRes.status, 201);

  // Owner A sees the invoice billed by Billing staff!
  const ownerInvoices = await (await getInvoices(req('invoices', ownerA.cookie))).json() as { invoices: { id: string }[] };
  assert.equal(ownerInvoices.invoices.length, 1);

  // Billing staff can view udhaar
  assert.equal((await getUdhaar(req('udhaar', billStaff.cookie))).status, 200);

  // Billing staff is DENIED inventory writes, reports, settings, team management, and marketplaces
  assert.equal((await createProduct(req('products', billStaff.cookie, 'POST', {
    name: 'Blocked', sku: 'BLK', variants: [{ name: 'Default', sku: 'BLK', price: 100, cost: 50, stockQty: 1 }],
  }))).status, 403);
  assert.equal((await updateProduct(req(`products/${ownerProductId}`, billStaff.cookie, 'PATCH', {
    name: 'Hacked', sku: 'KURTI-01', variants: [{ id: ownerVariantId, name: 'M', sku: 'KURTI-01-M', price: 999, cost: 500, stockQty: 99 }],
  }), { id: ownerProductId })).status, 403);
  assert.equal((await getSalesReport(req('reports/sales?period=daily&date=2026-12-17', billStaff.cookie))).status, 403);
  assert.equal((await getGstExport(req('reports/gst-export?from=2026-12-01&to=2026-12-17', billStaff.cookie))).status, 403);
  assert.equal((await putTaxProfile(req('shop-tax-profile', billStaff.cookie, 'PUT', { gstin: '' }))).status, 403);
  assert.equal((await putPaymentProfile(req('shop-payment-profile', billStaff.cookie, 'PUT', { upiId: '' }))).status, 403);
  assert.equal((await patchShopMe(req('shop/me', billStaff.cookie, 'PATCH', { name: 'Hacked' }))).status, 403);
  assert.equal((await listMembers(req('shop/members', billStaff.cookie))).status, 403);
  assert.equal((await getMarketplaces(req('marketplaces/connections', billStaff.cookie))).status, 403);

  // 4. Inventory staff joins Owner A's shop
  const joinInvRes = await joinShop(req('shop/join', invStaff.cookie, 'POST', { code: invInvite.code }));
  assert.equal(joinInvRes.status, 200);

  // Inventory staff can add a product and edit stock
  const invProdRes = await createProduct(req('products', invStaff.cookie, 'POST', {
    name: 'Silk Dupatta',
    sku: 'DUP-01',
    category: 'Dupattas',
    variants: [{ name: 'Default', sku: 'DUP-01', price: 450, cost: 200, stockQty: 15 }],
  }));
  assert.equal(invProdRes.status, 201);

  // Owner A now sees 2 products!
  const ownerProds = await (await getProducts(req('products', ownerA.cookie))).json() as { products: { id: string }[] };
  assert.equal(ownerProds.products.length, 2);

  // Inventory staff is DENIED billing, customers, udhaar, reports, settings, marketplaces, and confirmed invoice lookup in stock-snapshot
  const invSnapRes = await stockSnapshot(req('products/stock-snapshot', invStaff.cookie, 'POST', {
    pendingIds: ['local-0123456789abcdefghijklmn'],
  }));
  assert.equal(invSnapRes.status, 200);
  const invSnapshot = await invSnapRes.json() as { products: unknown[]; confirmedInvoices: unknown[] };
  assert.equal(invSnapshot.confirmedInvoices.length, 0);
  assert.equal((await getCustomers(req('customers', invStaff.cookie))).status, 403);
  assert.equal((await getInvoices(req('invoices', invStaff.cookie))).status, 403);
  assert.equal((await createInvoice(req('invoices', invStaff.cookie, 'POST', {
    items: [{ description: 'Item', quantity: 1, unitPrice: 100 }],
  }))).status, 403);
  assert.equal((await getUdhaar(req('udhaar', invStaff.cookie))).status, 403);
  assert.equal((await getSalesReport(req('reports/sales?period=daily&date=2026-12-17', invStaff.cookie))).status, 403);
  assert.equal((await getMarketplaces(req('marketplaces/connections', invStaff.cookie))).status, 403);

  // 5. Cross-shop isolation: Owner B sees 0 products, 0 customers, 0 invoices, and cannot join Owner A's shop once they have data
  const ownerBProds = await (await getProducts(req('products', ownerB.cookie))).json() as { products: unknown[] };
  assert.equal(ownerBProds.products.length, 0);
  const ownerBInvoices = await (await getInvoices(req('invoices', ownerB.cookie))).json() as { invoices: unknown[] };
  assert.equal(ownerBInvoices.invoices.length, 0);

  await createProduct(req('products', ownerB.cookie, 'POST', {
    name: 'Shop B Item', sku: 'B-01', variants: [{ name: 'Default', sku: 'B-01', price: 200, cost: 100, stockQty: 5 }],
  }));
  const extraInviteRes = await createInvite(req('shop/invites', ownerA.cookie, 'POST', { canBill: true, canInventory: false }));
  const { invite: extraInvite } = await extraInviteRes.json() as { invite: { code: string } };
  const ownerBJoin = await joinShop(req('shop/join', ownerB.cookie, 'POST', { code: extraInvite.code }));
  assert.equal(ownerBJoin.status, 409);

  // 6. Owner A updates Inventory staff permissions to include Billing, then revokes Billing staff
  const promoteRes = await patchMember(
    req(`shop/members/${invStaff.userId}`, ownerA.cookie, 'PATCH', { canBill: true, canInventory: true }),
    { userId: invStaff.userId },
  );
  assert.equal(promoteRes.status, 200);
  assert.equal((await getInvoices(req('invoices', invStaff.cookie))).status, 200);

  const revokeStaffRes = await removeMember(
    req(`shop/members/${billStaff.userId}`, ownerA.cookie, 'DELETE'),
    { userId: billStaff.userId },
  );
  assert.equal(revokeStaffRes.status, 200);

  // Revoked staff is locked out of all shop routes and /api/shop/me reports status = revoked
  const revokedMe = await (await getShopMe(req('shop/me', billStaff.cookie))).json() as { shop: { status: string } };
  assert.equal(revokedMe.shop.status, 'revoked');
  assert.equal((await getProducts(req('products', billStaff.cookie))).status, 403);
  assert.equal((await getInvoices(req('invoices', billStaff.cookie))).status, 403);

  // 7. Rate limiting: max 5 failed join attempts per user per 15 minutes returns 429
  const guesser = await signUp('Guesser');
  for (let i = 0; i < 5; i += 1) {
    const failed = await joinShop(req('shop/join', guesser.cookie, 'POST', { code: `99999${i}` }));
    assert.equal(failed.status, 404);
  }
  const throttled = await joinShop(req('shop/join', guesser.cookie, 'POST', { code: extraInvite.code }));
  assert.equal(throttled.status, 429);

  // Another user is unaffected by guesser's rate limit
  const validJoiner = await signUp('Valid Joiner');
  assert.equal((await joinShop(req('shop/join', validJoiner.cookie, 'POST', { code: extraInvite.code }))).status, 200);
});
