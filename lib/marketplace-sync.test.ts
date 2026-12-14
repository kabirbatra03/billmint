import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eq } from 'drizzle-orm';
import { migrateSqlite } from '@/db/sqlite';
import {
  amazonSpApiAdapter,
  buildMarketplaceStockCsv,
  executeMarketplaceSync,
  myntraPartnerApiAdapter,
  parseMarketplaceStockCsv,
  redactConnection,
  validateConnectionUpdate,
} from './marketplace-sync';
import type { MarketplaceConnection, MarketplaceSyncJob } from '@/db/schema';

test('builds and parses Amazon and Myntra stock CSV feeds with BOM and formula protection', () => {
  const amazonCsv = buildMarketplaceStockCsv('amazon', [
    {
      externalSku: 'AMZ-KURTI-L',
      externalProductId: 'B09XYZ1234',
      quantity: 14,
      productName: '=SUM(1,2) Kurti',
      variantName: 'L',
      billmintSku: 'KRT-01-L',
    },
  ]);
  assert.ok(amazonCsv.startsWith('\uFEFF'));
  assert.match(amazonCsv, /^﻿sku,quantity,product-id,product-id-type,fulfillment-channel,billmint_sku,item_name\r\n/);
  assert.match(amazonCsv, /AMZ-KURTI-L,14,B09XYZ1234,ASIN,DEFAULT,KRT-01-L,"'=SUM\(1,2\) Kurti \(L\)"/);

  const parsedAmazon = parseMarketplaceStockCsv('amazon', amazonCsv);
  assert.equal(parsedAmazon.errors.length, 0);
  assert.deepEqual(parsedAmazon.rows, [
    {
      lineNumber: 2,
      externalSku: 'AMZ-KURTI-L',
      externalProductId: 'B09XYZ1234',
      quantity: 14,
      billmintSku: 'KRT-01-L',
    },
  ]);

  const myntraCsv = buildMarketplaceStockCsv('myntra', [
    {
      externalSku: 'MYN-KURTI-L',
      externalProductId: 'STY-901',
      quantity: 9,
      productName: 'Cotton Kurti',
      variantName: 'L',
      billmintSku: 'KRT-01-L',
    },
  ]);
  assert.match(myntraCsv, /^﻿sku_code,style_id,inventory_count,size,billmint_sku,item_name\r\n/);
  const parsedMyntra = parseMarketplaceStockCsv('myntra', myntraCsv);
  assert.equal(parsedMyntra.errors.length, 0);
  assert.equal(parsedMyntra.rows[0].externalSku, 'MYN-KURTI-L');
  assert.equal(parsedMyntra.rows[0].externalProductId, 'STY-901');
  assert.equal(parsedMyntra.rows[0].quantity, 9);

  const invalid = parseMarketplaceStockCsv('amazon', 'sku,quantity\nAMZ-1,-5\n,10\n');
  assert.equal(invalid.rows.length, 0);
  assert.equal(invalid.errors.length, 2);
});

