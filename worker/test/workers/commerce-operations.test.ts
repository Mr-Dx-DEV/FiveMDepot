/** Checkout with the Tebex sign-in, package copy, reconciliation, order emails, delivery and export. */
import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { sendOrderNotices } from '../../src/identity/notices';
import type { IdentityRuntime } from '../../src/identity/runtime';
import { collectAccountExport } from '../../src/lib/account-store';
import type { CommerceSessionContext } from '../../src/lib/commerce-auth';
import { caseStatements } from '../../src/lib/commerce-cases';
import { PACKAGE_MAX_AGE_MS, syncPackages } from '../../src/lib/commerce-catalogue';
import { parseCommerceConfig } from '../../src/lib/commerce-config';
import { reconcileCheckouts, reconcileOrders, reconcilePayment } from '../../src/lib/commerce-reconcile';
import { createLogger } from '../../src/lib/logger';
import { createCaptureMailer, type MockScript } from '../../src/lib/mailer';
import { createTebexClient, tebexUrl } from '../../src/lib/tebex-headless';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { basketStore, buyer, liveEnv, mockEnv, one, product, sale, stubTebex } from './support/commerce-data';
import { customer, ORIGIN, writeHeaders } from './support/commerce-fixtures';
import { count, db, migrate, testKeys } from './support/identity-fixtures';

beforeAll(async () => { await migrate(); });
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
function tebex(answers: Parameters<typeof stubTebex>[0]) {
  restore?.();
  const stub = stubTebex(answers);
  restore = stub.restore;
  return stub.calls;
}
const client = () => createTebexClient(parseCommerceConfig(liveEnv)!);
const files = (env as { FILES?: R2Bucket }).FILES!;
const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const digest = (text: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

async function request(session: CommerceSessionContext | null, method: string, path: string, body?: object, over: object = {}) {
  const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(async () => session)) });
  return app.fetch(new Request(`${ORIGIN}/api/v2${path}`, {
    method, headers: { ...await writeHeaders(), 'cf-connecting-ip': '203.0.113.20' }, ...(body ? { body: JSON.stringify(body) } : {}),
  }), { ...liveEnv, SITE_ORIGIN: ORIGIN, ...over });
}
async function json(...args: Parameters<typeof request>) {
  const res = await request(...args);
  return { status: res.status, body: await res.json<any>() };
}

