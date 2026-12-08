import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { parsePaymentAmount, reminderMessage, reminderPhone, reminderUrl } from './udhaar';

test('reminders include the customer, exact due amount and shop details in free device links', () => {
  const customer = { id: 'customer', name: 'Anita & Co.', phone: '(98765) 43210' };
  const message = reminderMessage(customer, 1290.25, { name: 'Mint Shop', gstin: '27AAPFU0939F1ZV' });
  assert.match(message, /Anita & Co\..*₹1,290\.25.*Mint Shop \(GSTIN: 27AAPFU0939F1ZV\)/);
  const digits = reminderPhone(customer.phone)!;
  assert.equal(digits, '919876543210');
  assert.equal(reminderPhone('09876543210'), '919876543210');
  assert.equal(reminderPhone('+91 98765 43210'), '919876543210');
  assert.equal(reminderPhone('+44 7700-900123'), '447700900123');
  assert.equal(reminderPhone(''), undefined);
  assert.equal(reminderPhone('98765?body=other'), undefined);
  const whatsapp = new URL(reminderUrl('whatsapp', digits, message));
  assert.equal(whatsapp.origin + whatsapp.pathname, 'https://wa.me/919876543210');
  assert.equal(whatsapp.searchParams.get('text'), message);
  const sms = 'sms:+919876543210';
  assert.equal(reminderUrl('sms', digits, message), `${sms}?body=${encodeURIComponent(message)}`);
  assert.equal(reminderUrl('sms', digits, message, true), `${sms}&body=${encodeURIComponent(message)}`);
  assert.equal(parsePaymentAmount(' 120.25 '), 120.25);
  for (const invalid of ['', '10.001', '1e2', '-10', '1.2.3']) assert.equal(parsePaymentAmount(invalid), undefined);
});