test('connection validation enforces API credentials and redaction never leaks secrets', () => {
  assert.ok(validateConnectionUpdate('amazon', { mode: 'csv', enabled: true }).value);
  assert.ok(validateConnectionUpdate('amazon', { mode: 'api', sellerId: 'S1' }).error);
  assert.ok(validateConnectionUpdate('myntra', { mode: 'api', sellerId: 'M1', credentials: { partnerKey: 'pk' } }).error);
  assert.ok(validateConnectionUpdate('amazon', { apiEndpoint: 'http://insecure.example.com' }).error);
  assert.ok(validateConnectionUpdate('amazon', { apiEndpoint: 'https://evil.example.com' }).error);
  assert.ok(validateConnectionUpdate('myntra', { apiEndpoint: 'https://169.254.169.254/latest' }).error);
  assert.ok(validateConnectionUpdate('myntra', { apiEndpoint: 'https://api.myntra.com.evil.com' }).error);
  assert.ok(validateConnectionUpdate('myntra', { apiEndpoint: 'https://api.myntra.com:8443' }).error);
  assert.ok(validateConnectionUpdate('amazon', { apiEndpoint: 'https://sandbox.sellingpartnerapi-eu.amazon.com' }).value);
  assert.ok(validateConnectionUpdate('myntra', { apiEndpoint: 'https://sandbox.myntra.com' }).value);

  const validAmazon = validateConnectionUpdate('amazon', {
    mode: 'api',
    sellerId: 'A1SELLER',
    credentials: {
      lwaClientId: 'amzn1.client.123456',
      lwaClientSecret: 'super-secret-lwa-value',
      lwaRefreshToken: 'Atzr|refresh-secret-token',
    },
  });
  assert.ok(validAmazon.value);

  const redacted = redactConnection('amazon', {
    id: 'conn-1',
    ownerId: 'u1',
    marketplace: 'amazon',
    ...validAmazon.value!,
    lastSyncedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  assert.equal(redacted.hasCredentials, true);
  assert.equal(redacted.credentialHints.hasClientSecret, true);
  assert.equal(redacted.credentialHints.hasRefreshToken, true);
  const serialized = JSON.stringify(redacted);
  assert.ok(!serialized.includes('super-secret-lwa-value'));
  assert.ok(!serialized.includes('Atzr|refresh-secret-token'));
});

test('Amazon SP-API and Myntra Partner API adapters push stock and redact secrets in errors', async () => {
  const now = new Date();
  const amazonConn: MarketplaceConnection = {
    id: 'c1',
    ownerId: 'u1',
    marketplace: 'amazon',
    mode: 'api',
    enabled: true,
    sellerId: 'A1SELLER',
    marketplaceRegionId: 'A21TJRUUN4KGV',
    apiEndpoint: 'https://sellingpartnerapi-eu.amazon.com',
    credentials: {
      lwaClientId: 'amzn1.client',
      lwaClientSecret: 'AMZ_TOP_SECRET_999',
      lwaRefreshToken: 'AMZ_REFRESH_999',
    },
    lastSyncedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  const job: MarketplaceSyncJob = {
    id: 'j1',
    ownerId: 'u1',
    marketplace: 'amazon',
    productVariantId: 'v1',
    externalSku: 'AMZ-SKU-1',
    externalProductId: 'B09TEST123',
    targetQuantity: 7,
    syncedQuantity: null,
    status: 'pending',
    triggerSource: 'checkout',
    attempts: 0,
    lastError: null,
    lastAttemptAt: null,
    lastSyncedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  const calls: { url: string; method: string }[] = [];
  const okFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, method: init?.method ?? 'GET' });
    if (url.includes('/auth/o2/token')) {
      return Response.json({ access_token: 'tok-123' });
    }
    assert.equal((init?.headers as Record<string, string>)['x-amz-access-token'], 'tok-123');
    return Response.json({ status: 'ACCEPTED' });
  };
  const amazonOk = await amazonSpApiAdapter.pushStock(amazonConn, [job], okFetch);
  assert.deepEqual(amazonOk, [{ jobId: 'j1', ok: true }]);
  assert.equal(calls.length, 2);

  const invalidAmazonFetch: typeof fetch = async (input) => {
    if (String(input).includes('/auth/o2/token')) {
      return Response.json({ access_token: 'tok-123' });
    }
    return Response.json({ status: 'INVALID', issues: [{ severity: 'ERROR', message: 'Unknown SKU' }] });
  };
  const amazonInvalid = await amazonSpApiAdapter.pushStock(amazonConn, [job], invalidAmazonFetch);
  assert.equal(amazonInvalid[0].ok, false);
  assert.match(amazonInvalid[0].error ?? '', /INVALID.*Unknown SKU/);

  const leakFetch: typeof fetch = async () =>
    new Response('Invalid secret AMZ_TOP_SECRET_999', { status: 401 });
  const amazonErr = await amazonSpApiAdapter.pushStock(amazonConn, [job], leakFetch);
  assert.equal(amazonErr[0].ok, false);
  assert.ok(!amazonErr[0].error!.includes('AMZ_TOP_SECRET_999'));

  const myntraConn: MarketplaceConnection = {
    ...amazonConn,
    id: 'c2',
    marketplace: 'myntra',
    apiEndpoint: 'https://api.myntra.com',
    credentials: { partnerKey: 'MYN_KEY', apiSecret: 'MYN_SECRET_888' },
  };
  const myntraJob: MarketplaceSyncJob = { ...job, id: 'j2', marketplace: 'myntra', externalSku: 'MYN-SKU-1' };
  const myntraFetch: typeof fetch = async (_input, init) => {
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers['X-Partner-Key'], 'MYN_KEY');
    assert.match(headers['X-Signature'], /^[0-9a-f]{64}$/);
    return Response.json({ results: [{ sku_code: 'MYN-SKU-1', status: 'ok' }] });
  };
  const myntraOk = await myntraPartnerApiAdapter.pushStock(myntraConn, [myntraJob], myntraFetch);
  assert.deepEqual(myntraOk, [{ jobId: 'j2', ok: true }]);

  const missingAckJob: MarketplaceSyncJob = { ...myntraJob, id: 'j3', externalSku: 'MYN-SKU-2' };
  const myntraPartial = await myntraPartnerApiAdapter.pushStock(myntraConn, [myntraJob, missingAckJob], myntraFetch);
  assert.deepEqual(myntraPartial[0], { jobId: 'j2', ok: true });
  assert.equal(myntraPartial[1].ok, false);
  assert.match(myntraPartial[1].error ?? '', /did not acknowledge/i);
});