describe('Checkout with the sign-in at Tebex', () => {
  type State = ReturnType<typeof basketStore>['state'];
  async function begin() {
    const userId = await buyer();
    const item = await product();
    const store = basketStore();
    store.state.prices[item.packageId] = 9.99;
    const calls = tebex(store.answers);
    const started = await json(customer(userId), 'POST', '/store/checkout', { items: [{ productSlug: item.slug }] });
    return { userId, item, store, calls, started, ref: started.body.data?.orderRef as string };
  }
  const proceed = (userId: string, ref: string) => json(customer(userId), 'POST', `/store/checkout/${ref}/continue`, {});
  const status = (ref: string) => one<{ status: string; checkout_url: string | null }>('SELECT status, checkout_url FROM checkouts WHERE order_ref = ?', ref);

  it('asks for the sign-in first, then fills the basket once and hands out the payment page', async () => {
    const { userId, item, store, calls, started, ref } = await begin();
    expect(started.status).toBe(201);
    expect(started.body.data).toEqual({ orderRef: ref, signIn: [{ name: 'FiveM', url: 'https://ident.tebex.io/login/synthetic' }] });
    expect(await status(ref)).toEqual({ status: 'open', checkout_url: null });
    // The documented request: the key as Basic password, the buyer's address, no other personal data.
    expect(calls[0]).toEqual({
      method: 'POST', path: '/api/accounts/public-token/baskets', auth: 'Basic ' + btoa('public-token:synthetic-private-key'),
      body: {
        complete_url: `${ORIGIN}/account/checkout?ref=${ref}&status=complete`, cancel_url: `${ORIGIN}/account/checkout?ref=${ref}&status=cancel`,
        complete_auto_redirect: true, custom: { order_ref: ref }, ip_address: '203.0.113.20',
      },
    });
    // Not signed in yet: the same step again, no second basket.
    expect((await proceed(userId, ref)).body.data.signIn).toHaveLength(1);
    expect((await json(customer(userId), 'POST', '/store/checkout', { items: [{ productSlug: item.slug }] })).body.data.orderRef).toBe(ref);
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);

    store.state.username = 'synthetic-player';
    expect((await proceed(userId, ref)).body.data).toEqual({ orderRef: ref, checkoutUrl: 'https://pay.tebex.io/synthetic' });
    expect((await proceed(userId, ref)).body.data.checkoutUrl).toBe('https://pay.tebex.io/synthetic');
    expect(store.state.packages).toHaveLength(1);
    expect(await status(ref)).toEqual({ status: 'redirected', checkout_url: 'https://pay.tebex.io/synthetic' });
  });

  it.each([
    ['another price', (s: State, id: string) => { s.prices[id] = 4.99; }],
    ['an extra package', (s: State) => { s.packages.push({ id: 5, in_basket: { quantity: 1, price: 1 } }); }],
    ['another quantity', (s: State, id: string) => { s.packages.push({ id: Number(id), in_basket: { quantity: 2, price: 9.99 } }); }],
    ['another reference', (s: State) => { s.custom = { order_ref: crypto.randomUUID() }; }],
    ['a payment page elsewhere', (s: State) => { s.checkout = 'https://pay.tebex.io.evil.example/'; }],
  ])('a basket with %s never reaches the buyer', async (_name, change) => {
    const { userId, item, store, ref } = await begin();
    store.state.username = 'synthetic-player';
    change(store.state, item.packageId);
    const res = await proceed(userId, ref);
    expect([409, 503]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toContain('tebex.io');
    expect((await status(ref))!.checkout_url).toBeNull();
  });

  it('stops when the price changed in between, for somebody else, after the end and when Tebex is down', async () => {
    const { userId, item, store, ref } = await begin();
    store.state.username = 'synthetic-player';
    expect((await proceed(await buyer(), ref)).status).toBe(404);
    expect((await json({ ...customer(userId), verifyWrite: async () => false }, 'POST', `/store/checkout/${ref}/continue`, {})).status).toBe(419);
    await db.prepare('UPDATE tebex_packages SET base_minor = 1500, total_minor = 1500 WHERE package_id = ?').bind(item.packageId).run();
    expect((await proceed(userId, ref)).body.error.message).toMatch(/price changed/);
    expect((await status(ref))!.status).toBe('abandoned');
    expect((await proceed(userId, ref)).status).toBe(409);

    const down = await begin();
    tebex({ 'GET /api/accounts': () => 500 });
    expect((await proceed(down.userId, down.ref)).status).toBe(503);
    expect((await status(down.ref))!.status).toBe('open');
    await db.prepare(`UPDATE checkouts SET expires_at = '2020-01-01T00:00:00.000Z' WHERE order_ref = ?`).bind(down.ref).run();
    expect((await proceed(down.userId, down.ref)).status).toBe(409);
  });

  it('accepts only https addresses on tebex.io', () => {
    for (const url of ['https://pay.tebex.io/a', 'https://tebex.io/a']) expect(tebexUrl(url)).toBe(url);
    for (const url of ['http://pay.tebex.io/', 'https://tebex.io.evil.example/', 'https://eviltebex.io/', 'https://user@pay.tebex.io/',
      'https://pay.tebex.io:8443/', 'javascript:alert(1)', null]) {
      expect(tebexUrl(url)).toBeNull();
    }
  });

  it('the mock never reaches the network and needs no sign-in', async () => {
    const calls = tebex({});
    const item = await product();
    const res = await json(customer(await buyer()), 'POST', '/store/checkout', { items: [{ productSlug: item.slug }] }, mockEnv);
    expect(res.body.data.checkoutUrl).toMatch(/^https:\/\/pay\.tebex\.io\/checkout\/mock\//);
    expect(calls).toEqual([]);
  });
});

describe('Prices and ownership for the cart', () => {
  it('answers anonymously, marks what is owned and hides what cannot be bought', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const other = await product({ minor: 1250 });
    const old = await product({ syncedAt: new Date(Date.now() - PACKAGE_MAX_AGE_MS - 1000).toISOString() });
    const path = `/store/quote?items=${s.slug},${other.slug},${old.slug},unknown-item`;
    const anonymous = (await json(null, 'GET', path)).body.data;
    expect(anonymous).toMatchObject({ signedIn: false, total: '$22.49' });
    expect(anonymous.items.map((i: any) => [i.available, i.owned])).toEqual([[true, false], [true, false], [false, false], [false, false]]);
    const mine = (await json(customer(s.userId), 'GET', path)).body.data;
    expect(mine).toMatchObject({ signedIn: true, total: '$12.50' });
    expect(mine.items[0].owned).toBe(true);
    expect((await json(null, 'GET', '/store/quote?items=')).status).toBe(422);
    expect((await json(null, 'GET', '/store/quote?items=' + Array.from({ length: 11 }, (_, i) => `p${i}`).join())).status).toBe(422);
    expect((await json(null, 'GET', path, undefined, { COMMERCE_ENABLED: undefined })).status).toBe(503);
  });
});

