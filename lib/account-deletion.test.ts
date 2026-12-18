import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eq } from 'drizzle-orm';
import { insertRows, runBatch } from '@/db/database';
import { migrateSqlite } from '@/db/sqlite';
import {
  account,
  customers,
  invoiceItems,
  invoices,
  marketplaceConnections,
  marketplaceSkuMappings,
  marketplaceSyncJobs,
  productPhotos,
  products,
  productVariants,
  session,
  shopInvites,
  shopJoinAttempts,
  shopMembers,
  shopPaymentProfiles,
  shops,
  shopTaxProfiles,
  stockTransactions,
  udhaarRepayments,
  user,
} from '@/db/schema';
import { isDeleteConfirmationValid } from './account-deletion';

test('delete confirmation helper validates explicit DELETE input', () => {
  assert.equal(isDeleteConfirmationValid('DELETE'), true);
  assert.equal(isDeleteConfirmationValid('  delete  '), true);
  assert.equal(isDeleteConfirmationValid('Delete'), true);
  assert.equal(isDeleteConfirmationValid(''), false);
  assert.equal(isDeleteConfirmationValid('DEL'), false);
  assert.equal(isDeleteConfirmationValid('DELETE!'), false);
  assert.equal(isDeleteConfirmationValid(null), false);
  assert.equal(isDeleteConfirmationValid(undefined), false);
  assert.equal(isDeleteConfirmationValid(123), false);
});

