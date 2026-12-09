import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { strFromU8, unzipSync } from 'fflate';
import { buildGstExport, gstExportRange, type GstExportInvoice } from './gst-export';
import { invoiceTotals } from './money';

test('GST export validates calendar dates and uses inclusive IST dates', () => {
  const month = gstExportRange(new URLSearchParams('month=2024-02'));
  const range = gstExportRange(new URLSearchParams('from=2024-02-01&to=2024-02-29'));
  assert.equal(month?.start.toISOString(), '2024-01-31T18:30:00.000Z');
  assert.equal(month?.end.toISOString(), '2024-02-29T18:30:00.000Z');
  assert.deepEqual(month, range);
  for (const invalid of [
    'month=2024-13', 'from=2023-02-29&to=2023-03-01', 'from=2024-02-03&to=2024-02-02',
    'from=2024-02-01', 'month=2024-02&from=2024-02-01',
  ]) assert.equal(gstExportRange(new URLSearchParams(invalid)), null);
});

test('ZIP contains CSVs reconciling mixed rates, discounts, odd paise and saved tax jurisdiction', () => {
  const items = [{ hsn: '1001', taxRate: 5, total: 100 }, { hsn: '2002', taxRate: 18, total: 50.06 }];
  const local: GstExportInvoice = {
    ...invoiceTotals(items, 10),
    invoiceNumber: 'INV-0001', issueDate: '2024-01-31T18:30:00.000Z',
    shopGstin: '07ABCDE1234F1Z2', shopStateCode: '07', placeOfSupply: '07',
    customer: { name: '=SUM(1,2) "Example"\nNext line', phone: '+919876543210', email: null, gstin: null },
    items,
  };
  const inter: GstExportInvoice = {
    ...local, ...invoiceTotals(items.slice(0, 1), 0),
    invoiceNumber: 'INV-0002', placeOfSupply: '06', customer: null, items: items.slice(0, 1),
  };
  const legacy: GstExportInvoice = {
    ...local, invoiceNumber: 'INV-0003', customer: null, shopGstin: null, subtotal: 20, total: 21,
    taxAmount: 1, items: [{ hsn: '', total: 20 }],
  };
  const { filename, bytes } = buildGstExport([local, inter, legacy], gstExportRange(new URLSearchParams('month=2024-02'))!);
  assert.equal(filename, 'billmint-gst-2024-02-01_to_2024-02-29.zip');
  const files = unzipSync(bytes);
  assert.deepEqual(Object.keys(files), ['invoices.csv', 'hsn-rates.csv', 'gst-summary.csv']);
  assert.match(strFromU8(files['invoices.csv']), /INV-0001,2024-02-01,"'=SUM\(1,2\) ""Example""\nNext line",'\+919876543210/);
  assert.deepEqual(strFromU8(files['hsn-rates.csv']).trimEnd().split('\r\n').slice(1), [
    ',,20.00,0.00,0.00,0.00,1.00,1.00',
    '1001,5,190.00,2.25,2.25,5.00,0.00,9.50',
    '2002,18,45.05,4.06,4.05,0.00,0.00,8.11',
  ]);
  assert.equal(strFromU8(files['gst-summary.csv']).trimEnd().split('\r\n')[1],
    '2024-02-01,2024-02-29,3,255.05,6.31,6.30,5.00,1.00,18.61,273.66');
  const empty = unzipSync(buildGstExport([], gstExportRange(new URLSearchParams('month=2024-02'))!).bytes);
  assert.equal(strFromU8(empty['gst-summary.csv']).trimEnd().split('\r\n')[1],
    '2024-02-01,2024-02-29,0,0.00,0.00,0.00,0.00,0.00,0.00,0.00');
});

test('each GST CSV starts with a UTF-8 BOM and preserves non-ASCII customer names', () => {
  const { bytes } = buildGstExport([{
    invoiceNumber: 'INV-0001', issueDate: '2024-02-01T00:00:00.000Z',
    shopGstin: null, shopStateCode: null, placeOfSupply: null, subtotal: 0, taxAmount: 0, total: 0,
    customer: { name: 'किरण शाह', phone: null, email: null, gstin: null },
    items: [],
  }], gstExportRange(new URLSearchParams('month=2024-02'))!);
  const files = unzipSync(bytes);
  for (const name of ['invoices.csv', 'hsn-rates.csv', 'gst-summary.csv']) {
    assert.deepEqual([...files[name].subarray(0, 3)], [0xef, 0xbb, 0xbf], name);
  }
  assert.match(strFromU8(files['invoices.csv']), /INV-0001,2024-02-01,किरण शाह,/);
});

test('authenticated GST export isolates merchants and customers, and excludes cancelled/out-of-range invoices', async () => {
  process.env.DATABASE_URL = ':memory:';
  process.env.BETTER_AUTH_URL = 'http://localhost:8081';
  process.env.BETTER_AUTH_SECRET = 'test-only-billmint-gst-export-secret';
  const [{ db }, { auth }, { GET }, { customers, invoices, invoiceItems }] = await Promise.all([
    import('@/db/client'), import('@/lib/auth-server'), import('@/app/api/reports/gst-export+api'), import('@/db/schema'),
  ]);
  migrate(db, { migrationsFolder: 'drizzle' });
  async function merchant(name: string) {
    const { headers, response } = await auth.api.signUpEmail({
      body: { name, email: `${name}@example.test`, password: 'test-only-password' }, returnHeaders: true,
    });
    const cookie = headers.get('set-cookie');
    assert.ok(cookie);
    return { id: response.user.id, cookie: cookie.split(';')[0] };
  }
  const first = await merchant('first-shop');
  const second = await merchant('second-shop');
  db.insert(customers).values([
    { id: 'a-customer', ownerId: first.id, name: 'First Customer', address: { gstin: 'customer GSTIN' } },
    { id: 'b-customer', ownerId: second.id, name: 'Second Customer' },
  ]).run();
  const a = {
    ownerId: first.id, customerId: 'a-customer', issueDate: new Date('2024-01-31T18:30:00.000Z'),
    dueDate: new Date('2024-02-07'), status: 'unsent' as const,
  };
  db.insert(invoices).values([
    { ...a, id: 'before', invoiceNumber: 'INV-BEFORE', issueDate: new Date('2024-01-31T18:29:59.000Z') },
    { ...a, id: 'first', invoiceNumber: 'INV-0001' },
    { ...a, id: 'cancelled', invoiceNumber: 'INV-CANCELLED', status: 'cancelled' },
    { ...a, id: 'second', ownerId: second.id, customerId: 'b-customer', invoiceNumber: 'INV-SECOND' },
    { ...a, id: 'foreign-customer', customerId: 'b-customer', invoiceNumber: 'INV-0002', issueDate: new Date('2024-02-29T18:29:59.000Z') },
    { ...a, id: 'after', invoiceNumber: 'INV-AFTER', issueDate: new Date('2024-02-29T18:30:00.000Z') },
  ]).run();
  db.insert(invoiceItems).values([
    { id: 'z-first', invoiceId: 'first', description: 'Goods', total: 1, metadata: { hsn: '1001', taxRate: 5 } },
    { id: 'a-next', invoiceId: 'first', description: 'Other goods', total: 2, metadata: { hsn: '2002', taxRate: 18 } },
    { id: 'others', invoiceId: 'second', description: 'Private goods', total: 99, metadata: { hsn: '9000', taxRate: 18 } },
  ]).run();
  const url = 'http://localhost:8081/api/reports/gst-export?month=2024-02';
  assert.equal((await GET(new Request(url))).status, 401);
  assert.equal((await GET(new Request(url, { headers: { cookie: first.cookie, 'X-BillMint-Owner': second.id } }))).status, 403);
  assert.equal((await GET(new Request(url.replace('2024-02', '2024-99'), { headers: { cookie: first.cookie } }))).status, 400);

  const response = await GET(new Request(`${url}&ownerId=${second.id}`, { headers: { cookie: first.cookie } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = (await response.json()).invoices as GstExportInvoice[];
  assert.deepEqual(data.map((row) => row.invoiceNumber), ['INV-0001', 'INV-0002']);
  assert.equal(data[0].customer?.gstin, 'customer GSTIN');
  assert.deepEqual(data[0].items, [{ total: 1, hsn: '1001', taxRate: 5 }, { total: 2, hsn: '2002', taxRate: 18 }]);
  assert.equal(data[1].customer, null);
  assert.deepEqual(data[1].items, []);

  const secondResponse = await GET(new Request(url.replace('month=2024-02', 'from=2024-02-01&to=2024-02-01'),
    { headers: { cookie: second.cookie } }));
  assert.equal(secondResponse.status, 200);
  assert.deepEqual((await secondResponse.json()).invoices.map((row: GstExportInvoice) => row.invoiceNumber), ['INV-SECOND']);
});