describe('Copy of the Tebex packages', () => {
  const pkg = (id: string, over: object = {}) =>
    ({ id: Number(id), name: 'Renamed', type: 'single', base_price: 19.99, sales_tax: 0, total_price: 19.99, currency: 'USD', ...over });

  it.each([
    ['an empty list', { data: [] }], ['a missing price', { data: [{ id: 1, name: 'x', currency: 'USD' }] }],
    ['a fraction of a cent', { data: [pkg('1', { base_price: 1.005 })] }], ['a repeated package', { data: [pkg('1'), pkg('1')] }],
  ])('changes nothing on %s', async (_name, answer) => {
    const p = await product();
    tebex({ 'GET /api/accounts/public-token/packages': () => answer });
    await expect(syncPackages(db, client(), new Date())).rejects.toThrow();
    expect(await one('SELECT active FROM tebex_packages WHERE package_id = ?', p.packageId)).toEqual({ active: 1 });
  });

  it('updates prices, stops selling what is gone and never goes back in time', async () => {
    const kept = await product();
    const gone = await product();
    const subscription = await product();
    tebex({ 'GET /api/accounts/public-token/packages': () => ({ data: [pkg(kept.packageId), pkg(subscription.packageId, { type: 'subscription' })] }) });
    const now = new Date(Date.now() + 1000);
    await syncPackages(db, client(), now);
    expect(await one('SELECT price_cents, currency FROM products WHERE id = ?', kept.productId)).toEqual({ price_cents: 1999, currency: 'USD' });
    expect(await one('SELECT name, base_minor, active FROM tebex_packages WHERE package_id = ?', kept.packageId)).toEqual({ name: 'Renamed', base_minor: 1999, active: 1 });
    for (const p of [gone, subscription]) expect(await one('SELECT active FROM tebex_packages WHERE package_id = ?', p.packageId)).toEqual({ active: 0 });
    await expect(syncPackages(db, client(), new Date(now.getTime() - 500))).rejects.toThrow('commerce_state_changed');
  });
});