test('marketplace APIs enforce merchant isolation, queue stock changes across all 4 flows, retry syncs, and handle CSV feeds', async () => {
  process.env.DATABASE_URL = 'sqlite://:memory:';
  process.env.BETTER_AUTH_URL = 'http://localhost:8081';
  process.env.BETTER_AUTH_SECRET = 'local-marketplace-test-secret-12345678';
  const { db } = await import('@/db/client');
  migrateSqlite(db, './drizzle');
  const { auth } = await import('@/lib/auth-server');
  const { productVariants } = await import('@/db/schema');
  const { POST: createProduct } = await import('@/app/api/products+api');
  const { GET: getProduct, PATCH: editProduct } = await import('@/app/api/products/[id]+api');
  const { POST: checkout } = await import('@/app/api/invoices+api');
  const { POST: importSupplierBill } = await import('@/app/api/products/supplier-bill+api');
  const { GET: getConnections, PUT: putConnection } = await import('@/app/api/marketplaces/connections+api');
  const { GET: getMappings, POST: saveMapping } = await import('@/app/api/marketplaces/mappings+api');
  const { DELETE: deleteMapping } = await import('@/app/api/marketplaces/mappings/[id]+api');
  const { GET: getSyncJobs, POST: runSync } = await import('@/app/api/marketplaces/sync+api');
  const { GET: exportCsv, POST: importCsv } = await import('@/app/api/marketplaces/csv+api');

  async function signUp(name: string) {
    const response = await auth.api.signUpEmail({
      body: { name, email: `${name}@example.com`, password: 'valid-local-test-password' },
      asResponse: true,
    });
    assert.equal(response.status, 200);
    const data = await response.json();
    const cookie = response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
    return { cookie, userId: data.user.id as string };
  }

  function req(path: string, cookie?: string, method = 'GET', body?: unknown) {
    return new Request(`http://localhost:8081/api/${path}`, {
      method,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
    });
  }

  const merchantA = await signUp('mkt-merchant-a');
  const merchantB = await signUp('mkt-merchant-b');

  // Unauthenticated access rejected
  assert.equal((await getConnections(req('marketplaces/connections'))).status, 401);
  assert.equal((await getMappings(req('marketplaces/mappings'))).status, 401);
  assert.equal((await getSyncJobs(req('marketplaces/sync'))).status, 401);

  // Create product for Merchant A
  const prodRes = await createProduct(
    req('products', merchantA.cookie, 'POST', {
      name: 'Silk Kurti',
      sku: 'SLK-01',
      costPrice: 500,
      sellingPrice: 1200,
      variants: [{ name: 'L', stockQty: 20 }],
    }),
  );
  assert.equal(prodRes.status, 201);
  const { id: productId } = await prodRes.json();
  const { product } = await (await getProduct(req(`products/${productId}`, merchantA.cookie), { id: productId })).json();
  const variantId = product.variants[0].id as string;

  // Merchant B cannot map Merchant A's variant (even if spoofing ownerId)
  const spoofMap = await saveMapping(
    req('marketplaces/mappings', merchantB.cookie, 'POST', {
      ownerId: merchantA.userId,
      marketplace: 'amazon',
      productVariantId: variantId,
      externalSku: 'STEAL-SKU',
    }),
  );
  assert.equal(spoofMap.status, 404);

  // Merchant A maps variant to both Amazon and Myntra
  const amzMapRes = await saveMapping(
    req('marketplaces/mappings', merchantA.cookie, 'POST', {
      marketplace: 'amazon',
      productVariantId: variantId,
      externalSku: 'AMZ-SLK-L',
      externalProductId: 'B09SILK001',
    }),
  );
  assert.equal(amzMapRes.status, 201);
  const { mapping: amzMapping } = await amzMapRes.json();

  const mynMapRes = await saveMapping(
    req('marketplaces/mappings', merchantA.cookie, 'POST', {
      marketplace: 'myntra',
      productVariantId: variantId,
      externalSku: 'MYN-SLK-L',
      externalProductId: 'STY-555',
    }),
  );
  assert.equal(mynMapRes.status, 201);

  // Merchant B cannot see or delete Merchant A's mappings
  const bMappings = await (await getMappings(req('marketplaces/mappings', merchantB.cookie))).json();
  assert.equal(bMappings.mappings.length, 0);
  assert.equal(
    (await deleteMapping(req(`marketplaces/mappings/${amzMapping.id}`, merchantB.cookie, 'DELETE'), { id: amzMapping.id })).status,
    404,
  );

  // Flow 1: Live checkout decrements stock (20 -> 17) and queues pending sync jobs
  const checkoutRes = await checkout(
    req('invoices', merchantA.cookie, 'POST', {
      items: [{ productId, productVariantId: variantId, quantity: 3 }],
    }),
  );
  assert.equal(checkoutRes.status, 201);
  let queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.equal(queue.summary.pending, 2);
  assert.ok(queue.jobs.every((j: { targetQuantity: number; triggerSource: string }) => j.targetQuantity === 17 && j.triggerSource === 'checkout'));

  // Flow 2: Offline invoice sync decrements stock (17 -> 15) with triggerSource='offline_invoice'
  const offlineRes = await checkout(
    req('invoices', merchantA.cookie, 'POST', {
      clientId: `local-${'b'.repeat(24)}`,
      savedAt: '2026-12-10T10:00:00.000Z',
      items: [{ productId, productVariantId: variantId, quantity: 2, unitPrice: 1200, taxRate: 5 }],
    }),
  );
  assert.equal(offlineRes.status, 201);
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.ok(queue.jobs.every((j: { targetQuantity: number; triggerSource: string }) => j.targetQuantity === 15 && j.triggerSource === 'offline_invoice'));

  // Flow 3: Stock edit changes stock (15 -> 19) with triggerSource='stock_edit'
  const editRes = await editProduct(
    req(`products/${productId}`, merchantA.cookie, 'PATCH', {
      editId: 'edit0000000000000001',
      stockChanges: [{ variantId, change: 4 }],
    }),
    { id: productId },
  );
  assert.equal(editRes.status, 200);
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.ok(queue.jobs.every((j: { targetQuantity: number; triggerSource: string }) => j.targetQuantity === 19 && j.triggerSource === 'stock_edit'));

  // Flow 4: Supplier bill import increments stock (19 -> 25) with triggerSource='supplier_bill'
  const billRes = await importSupplierBill(
    req('products/supplier-bill', merchantA.cookie, 'POST', {
      importId: 'bill0000000000000001',
      rows: [{ name: 'Silk Kurti', quantity: 6, unitCost: 500, variantId }],
    }),
  );
  assert.equal(billRes.status, 200);
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.ok(queue.jobs.every((j: { targetQuantity: number; triggerSource: string }) => j.targetQuantity === 25 && j.triggerSource === 'supplier_bill'));

  // CSV Export for Myntra marks Myntra synced while keeping Amazon pending
  const csvRes = await exportCsv(req('marketplaces/csv?marketplace=myntra&markSynced=true', merchantA.cookie));
  assert.equal(csvRes.status, 200);
  const csvPayload = await csvRes.json();
  assert.equal(csvPayload.rowCount, 1);
  assert.equal(csvPayload.markedSynced, 1);
  assert.match(csvPayload.csv, /MYN-SLK-L,STY-555,25,L,SLK-01-L,Silk Kurti/);

  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.equal(queue.summary.synced, 1);
  assert.equal(queue.summary.pending, 1);

  // Configure Amazon Direct API credentials & verify zero secret leakage
  const connRes = await putConnection(
    req('marketplaces/connections', merchantA.cookie, 'PUT', {
      marketplace: 'amazon',
      mode: 'api',
      enabled: true,
      sellerId: 'A1MERCHANT',
      credentials: {
        lwaClientId: 'amzn1.client.live',
        lwaClientSecret: 'secret-value-never-returned',
        lwaRefreshToken: 'refresh-value-never-returned',
      },
    }),
  );
  assert.equal(connRes.status, 200);
  const connText = await connRes.text();
  assert.ok(!connText.includes('secret-value-never-returned'));
  assert.ok(!connText.includes('refresh-value-never-returned'));

  // Sync execution: first attempt fails -> job marked failed; retry succeeds -> job marked synced
  let shouldFail = true;
  const flakyAdapter = {
    marketplace: 'amazon' as const,
    async pushStock(_conn: MarketplaceConnection, jobs: MarketplaceSyncJob[]) {
      return jobs.map((j) =>
        shouldFail ? { jobId: j.id, ok: false, error: 'Rate limit 429' } : { jobId: j.id, ok: true },
      );
    },
  };
  const firstRun = await executeMarketplaceSync(db, merchantA.userId, {
    marketplace: 'amazon',
    adapters: { amazon: flakyAdapter },
  });
  assert.equal(firstRun.failed, 1);
  assert.equal(firstRun.synced, 0);

  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  const failedJob = queue.jobs.find((j: { marketplace: string }) => j.marketplace === 'amazon');
  assert.equal(failedJob.status, 'failed');
  assert.equal(failedJob.lastError, 'Rate limit 429');
  assert.equal(failedJob.attempts, 1);

  shouldFail = false;
  const retryRun = await executeMarketplaceSync(db, merchantA.userId, {
    marketplace: 'amazon',
    retryFailed: true,
    adapters: { amazon: flakyAdapter },
  });
  assert.equal(retryRun.synced, 1);
  assert.equal(retryRun.failed, 0);

  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.equal(queue.summary.synced, 2);
  assert.equal(queue.summary.failed, 0);

  // CSV Import from Amazon updates Billmint stock (25 -> 11) and queues Myntra as pending!
  const importRes = await importCsv(
    req('marketplaces/csv', merchantA.cookie, 'POST', {
      marketplace: 'amazon',
      csv: 'sku,quantity,asin\nAMZ-SLK-L,11,B09SILK001\n',
    }),
  );
  assert.equal(importRes.status, 200);
  const importPayload = await importRes.json();
  assert.equal(importPayload.updated, 1);

  const updatedVariant = await db.select().from(productVariants).where(eq(productVariants.id, variantId)).get();
  assert.equal(updatedVariant?.metadata?.stockQty, 11);

  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  const amzAfterImport = queue.jobs.find((j: { marketplace: string }) => j.marketplace === 'amazon');
  const mynAfterImport = queue.jobs.find((j: { marketplace: string }) => j.marketplace === 'myntra');
  assert.equal(amzAfterImport.status, 'synced');
  assert.equal(amzAfterImport.targetQuantity, 11);
  assert.equal(mynAfterImport.status, 'pending');
  assert.equal(mynAfterImport.targetQuantity, 11);
  assert.equal(mynAfterImport.triggerSource, 'csv_import');

  // Sync Now via API endpoint reports csvPending for Myntra (CSV mode)
  const syncEndpointRes = await runSync(
    req('marketplaces/sync', merchantA.cookie, 'POST', { marketplace: 'myntra' }),
  );
  assert.equal(syncEndpointRes.status, 200);
  const syncEndpointData = await syncEndpointRes.json();
  assert.equal(syncEndpointData.csvPending, 1);

  // In-flight sync must not clobber a newer stock update queued during pushStock
  const prepEdit = await editProduct(
    req(`products/${productId}`, merchantA.cookie, 'PATCH', {
      editId: 'edit0000000000000002',
      stockChanges: [{ variantId, change: -2 }],
    }),
    { id: productId },
  );
  assert.equal(prepEdit.status, 200);
  let adapterCalled = false;
  const racingAdapter = {
    marketplace: 'amazon' as const,
    async pushStock(_conn: MarketplaceConnection, jobs: MarketplaceSyncJob[]) {
      adapterCalled = true;
      // Simulate checkout reducing stock 9 -> 6 while the HTTP push for 9 is in flight
      const raceCheckout = await checkout(
        req('invoices', merchantA.cookie, 'POST', {
          items: [{ productId, productVariantId: variantId, quantity: 3 }],
        }),
      );
      assert.equal(raceCheckout.status, 201);
      return jobs.map((j) => ({ jobId: j.id, ok: true }));
    },
  };
  await executeMarketplaceSync(db, merchantA.userId, {
    marketplace: 'amazon',
    adapters: { amazon: racingAdapter },
  });
  assert.equal(adapterCalled, true);
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  const amzAfterRace = queue.jobs.find((j: { marketplace: string }) => j.marketplace === 'amazon');
  assert.equal(amzAfterRace.status, 'pending');
  assert.equal(amzAfterRace.targetQuantity, 6);

  // Disabling a connection, changing stock, then re-enabling must rebuild pending queue with latest stock
  assert.equal(
    (await putConnection(req('marketplaces/connections', merchantA.cookie, 'PUT', { marketplace: 'myntra', enabled: false }))).status,
    200,
  );
  const disabledEdit = await editProduct(
    req(`products/${productId}`, merchantA.cookie, 'PATCH', {
      editId: 'edit0000000000000003',
      stockChanges: [{ variantId, change: -2 }],
    }),
    { id: productId },
  );
  assert.equal(disabledEdit.status, 200);
  assert.equal(
    (await putConnection(req('marketplaces/connections', merchantA.cookie, 'PUT', { marketplace: 'myntra', enabled: true }))).status,
    200,
  );
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  const mynAfterResume = queue.jobs.find((j: { marketplace: string }) => j.marketplace === 'myntra');
  assert.equal(mynAfterResume.status, 'pending');
  assert.equal(mynAfterResume.targetQuantity, 4);

  // Exporting a CSV for a Direct Seller API connection must not mark pending API sync jobs as synced
  const apiCsvRes = await exportCsv(req('marketplaces/csv?marketplace=amazon', merchantA.cookie));
  assert.equal(apiCsvRes.status, 200);
  const apiCsvPayload = await apiCsvRes.json();
  assert.equal(apiCsvPayload.rowCount, 1);
  assert.equal(apiCsvPayload.markedSynced, 0);
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  const amzAfterApiCsv = queue.jobs.find((j: { marketplace: string }) => j.marketplace === 'amazon');
  assert.equal(amzAfterApiCsv.status, 'pending');

  // Case-distinct mapped SKUs must each update their exact variant on CSV import
  const prod2Res = await createProduct(
    req('products', merchantA.cookie, 'POST', {
      name: 'Cotton Kurti',
      sku: 'CTN-02',
      costPrice: 400,
      sellingPrice: 900,
      variants: [{ name: 'M', stockQty: 20 }],
    }),
  );
  assert.equal(prod2Res.status, 201);
  const { id: product2Id } = await prod2Res.json();
  const { product: prod2 } = await (
    await getProduct(req(`products/${product2Id}`, merchantA.cookie), { id: product2Id })
  ).json();
  const variant2Id = prod2.variants[0].id as string;
  assert.equal(
    (
      await saveMapping(
        req('marketplaces/mappings', merchantA.cookie, 'POST', {
          marketplace: 'amazon',
          productVariantId: variant2Id,
          externalSku: 'amz-slk-l',
        }),
      )
    ).status,
    201,
  );
  const caseCsvRes = await importCsv(
    req('marketplaces/csv', merchantA.cookie, 'POST', {
      marketplace: 'amazon',
      csv: 'sku,quantity\nAMZ-SLK-L,8\namz-slk-l,13\n',
    }),
  );
  assert.equal(caseCsvRes.status, 200);
  const v1AfterCase = await db.select().from(productVariants).where(eq(productVariants.id, variantId)).get();
  const v2AfterCase = await db.select().from(productVariants).where(eq(productVariants.id, variant2Id)).get();
  assert.equal(v1AfterCase?.metadata?.stockQty, 8);
  assert.equal(v2AfterCase?.metadata?.stockQty, 13);

  // Duplicate CSV rows for the same SKU must keep stock transaction deltas summing to the net change
  const { stockTransactions } = await import('@/db/schema');
  const beforeTxns = await db
    .select()
    .from(stockTransactions)
    .where(eq(stockTransactions.productVariantId, variant2Id))
    .all();
  const dupCsvRes = await importCsv(
    req('marketplaces/csv', merchantA.cookie, 'POST', {
      marketplace: 'amazon',
      csv: 'sku,quantity\namz-slk-l,10\namz-slk-l,7\n',
    }),
  );
  assert.equal(dupCsvRes.status, 200);
  const afterTxns = await db
    .select()
    .from(stockTransactions)
    .where(eq(stockTransactions.productVariantId, variant2Id))
    .all();
  const addedDelta = afterTxns
    .slice(beforeTxns.length)
    .reduce((sum, entry) => sum + entry.quantity, 0);
  assert.equal(addedDelta, -6);

  // Stale mapping read before a concurrent delete must fail the batch guard instead of reviving an obsolete job
  const { buildSyncJobStatements } = await import('./marketplace-sync');
  const { runBatch } = await import('@/db/database');
  const staleStmts = await buildSyncJobStatements(
    db,
    merchantA.userId,
    [{ variantId: variant2Id, stockQty: 5 }],
    'checkout',
  );
  assert.ok(staleStmts.length >= 2);
  const allMappings = await (await getMappings(req('marketplaces/mappings', merchantA.cookie))).json();
  const variant2Mapping = allMappings.mappings.find(
    (m: { productVariantId: string; marketplace: string }) =>
      m.productVariantId === variant2Id && m.marketplace === 'amazon',
  );
  assert.ok(variant2Mapping);
  assert.equal(
    (
      await deleteMapping(req(`marketplaces/mappings/${variant2Mapping.id}`, merchantA.cookie, 'DELETE'), {
        id: variant2Mapping.id,
      })
    ).status,
    200,
  );
  await assert.rejects(() => runBatch(db, staleStmts), /malformed JSON/);
  queue = await (await getSyncJobs(req('marketplaces/sync', merchantA.cookie))).json();
  assert.equal(
    queue.jobs.some((j: { productVariantId: string }) => j.productVariantId === variant2Id),
    false,
  );
});