test('udhaar APIs isolate checkout, balances and repayments while applying payments to oldest invoices first', async () => {
  process.env.DATABASE_URL = 'sqlite://:memory:';
  process.env.BETTER_AUTH_URL = 'http://localhost:8081';
  process.env.BETTER_AUTH_SECRET = 'local-udhaar-test-secret-only-12345678';
  const { db } = await import('@/db/client');
  migrate(db, { migrationsFolder: './drizzle' });
  const { auth } = await import('@/lib/auth-server');
  const { POST: addCustomer } = await import('@/app/api/customers+api');
  const { POST: checkout } = await import('@/app/api/invoices+api');
  const { GET: invoice } = await import('@/app/api/invoices/[id]+api');
  const { GET: list } = await import('@/app/api/udhaar+api');
  const { GET: detail, POST: repay } = await import('@/app/api/udhaar/[id]+api');

  async function signIn(name: string) {
    const response = await auth.api.signUpEmail({
      body: { name, email: `${name}@example.com`, password: 'valid-local-test-password' },
      asResponse: true,
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
    assert.ok(cookie);
    return cookie;
  }

  function request(path: string, cookie?: string, body?: unknown) {
    return new Request(`http://localhost:8081/api/${path}`, {
      method: body === undefined ? 'GET' : 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    });
  }
  const first = await signIn('merchant-one');
  const second = await signIn('merchant-two');
  const makeCustomer = async (cookie: string, name: string) => {
    const response = await addCustomer(request('customers', cookie, { name }));
    assert.equal(response.status, 201);
    return (await response.json()).id as string;
  };
  const id = await makeCustomer(first, 'Anita');
  const otherId = await makeCustomer(second, 'Arjun');
  const charge = (cookie: string, customerId: string | null, unitPrice: number, paidAmount?: number, saved?: object) =>
    checkout(request('invoices', cookie, {
      customerId, paidAmount, items: [{ description: 'Tea', unitPrice, quantity: 1 }], ...saved,
    }));
  const read = (cookie: string, customerId = id) => detail(request(`udhaar/${customerId}`, cookie), { id: customerId });
  const pay = (cookie: string, amount: number, customerId = id) =>
    repay(request(`udhaar/${customerId}`, cookie, { amount }), { id: customerId });
  const balanceRows = async (cookie: string) => {
    const response = await list(request('udhaar', cookie));
    assert.equal(response.status, 200);
    return (await response.json()).customers;
  };
  const readInvoice = (cookie: string, id: string) => invoice(request(`invoices/${id}`, cookie), { id });

  assert.equal((await list(request('udhaar'))).status, 401);
  assert.equal((await charge(first, null, 100, 0)).status, 400);
  assert.equal((await charge(first, id, 100, 101)).status, 400);
  assert.equal((await charge(first, id, 100, 0.001)).status, 400);
  assert.equal((await charge(second, id, 100, 0)).status, 404);
  const paid = await charge(first, null, 20.05);
  assert.equal(paid.status, 201);
  const { invoice: paidInvoice } = await (await readInvoice(first, (await paid.json()).id)).json();
  assert.equal(paidInvoice.paidAmount, 20.05);
  assert.equal(paidInvoice.balanceDue, 0);
  assert.equal(paidInvoice.metadata.paidAtCheckout, 20.05);

  const saved = { clientId: `local-${'a'.repeat(24)}`, savedAt: '2024-01-01T10:00:00.000Z' };
  const created = await charge(first, id, 129.99, 0, saved);
  assert.equal(created.status, 201);
  assert.equal((await charge(first, id, 129.99, 0, saved)).status, 200);
  const partial = await charge(first, id, 100.05, 50.02);
  assert.equal(partial.status, 201);
  const { id: partialId } = await partial.json();
  assert.equal((await charge(second, otherId, 23, 0)).status, 201);
  assert.deepEqual(await balanceRows(first), [{ id, name: 'Anita', phone: null, balanceDue: 180.02 }]);
  assert.deepEqual(await balanceRows(second), [{ id: otherId, name: 'Arjun', phone: null, balanceDue: 23 }]);
  assert.equal((await read(second)).status, 404);
  assert.equal((await pay(second, 30)).status, 404);
  assert.equal((await readInvoice(second, partialId)).status, 404);
  assert.equal((await pay(first, 180.03)).status, 409);
  assert.equal((await pay(first, 0)).status, 400);
  const initial = (await (await read(first)).json()).ledger;
  assert.equal(initial.balanceDue, 180.02);
  assert.equal(initial.shop.name, 'merchant-one');
  assert.deepEqual(initial.invoices.map((row: { id: string }) => row.id), [saved.clientId, partialId]);
  assert.deepEqual(initial.repayments, []);

  const payment = await pay(first, 140.02);
  assert.equal(payment.status, 201);
  assert.equal((await payment.json()).balanceDue, 40);
  const { ledger } = await (await read(first)).json();
  assert.equal(ledger.balanceDue, 40);
  assert.equal(ledger.invoices.length, 1);
  assert.equal(ledger.invoices[0].id, partialId);
  assert.equal(ledger.invoices[0].paidAmount, 60.05);
  assert.equal(ledger.repayments[0].amount, 140.02);
  const { invoice: cleared } = await (await readInvoice(first, saved.clientId)).json();
  assert.equal(cleared.paidAmount, 129.99);
  assert.equal(cleared.balanceDue, 0);
  assert.equal(cleared.metadata.paidAtCheckout, 0);

  assert.equal((await pay(first, 40)).status, 201);
  assert.deepEqual(await balanceRows(first), [{ id, name: 'Anita', phone: null, balanceDue: 0 }]);
  const settled = (await (await read(first)).json()).ledger;
  assert.deepEqual(settled.invoices, []);
  assert.equal(settled.repayments.length, 2);
  assert.equal((await (await read(second, otherId)).json()).ledger.balanceDue, 23);
  assert.equal((await read(second)).status, 404);
});