describe('Reconciliation with Tebex', () => {
  const payment = (subject: object) => ({ 'GET /api/payments/': () => subject });

  it('repairs a missing payment event and a missing refund, and is safe to repeat', async () => {
    const s = await sale();
    tebex(payment(s.subject()));
    expect(await reconcilePayment(db, client(), s.tx)).toBe('updated');
    expect(await s.access()).toEqual(['active']);
    expect(await reconcilePayment(db, client(), s.tx)).toBe('unchanged');
    await s.event('payment.completed');
    expect(await count('orders', 'transaction_id = ?', s.tx)).toBe(1);
    expect(await count('email_outbox', 'user_id = ?', s.userId)).toBe(1);
    tebex(payment(s.subject({ status: { id: 2 } })));
    expect(await reconcilePayment(db, client(), s.tx)).toBe('updated');
    expect((await s.order())!.status).toBe('refunded');
    expect(await s.access()).toEqual(['revoked']);
    // The late, older webhook cannot reopen it.
    await s.event('payment.completed');
    expect(await s.access()).toEqual(['revoked']);
  });

  it('a chargeback stops access and needs a person, also when Tebex later says complete', async () => {
    const s = await sale();
    await s.event('payment.completed');
    tebex(payment(s.subject({ status: { id: 3 } })));
    await reconcilePayment(db, client(), s.tx);
    expect((await s.order())!.status).toBe('disputed');
    expect(await s.access()).toEqual(['suspended']);
    tebex(payment(s.subject()));
    expect(await reconcilePayment(db, client(), s.tx)).toBe('needs_review');
    expect(await s.access()).toEqual(['suspended']);
    expect(await count('commerce_issues', `transaction_id = ? AND status = 'open'`, s.tx)).toBeGreaterThan(0);
  });

  it('holds a mismatched payment, changes nothing for pending or unknown ones and refuses another payment', async () => {
    const s = await sale();
    const cent = { amount: '0.01', currency: 'USD' };
    tebex(payment(s.subject({ price: cent, price_paid: cent })));
    await reconcilePayment(db, client(), s.tx);
    expect((await s.order())!.status).toBe('review');
    expect(await s.access()).toEqual([]);
    const p = await sale();
    tebex(payment(p.subject({ status: { id: 19 } })));
    expect(await reconcilePayment(db, client(), p.tx)).toBe('pending');
    tebex({});
    expect(await reconcilePayment(db, client(), p.tx)).toBe('not_found');
    tebex(payment(p.subject()));
    await expect(reconcilePayment(db, client(), 'tbx-somebody-else')).rejects.toThrow('unexpected_payment');
    expect(await p.order()).toBeNull();
  });

  it('a scheduled page survives an outage and reports paid baskets without an order', async () => {
    await db.prepare(`UPDATE checkouts SET status = 'expired' WHERE status IN ('open', 'redirected')`).run();
    const paid = await sale();
    const unpaid = await sale();
    const open = await sale();
    await db.prepare(`UPDATE checkouts SET expires_at = '2026-12-01T00:00:00.000Z' WHERE id IN (?, ?)`).bind(paid.checkoutId, unpaid.checkoutId).run();
    const basket = (complete: boolean) => ({ data: { ident: 'b', complete, currency: 'USD', custom: null, packages: [], links: [] } });
    tebex({
      [`GET /api/accounts/public-token/baskets/basket-${paid.packageId}`]: () => basket(true),
      [`GET /api/accounts/public-token/baskets/basket-${unpaid.packageId}`]: () => basket(false),
    });
    const now = new Date('2026-12-02T00:00:00.000Z');
    expect(await reconcileCheckouts(db, client(), now, 10)).toEqual({ orders: 0, checkouts: 2, failed: 0 });
    expect(await reconcileCheckouts(db, client(), now, 10)).toEqual({ orders: 0, checkouts: 0, failed: 0 });
    expect(await count('commerce_issues', `kind = 'payment_missing' AND note LIKE ?`, `%${paid.orderRef}%`)).toBe(1);
    expect(await one('SELECT status FROM checkouts WHERE id = ?', unpaid.checkoutId)).toEqual({ status: 'expired' });
    expect(await one('SELECT status FROM checkouts WHERE id = ?', open.checkoutId)).toEqual({ status: 'redirected' });
    // The event arrives after all: the buyer still gets the product.
    await unpaid.event('payment.completed');
    expect(await unpaid.access()).toEqual(['active']);

    tebex({ 'GET /api/payments/': () => 500 });
    const later = new Date(Date.now() + 8 * 86_400_000);
    expect(await reconcileOrders(db, client(), later, 3)).toEqual({ orders: 3, checkouts: 0, failed: 3 });
    expect(await unpaid.access()).toEqual(['active']);
  });
});