test('account deletion API enforces role-aware staff vs owner deletion, D1 chunking (>100 rows), and cross-shop isolation', async () => {
  process.env.DATABASE_URL = 'sqlite://:memory:';
  process.env.BETTER_AUTH_URL = 'http://localhost:8081';
  process.env.BETTER_AUTH_SECRET = 'local-account-deletion-test-secret-1234';
  const { db } = await import('@/db/client');
  migrateSqlite(db, './drizzle');
  const { auth } = await import('@/lib/auth-server');
  const { POST: deleteAccount } = await import('@/app/api/account/delete+api');
  const { GET: getShopMe } = await import('@/app/api/shop/me+api');
  const { POST: createInvite } = await import('@/app/api/shop/invites+api');
  const { POST: joinShop } = await import('@/app/api/shop/join+api');
  const { DELETE: removeMember } = await import('@/app/api/shop/members/[userId]+api');
  const { GET: getProducts, POST: createProduct } = await import('@/app/api/products+api');
  const { POST: createCustomer } = await import('@/app/api/customers+api');
  const { POST: createInvoice } = await import('@/app/api/invoices+api');
  const { POST: recordRepayment } = await import('@/app/api/udhaar/[id]+api');
  const { PUT: putTaxProfile } = await import('@/app/api/shop-tax-profile+api');
  const { PUT: putPaymentProfile } = await import('@/app/api/shop-payment-profile+api');

  async function signUp(name: string) {
    const email = `${name.toLowerCase().replace(/\s+/g, '')}@example.com`;
    const response = await auth.api.signUpEmail({
      body: { name, email, password: 'valid-local-test-password' },
      asResponse: true,
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
    assert.ok(cookie);
    const payload = await response.json() as { user: { id: string; email: string } };
    return { cookie, userId: payload.user.id, email: payload.user.email };
  }

  function req(path: string, cookie?: string, method = 'GET', body?: unknown, extraHeaders?: Record<string, string>) {
    return new Request(`http://localhost:8081/api/${path}`, {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(cookie ? { Cookie: cookie } : {}),
        ...(extraHeaders ?? {}),
      },
    });
  }

  const ownerA = await signUp('Delete Owner A');
  const staffActive = await signUp('Delete Staff Active');
  const staffRevoked = await signUp('Delete Staff Revoked');
  const staffSurvivor = await signUp('Delete Staff Survivor');
  const ownerB = await signUp('Delete Owner B');

  // 1. Unauthenticated and invalid confirmation checks
  const unauthRes = await deleteAccount(req('account/delete', undefined, 'POST', { confirmation: 'DELETE' }));
  assert.equal(unauthRes.status, 401);

  const badConfirmRes = await deleteAccount(req('account/delete', ownerA.cookie, 'POST', { confirmation: 'NOPE' }));
  assert.equal(badConfirmRes.status, 400);

  const wrongOwnerHeader = await deleteAccount(
    req('account/delete', ownerA.cookie, 'POST', { confirmation: 'DELETE' }, { 'X-BillMint-Owner': ownerB.userId }),
  );
  assert.equal(wrongOwnerHeader.status, 403);

  // 2. Populate Owner A's shop with full merchant-scoped data
  assert.equal((await getShopMe(req('shop/me', ownerA.cookie))).status, 200);
  assert.equal((await putTaxProfile(req('shop-tax-profile', ownerA.cookie, 'PUT', { gstin: '27AAPFU0939F1ZV' }))).status, 200);
  assert.equal((await putPaymentProfile(req('shop-payment-profile', ownerA.cookie, 'PUT', { upiId: 'ownera@upi' }))).status, 200);

  const prodARes = await createProduct(req('products', ownerA.cookie, 'POST', {
    name: 'Silk Saree',
    sku: 'SAREE-A1',
    category: 'Sarees',
    sellingPrice: 1500,
    costPrice: 900,
    variants: [{ name: 'Free', stockQty: 15 }],
  }));
  assert.equal(prodARes.status, 201);
  const { id: prodAId } = await prodARes.json() as { id: string };
  const variantA = await db.select().from(productVariants).where(eq(productVariants.productId, prodAId)).get();
  assert.ok(variantA);

  await db.insert(productPhotos).values({
    productId: prodAId,
    jpeg: 'ZmFrZS1qcGVn',
    fingerprint: 'fp-a1',
  }).run();

  const custARes = await createCustomer(req('customers', ownerA.cookie, 'POST', { name: 'Ramesh', phone: '9876543210' }));
  assert.equal(custARes.status, 201);
  const custA = await custARes.json() as { id: string };

  const invARes = await createInvoice(req('invoices', ownerA.cookie, 'POST', {
    customerId: custA.id,
    paidAmount: 500,
    items: [{ productId: prodAId, productVariantId: variantA.id, quantity: 1 }],
  }));
  assert.equal(invARes.status, 201, JSON.stringify(await invARes.clone().json()));

  const repayARes = await recordRepayment(req(`udhaar/${custA.id}`, ownerA.cookie, 'POST', { amount: 200 }), { id: custA.id });
  assert.equal(repayARes.status, 201);

  // Add marketplace connection, SKU mapping, sync job for Owner A
  const now = new Date();
  await runBatch(db, [
    db.insert(marketplaceConnections).values({
      id: 'mkt-conn-a',
      ownerId: ownerA.userId,
      marketplace: 'amazon',
      mode: 'csv',
      enabled: true,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(marketplaceSkuMappings).values({
      id: 'mkt-map-a',
      ownerId: ownerA.userId,
      marketplace: 'amazon',
      productVariantId: variantA.id,
      externalSku: 'AMZ-SAREE-A1',
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(marketplaceSyncJobs).values({
      id: 'mkt-job-a',
      ownerId: ownerA.userId,
      marketplace: 'amazon',
      productVariantId: variantA.id,
      externalSku: 'AMZ-SAREE-A1',
      targetQuantity: 14,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    }),
  ]);

  // Add 3 staff members to Owner A's shop
  for (const staff of [staffActive, staffRevoked, staffSurvivor]) {
    const invRes = await createInvite(req('shop/invites', ownerA.cookie, 'POST', { canBill: true, canInventory: true }));
    assert.equal(invRes.status, 201);
    const { invite } = await invRes.json() as { invite: { code: string } };
    const joinRes = await joinShop(req('shop/join', staff.cookie, 'POST', { code: invite.code }));
    assert.equal(joinRes.status, 200);
  }

  // Revoke staffRevoked
  const revokeRes = await removeMember(
    req(`shop/members/${staffRevoked.userId}`, ownerA.cookie, 'DELETE'),
    { userId: staffRevoked.userId },
  );
  assert.equal(revokeRes.status, 200);

  // 3. Populate Owner B's shop (cross-shop isolation check)
  assert.equal((await getShopMe(req('shop/me', ownerB.cookie))).status, 200);
  const prodBRes = await createProduct(req('products', ownerB.cookie, 'POST', {
    name: 'Denim Jeans',
    sku: 'JEANS-B1',
    category: 'Jeans',
    sellingPrice: 1200,
    costPrice: 700,
    variants: [{ name: '32', stockQty: 8 }],
  }));
  assert.equal(prodBRes.status, 201);
  const { id: prodBId } = await prodBRes.json() as { id: string };
  const variantB = await db.select().from(productVariants).where(eq(productVariants.productId, prodBId)).get();
  assert.ok(variantB);

  const custBRes = await createCustomer(req('customers', ownerB.cookie, 'POST', { name: 'Suresh', phone: '9123456789' }));
  assert.equal(custBRes.status, 201);
  const custB = await custBRes.json() as { id: string };

  const invBRes = await createInvoice(req('invoices', ownerB.cookie, 'POST', {
    customerId: custB.id,
    paidAmount: 200,
    items: [{ productId: prodBId, productVariantId: variantB.id, description: 'Denim Jeans', quantity: 1, unitPrice: 1200 }],
  }));
  assert.equal(invBRes.status, 201);

  // 4. Active staff deletes their own account -> shop and data stay intact
  const delStaffRes = await deleteAccount(req('account/delete', staffActive.cookie, 'POST', { confirmation: 'DELETE' }));
  assert.equal(delStaffRes.status, 200);
  assert.deepEqual(await delStaffRes.json(), { deleted: true, role: 'staff', shopDeleted: false });

  assert.equal(await db.select().from(user).where(eq(user.id, staffActive.userId)).get(), undefined);
  assert.equal((await db.select().from(session).where(eq(session.userId, staffActive.userId)).all()).length, 0);
  assert.equal((await db.select().from(account).where(eq(account.userId, staffActive.userId)).all()).length, 0);
  assert.equal((await db.select().from(shopMembers).where(eq(shopMembers.userId, staffActive.userId)).all()).length, 0);
  assert.equal((await getShopMe(req('shop/me', staffActive.cookie))).status, 401);

  // Owner A's shop & data are untouched
  assert.ok(await db.select().from(shops).where(eq(shops.id, ownerA.userId)).get());
  assert.equal((await db.select().from(products).where(eq(products.ownerId, ownerA.userId)).all()).length, 1);
  assert.equal((await db.select().from(invoices).where(eq(invoices.ownerId, ownerA.userId)).all()).length, 1);
  assert.equal((await db.select().from(udhaarRepayments).where(eq(udhaarRepayments.ownerId, ownerA.userId)).all()).length, 1);

  // 5. Revoked staff deletes their own account -> shop and data still intact
  const delRevokedRes = await deleteAccount(req('account/delete', staffRevoked.cookie, 'POST', { confirmation: 'delete' }));
  assert.equal(delRevokedRes.status, 200);
  assert.deepEqual(await delRevokedRes.json(), { deleted: true, role: 'staff', shopDeleted: false });
  assert.equal(await db.select().from(user).where(eq(user.id, staffRevoked.userId)).get(), undefined);
  assert.ok(await db.select().from(shops).where(eq(shops.id, ownerA.userId)).get());

  // 6. Seed > 100 extra products, variants, photos, invoices, and invoice items for Owner A
  //    to prove D1 <= 100 bound-parameter chunking works cleanly
  const extraProducts = Array.from({ length: 115 }, (_, i) => ({
    id: `bulk-prod-${i}`,
    ownerId: ownerA.userId,
    name: `Bulk Item ${i}`,
    sku: `BULK-${i}`,
  }));
  const extraVariants = extraProducts.map((p, i) => ({
    id: `bulk-var-${i}`,
    productId: p.id,
    name: 'M',
    sku: `BULK-${i}-M`,
    price: 100,
    cost: 50,
  }));
  const extraPhotos = extraProducts.map((p, i) => ({
    productId: p.id,
    jpeg: 'ZmFrZQ==',
    fingerprint: `fp-bulk-${i}`,
  }));
  const extraInvoices = Array.from({ length: 105 }, (_, i) => ({
    id: `bulk-inv-${i}`,
    ownerId: ownerA.userId,
    customerId: custA.id,
    invoiceNumber: `INV-BULK-${i}`,
    status: 'paid' as const,
    issueDate: now,
    dueDate: now,
    subtotal: 100,
    total: 100,
    paidAmount: 100,
    balanceDue: 0,
  }));
  const extraInvoiceItems = extraInvoices.map((inv, i) => ({
    id: `bulk-item-${i}`,
    invoiceId: inv.id,
    productId: extraProducts[i].id,
    productVariantId: extraVariants[i].id,
    description: `Bulk Item ${i}`,
    quantity: 1,
    unitPrice: 100,
    total: 100,
  }));

  await runBatch(db, [
    ...insertRows(db, products, extraProducts),
    ...insertRows(db, productVariants, extraVariants),
    ...insertRows(db, productPhotos, extraPhotos),
    ...insertRows(db, invoices, extraInvoices),
    ...insertRows(db, invoiceItems, extraInvoiceItems),
  ]);

  // 7. Owner A deletes their account -> shop + all merchant data + owner user/sessions deleted
  const delOwnerARes = await deleteAccount(req('account/delete', ownerA.cookie, 'POST', { confirmation: 'DELETE' }));
  assert.equal(delOwnerARes.status, 200);
  assert.deepEqual(await delOwnerARes.json(), { deleted: true, role: 'owner', shopDeleted: true });

  // Verify Owner A user, auth, shop, and all merchant-scoped tables are empty for Owner A
  assert.equal(await db.select().from(user).where(eq(user.id, ownerA.userId)).get(), undefined);
  assert.equal((await db.select().from(session).where(eq(session.userId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(account).where(eq(account.userId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(shops).where(eq(shops.id, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(shopMembers).where(eq(shopMembers.shopId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(shopInvites).where(eq(shopInvites.shopId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(shopJoinAttempts).where(eq(shopJoinAttempts.userId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(shopTaxProfiles).where(eq(shopTaxProfiles.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(shopPaymentProfiles).where(eq(shopPaymentProfiles.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(products).where(eq(products.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(productVariants).where(eq(productVariants.productId, prodAId)).all()).length, 0);
  assert.equal((await db.select().from(productPhotos).where(eq(productPhotos.productId, prodAId)).all()).length, 0);
  assert.equal((await db.select().from(stockTransactions).where(eq(stockTransactions.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(customers).where(eq(customers.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(invoices).where(eq(invoices.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(udhaarRepayments).where(eq(udhaarRepayments.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(marketplaceConnections).where(eq(marketplaceConnections.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(marketplaceSkuMappings).where(eq(marketplaceSkuMappings.ownerId, ownerA.userId)).all()).length, 0);
  assert.equal((await db.select().from(marketplaceSyncJobs).where(eq(marketplaceSyncJobs.ownerId, ownerA.userId)).all()).length, 0);

  // Verify no leftover bulk rows
  assert.equal((await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, 'bulk-inv-0')).all()).length, 0);
  assert.equal((await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, 'bulk-inv-104')).all()).length, 0);
  assert.equal((await db.select().from(productPhotos).where(eq(productPhotos.productId, 'bulk-prod-114')).all()).length, 0);

  // Owner A's old session cookie is rejected
  assert.equal((await getShopMe(req('shop/me', ownerA.cookie))).status, 401);
  assert.equal((await getProducts(req('products', ownerA.cookie))).status, 401);

  // Surviving staff member's user account is preserved, membership in deleted shop is gone
  assert.ok(await db.select().from(user).where(eq(user.id, staffSurvivor.userId)).get());
  assert.equal((await db.select().from(shopMembers).where(eq(shopMembers.userId, staffSurvivor.userId)).all()).length, 0);

  // 8. Cross-shop safety: Owner B's shop & data are completely intact
  assert.ok(await db.select().from(user).where(eq(user.id, ownerB.userId)).get());
  assert.ok(await db.select().from(shops).where(eq(shops.id, ownerB.userId)).get());
  assert.equal((await db.select().from(products).where(eq(products.ownerId, ownerB.userId)).all()).length, 1);
  assert.equal((await db.select().from(customers).where(eq(customers.ownerId, ownerB.userId)).all()).length, 1);
  assert.equal((await db.select().from(invoices).where(eq(invoices.ownerId, ownerB.userId)).all()).length, 1);
  const ownerBProductsRes = await getProducts(req('products', ownerB.cookie));
  assert.equal(ownerBProductsRes.status, 200);
  const ownerBProducts = await ownerBProductsRes.json() as { products: { id: string }[] };
  assert.equal(ownerBProducts.products.length, 1);
  assert.equal(ownerBProducts.products[0].id, prodBId);
});