describe('Order emails', () => {
  const log = createLogger({ level: 'error', base: {} });
  async function runtime(script?: () => MockScript, cap = 100, perAddress = cap) {
    const rule = { windowSeconds: 86_400, cap };
    const mailer = createCaptureMailer({ origin: ORIGIN, ...(script ? { script } : {}) });
    const rt = { db, keys: await testKeys(), environment: 'development', clock: () => new Date(), mailer, limits: { mail: [rule], emailTarget: [{ ...rule, cap: perAddress }] } } as unknown as IdentityRuntime;
    return { rt, mailer };
  }
  const outbox = async (userId: string) => (await db.prepare('SELECT id, template, status FROM email_outbox WHERE user_id = ? ORDER BY created_at, template')
    .bind(userId).all<{ id: string; template: string; status: string }>()).results;
  const clear = () => db.prepare(`UPDATE email_outbox SET status = 'failed' WHERE status = 'pending'`).run();

  it('sends one confirmation per order, even when two runs overlap', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed');
    const { rt, mailer } = await runtime();
    const sent = await Promise.all([sendOrderNotices(rt, log), sendOrderNotices(rt, log)]);
    expect(sent.reduce((a, b) => a + b)).toBe(1);
    const mail = mailer.drain();
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({ template: 'order-confirmation', notice: { order: (await s.order())!.id } });
    expect(mail[0]!.link).toBeUndefined();
    const [row] = await outbox(s.userId);
    expect(await one('SELECT state, class FROM mail_deliveries WHERE id = ?', row!.id)).toEqual({ state: 'accepted', class: 'routine' });
    expect(await sendOrderNotices(rt, log)).toBe(0);
  });

  it('never sends again after an unknown outcome and keeps waiting without budget', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed');
    const tight = await runtime(undefined, 1);
    const first = await sale();
    await first.event('payment.completed');
    await sendOrderNotices(tight.rt, log);
    expect((await Promise.all([s, first].map(async (x) => (await outbox(x.userId))[0]!.status))).sort()).toEqual(['pending', 'sent']);

    const { rt, mailer } = await runtime(() => 'throw');
    await sendOrderNotices(rt, log);
    expect(await count('mail_deliveries', `state = 'unknown' AND template = 'order-confirmation'`)).toBe(1);
    expect(await sendOrderNotices((await runtime()).rt, log)).toBe(0);
    expect(mailer.drain()).toEqual([]);
  });

  it('an address at its own cap waits without holding up the other buyers', async () => {
    await clear();
    const busy = await sale();
    await busy.event('payment.completed');
    const second = await sale({ userId: busy.userId });
    await second.event('payment.completed');
    const other = await sale();
    await other.event('payment.completed');
    await db.prepare(`UPDATE email_outbox SET created_at = '2026-12-01T00:00:00.000Z' WHERE user_id = ?`).bind(busy.userId).run();
    const { rt, mailer } = await runtime(undefined, 100, 1);
    expect(await sendOrderNotices(rt, log)).toBe(2);
    expect(mailer.drain()).toHaveLength(2);
    expect((await outbox(busy.userId)).map((r) => r.status).sort()).toEqual(['pending', 'sent']);
    expect((await outbox(other.userId))[0]!.status).toBe('sent');
  });

  it('drops a confirmation that is no longer true and tells about the refund instead', async () => {
    await clear();
    const s = await sale();
    for (const type of ['payment.completed', 'payment.refunded', 'payment.refunded']) await s.event(type);
    const { rt, mailer } = await runtime();
    await sendOrderNotices(rt, log);
    expect(mailer.drain().map((m) => m.template)).toEqual(['order-refunded']);
    expect((await outbox(s.userId)).map((r) => [r.template, r.status]).sort()).toEqual([['order_confirmation', 'failed'], ['order_refunded', 'sent']]);
  });

  it('writes nothing to a closed account', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed');
    await db.prepare(`UPDATE users SET status = 'suspended' WHERE id = ?`).bind(s.userId).run();
    const { rt, mailer } = await runtime();
    await sendOrderNotices(rt, log);
    expect(mailer.drain()).toEqual([]);
    expect((await outbox(s.userId))[0]!.status).toBe('failed');
  });
});

describe('Delivery of site files', () => {
  async function withFile(content = 'synthetic archive') {
    const s = await sale({ delivery: 'site_file' });
    await s.event('payment.completed');
    const key = `private/${s.productId}.zip`;
    const sha256 = await digest(content);
    await files.put(key, content, { sha256 });
    const fileId = crypto.randomUUID();
    await db.prepare(`INSERT INTO product_files (id, product_id, version, file_name, object_key, size_bytes, sha256, status, published_by, published_at)
      VALUES (?, ?, '1.0', 'pack.zip', ?, ?, ?, 'active', ?, '2026-12-16T00:00:00.000Z')`).bind(fileId, s.productId, key, content.length, hex(sha256), s.userId).run();
    const link = (session = customer(s.userId), over = {}) => json(session, 'POST', `/account/products/${s.slug}/download`, {}, over);
    const open = (url: string, userId = s.userId) => request(customer(userId), 'GET', url.replace('/api/v2', ''));
    return { ...s, key, fileId, content, link, open };
  }
  type Delivered = Awaited<ReturnType<typeof withFile>>;

  it('gives the owner of a paid order one short download and nothing that names the storage', async () => {
    const f = await withFile();
    const made = await f.link();
    expect(made.status).toBe(201);
    expect(JSON.stringify(made.body)).not.toContain('private/');
    expect(Date.parse(made.body.data.expiresAt) - Date.now()).toBeLessThanOrEqual(300_000);
    const url = made.body.data.url as string;
    expect((await f.open(url, await buyer())).status).toBe(404);
    const res = await f.open(url);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/octet-stream');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new TextEncoder().encode(f.content));
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="pack.zip"');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await f.open(url)).status).toBe(404);
    expect(await count('downloads', 'user_id = ? AND used_at IS NOT NULL', f.userId)).toBe(1);
    expect(await count('downloads', 'token_hash = ?', url.split('/').pop()!)).toBe(0);
    const library = (await json(customer(f.userId), 'GET', '/account/entitlements')).body.data[0];
    expect(library).toMatchObject({ delivery: 'site_file', download: { version: '1.0' } });
  });

  it.each([
    ['a refund', (f: Delivered) => f.event('payment.refunded')],
    ['a dispute', (f: Delivered) => f.event('payment.dispute.opened')],
    ['a withdrawn file', (f: Delivered) =>
      db.prepare(`UPDATE product_files SET status = 'withdrawn', withdrawn_at = '2026-12-17T00:00:00.000Z' WHERE id = ?`).bind(f.fileId).run()],
    ['a suspended account', (f: Delivered) => db.prepare(`UPDATE users SET status = 'suspended' WHERE id = ?`).bind(f.userId).run()],
  ])('%s stops new links and links that already exist', async (_name, change) => {
    const f = await withFile();
    const url = (await f.link()).body.data.url as string;
    await change(f);
    expect((await f.open(url)).status).toBe(404);
    expect((await f.link()).status).toBe(403);
  });

  it('refuses without access, without CSRF, with changed content, when expired and without storage', async () => {
    const f = await withFile();
    expect((await f.link(customer(await buyer()))).status).toBe(403);
    expect((await f.link({ ...customer(f.userId), verifyWrite: async () => false })).status).toBe(419);
    expect((await f.link(customer(f.userId), { FILES: undefined })).body.error.type).toBe('delivery_unavailable');
    const url = (await f.link()).body.data.url as string;
    await files.put(f.key, 'something else', { sha256: await digest('something else') });
    expect((await f.open(url)).status).toBe(503);
    expect(await count('downloads', 'user_id = ? AND used_at IS NOT NULL', f.userId)).toBe(0);
    const old = 'f'.repeat(64);
    await db.prepare(`INSERT INTO downloads (id, token_hash, user_id, entitlement_id, file_id, issued_at, expires_at)
      SELECT ?, ?, e.user_id, e.id, ?, '2026-12-16T00:00:00.000Z', '2026-12-16T00:05:00.000Z' FROM entitlements e WHERE e.user_id = ?`)
      .bind(crypto.randomUUID(), hex(await digest(old)), f.fileId, f.userId).run();
    expect((await f.open(`/api/v2/downloads/${old}`)).status).toBe(404);
  });

  it('refuses a file for a product without recorded rights', async () => {
    const p = await product();
    await expect(db.prepare(`INSERT INTO product_files (id, product_id, version, file_name, object_key, size_bytes, sha256, status, published_by, published_at)
      VALUES (?, ?, '1', 'a.zip', 'k', 1, ?, 'active', ?, '2026-12-16T00:00:00.000Z')`)
      .bind(crypto.randomUUID(), p.productId, 'a'.repeat(64), await buyer()).run()).rejects.toThrow('product_rights_required');
  });

  it('a hold closes the file at once, and a settled case opens it again only through its release', async () => {
    const f = await withFile('one');
    expect((await f.link()).status).toBe(201);
    await db.batch(caseStatements(db, { subject: `payment:${f.tx}`, transactionId: f.tx, userId: f.userId, nextAction: 'Synthetic case', source: 'check', actor: 'operator', hold: true,
      items: [{ code: 'outcome_differs', entity: 'order', entityId: f.tx, detail: '' }] }, new Date().toISOString()));
    expect((await f.link()).status).toBe(403);
    await expect(db.prepare(`UPDATE entitlements SET status = 'active' WHERE user_id = ?`).bind(f.userId).run()).rejects.toThrow('commerce_held');
    await expect(db.prepare('UPDATE commerce_holds SET released_at = created_at WHERE transaction_id = ?').bind(f.tx).run()).rejects.toThrow('commerce_held');
  });
});

describe('Export of purchases', () => {
  it('holds every order with its lines, refund request, products and checkouts, and nothing of others', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const second = await sale({ userId: s.userId });
    await second.event('payment.completed');
    await second.event('payment.refunded');
    const stranger = await sale();
    await stranger.event('payment.completed');
    const { id } = (await s.order())!;
    await db.prepare(`INSERT INTO refund_requests (id, order_id, user_id, reason) VALUES (?, ?, ?, 'Synthetic request')`).bind(crypto.randomUUID(), id, s.userId).run();
    const { purchases } = (await collectAccountExport(db, s.userId, 'none', new Date()))!;
    expect(purchases.orders.map((o) => o.status).sort()).toEqual(['paid', 'refunded']);
    expect(purchases.orders.find((o) => o.orderId === id)).toMatchObject({
      totalMinor: 999, taxMinor: 0, lines: [{ quantity: 1, paidMinor: 999 }], refundRequest: { reason: 'Synthetic request', status: 'pending' },
    });
    expect(purchases.products.map((p) => p.status).sort()).toEqual(['active', 'revoked']);
    expect(purchases.checkouts).toHaveLength(2);
    expect(JSON.stringify(purchases)).not.toContain(stranger.tx);
    expect(JSON.stringify(purchases)).not.toContain('token');
  });

  it('fails instead of leaving purchases out', async () => {
    const s = await sale();
    const broken = {
      prepare: (sql: string) => db.prepare(sql.includes('FROM entitlements') ? 'SELECT * FROM missing_table WHERE ? IS NOT NULL' : sql),
      batch: (list: D1PreparedStatement[]) => db.batch(list),
    } as unknown as D1Database;
    await expect(collectAccountExport(broken, s.userId, 'none', new Date())).rejects.toThrow();
  });
});
