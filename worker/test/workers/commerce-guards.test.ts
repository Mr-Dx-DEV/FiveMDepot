/**
 * Correction assignment C-1 to C-15: the cases the first remediation missed.
 * Signed synthetic events against the local D1. No provider is contacted.
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import type { IdentityRuntime } from '../../src/identity/runtime';
import { createCommerceSessionResolver, type CommerceSessionContext } from '../../src/lib/commerce-auth';
import { parseCommerceConfig } from '../../src/lib/commerce-config';
import { recordPaymentEvent } from '../../src/lib/commerce-store';
import { createCsrfToken } from '../../src/lib/csrf';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { evidenceOf, customer, ORIGIN, owner, quoteFor, REASON, SYNCED_AT, writeHeaders } from './support/commerce-fixtures';
import { SESSION_COOKIE } from '../../src/lib/session-cookie';
import { activeUser, count, db, migrate, testKeys } from './support/identity-fixtures';

beforeAll(async () => { await migrate(); });

const SECRET = 'guards-webhook-secret-32-bytes!!';
const commerceEnv = {
  ...env, COMMERCE_ENABLED: 'enabled', TEBEX_SECRET_KEY: 'synthetic', TEBEX_WEBHOOK_SECRET: SECRET, TEBEX_USE_MOCK: 'true',
};
const usd = (minor: number, currency = 'USD') => ({ amount: (minor / 100).toFixed(2), currency });
const one = <T>(sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).first<T>();

async function product(minor = 999, currency = 'USD') {
  const productId = crypto.randomUUID();
  const packageId = `pkg-${crypto.randomUUID().slice(0, 12)}`;
  const slug = `guard-${packageId}`;
  await db.batch([
    db.prepare(`INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents)
      VALUES (?, ?, 'Guard product', '', 'verified', 'published', ?, ?)`).bind(productId, slug, SYNCED_AT, minor),
    db.prepare(`INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at) VALUES (?, 'Pkg', ?, ?, ?, ?)`)
      .bind(packageId, minor, minor, currency, SYNCED_AT),
    db.prepare('INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)').bind(productId, packageId),
  ]);
  return { productId, packageId, slug };
}

async function sale(options: { lines?: string } = {}) {
  const user = await activeUser(await testKeys());
  const item = await product();
  const orderRef = crypto.randomUUID();
  const checkoutId = crypto.randomUUID();
  await db.prepare(`INSERT INTO checkouts (id, order_ref, user_id, fingerprint, lines, status, expires_at, updated_at)
    VALUES (?, ?, ?, 'fp', ?, 'redirected', '2099-01-01T00:00:00.000Z', ?)`)
    .bind(checkoutId, orderRef, user.userId, options.lines ?? (await quoteFor(item.packageId)), SYNCED_AT).run();
  const tx = `TX-${crypto.randomUUID()}`;
  const subject = (over: object = {}) => ({
    transaction_id: tx, price: usd(999),
    products: [{ id: item.packageId, name: 'P', quantity: 1, base_price: usd(999), paid_price: usd(999) }],
    custom: { order_ref: orderRef }, ...over,
  });
  return { userId: user.userId, ...item, orderRef, checkoutId, tx, subject };
}

const send = (type: string, subject: object, eventId = `evt-${crypto.randomUUID()}`, payloadHash = 'a'.repeat(64)) =>
  recordPaymentEvent(db, { eventId, type, payloadHash, subject,
    date: type === 'payment.dispute.won' ? '2026-12-02T00:00:00Z' : '2026-12-01T00:00:00Z' });
const order = (tx: string) => one<{ id: string; status: string; user_id: string | null; checkout_id: string | null; total_minor: number }>(
  'SELECT * FROM orders WHERE transaction_id = ?', tx);
const access = async (userId: string, productId: string) =>
  (await db.prepare('SELECT status FROM entitlements WHERE user_id = ? AND product_id = ?').bind(userId, productId).all<{ status: string }>())
    .results.map((r) => r.status);
const note = async (tx: string) => (await one<{ note: string }>('SELECT note FROM commerce_issues WHERE transaction_id = ?', tx))?.note;

const appFor = (session: CommerceSessionContext | null) =>
  createApp({ register: (a) => { a.route('/api/v2', commerceRoutes(async () => session)); a.route('/api/v2/webhooks', webhookTebexRoutes()); } });
async function call(session: CommerceSessionContext | null, method: string, path: string, body?: object, headers?: Record<string, string>, envOver: object = {}) {
  return appFor(session).fetch(new Request(`${ORIGIN}/api/v2${path}`, {
    method, headers: headers ?? (await writeHeaders()), ...(body ? { body: JSON.stringify(body) } : {}),
  }), { ...commerceEnv, ...envOver });
}

describe('C-1, C-9: a payment that does not match its quote never grants access', () => {
  const unreadable: Array<[string, string]> = [
    ['empty lines', '[]'], ['lines without a package', '[{"productSlug":"x"}]'], ['lines without a quoted price', '[{"packageId":"p","quantity":1}]'],
  ];
  it.each(unreadable)('%s', async (_name, lines) => {
    const s = await sale({ lines });
    await send('payment.completed', s.subject());
    expect((await order(s.tx))!.status).toBe('review');
    expect(await access(s.userId, s.productId)).toEqual([]);
    expect(await note(s.tx)).toContain('checkout_lines_unreadable');
  });

  it.each([
    ['a token amount', { price: usd(1) }, 'amount_mismatch'],
    ['a low paid amount', { price_paid: usd(1) }, 'amount_mismatch'],
    ['another currency', { price: usd(999, 'EUR') }, 'currency_mismatch'],
    ['no products', { products: [] }, 'expected_package_missing'],
  ])('%s', async (_name, over, issue) => {
    const s = await sale();
    await send('payment.completed', s.subject(over));
    expect((await order(s.tx))!.status).toBe('review');
    expect(await access(s.userId, s.productId)).toEqual([]);
    expect(await note(s.tx)).toContain(issue);
  });

  it('another quantity, a line in another currency and a changed list price', async () => {
    for (const [line, issue] of [
      [{ quantity: 3 }, 'quantity_mismatch'], [{ paid_price: usd(999, 'GBP') }, 'currency_mismatch'], [{ base_price: usd(1) }, 'list_price_mismatch'],
    ] as const) {
      const s = await sale();
      await send('payment.completed', s.subject({ products: [{ id: s.packageId, quantity: 1, base_price: usd(999), ...line }] }));
      expect((await order(s.tx))!.status).toBe('review');
      expect(await note(s.tx)).toContain(issue);
    }
  });

  it('uses the price quoted at checkout, not the current package price', async () => {
    const s = await sale();
    await db.prepare('UPDATE tebex_packages SET base_minor = 5000, total_minor = 5000 WHERE package_id = ?').bind(s.packageId).run();
    await send('payment.completed', s.subject());
    expect(await access(s.userId, s.productId)).toEqual(['active']);
  });

  it('accepts a lower total only with a listed coupon', async () => {
    const without = await sale();
    await send('payment.completed', without.subject({ price: usd(500) }));
    expect((await order(without.tx))!.status).toBe('review');
    const withCoupon = await sale();
    await send('payment.completed', withCoupon.subject({ price: usd(500), coupons: [{ id: 1, code: 'SYNTHETIC' }] }));
    expect((await order(withCoupon.tx))!.status).toBe('paid');
  });

  it('an unknown reference, a second payment for one checkout and a closed account wait for review', async () => {
    const unknown = await sale();
    await send('payment.completed', unknown.subject({ custom: { order_ref: crypto.randomUUID() } }));
    expect(await order(unknown.tx)).toMatchObject({ status: 'review', user_id: null });
    expect(await note(unknown.tx)).toBe('unknown_order_ref');

    const twice = await sale();
    await send('payment.completed', twice.subject());
    const second = `TX-${crypto.randomUUID()}`;
    await send('payment.completed', twice.subject({ transaction_id: second }));
    expect((await order(second))!.status).toBe('review');
    expect(await access(twice.userId, twice.productId)).toEqual(['active']);

    const closed = await sale();
    await db.prepare(`UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?`).bind(new Date().toISOString(), closed.userId).run();
    await send('payment.completed', closed.subject());
    expect((await order(closed.tx))!.status).toBe('review');
    expect(await note(closed.tx)).toContain('account_unavailable');
  });

  it('records unreadable payment details for a person instead of failing forever', async () => {
    const eventId = `evt-${crypto.randomUUID()}`;
    expect(await send('payment.completed', { transaction_id: 'TX-bad', price: { amount: 'NaN', currency: 'USD' } }, eventId)).toBe('processed');
    expect(await order('TX-bad')).toBeNull();
    expect(await count('commerce_issues', `kind = 'event_unreadable' AND note LIKE ?`, `%${eventId}%`)).toBe(1);
  });
});

describe('C-2, C-7: event order', () => {
  it('a dispute suspends access, a win restores it, a loss revokes it for good', async () => {
    const s = await sale();
    await send('payment.completed', s.subject());
    await send('payment.dispute.opened', s.subject());
    expect(await access(s.userId, s.productId)).toEqual(['suspended']);
    await send('payment.dispute.won', s.subject());
    expect(await access(s.userId, s.productId)).toEqual(['active']);
    await send('payment.dispute.opened', s.subject());
    await send('payment.dispute.lost', s.subject());
    expect(await access(s.userId, s.productId)).toEqual(['revoked']);
    await send('payment.dispute.won', s.subject());
    await send('payment.completed', s.subject());
    expect((await order(s.tx))!.status).toBe('charged_back');
    expect(await access(s.userId, s.productId)).toEqual(['revoked']);
  });

  it.each(['payment.refunded', 'payment.dispute.lost'])('%s before the completion blocks the grant', async (type) => {
    const s = await sale();
    await send(type, { transaction_id: s.tx, price: usd(999) });
    await send('payment.completed', s.subject());
    expect(['refunded', 'charged_back']).toContain((await order(s.tx))!.status);
    expect(await access(s.userId, s.productId)).toEqual([]);
  });

  it('a dispute before the completion grants only suspended access until it is won', async () => {
    const s = await sale();
    await send('payment.dispute.opened', { transaction_id: s.tx, price: usd(999) });
    await send('payment.completed', s.subject());
    expect(await order(s.tx)).toMatchObject({ status: 'disputed', user_id: s.userId, checkout_id: s.checkoutId });
    expect(await access(s.userId, s.productId)).toEqual(['suspended']);
    await send('payment.dispute.won', { transaction_id: s.tx, price: usd(999) });
    expect(await access(s.userId, s.productId)).toEqual(['active']);
  });

  it('a win without any valid payment goes to review', async () => {
    const s = await sale();
    await send('payment.dispute.opened', { transaction_id: s.tx, price: usd(999) });
    await send('payment.dispute.won', { transaction_id: s.tx, price: usd(999) });
    expect((await order(s.tx))!.status).toBe('review');
  });

  it('a completion after a decline sets buyer, checkout and amount', async () => {
    const s = await sale();
    await send('payment.declined', { transaction_id: s.tx, price: usd(500) });
    await send('payment.completed', s.subject());
    expect(await order(s.tx)).toMatchObject({ status: 'paid', user_id: s.userId, checkout_id: s.checkoutId, total_minor: 999 });
  });

  it('a refund matching the recorded amount closes an order that was in review', async () => {
    const s = await sale();
    await send('payment.completed', s.subject({ price: usd(1) }));
    await send('payment.refunded', s.subject({ price: usd(1) }));
    expect((await order(s.tx))!.status).toBe('refunded');
  });
});

describe('C-13, C-15: one batch per event', () => {
  it('concurrent copies of one event and of one transaction grant once', async () => {
    const s = await sale();
    const eventId = `evt-${crypto.randomUUID()}`;
    const results = await Promise.all([
      send('payment.completed', s.subject(), eventId), send('payment.completed', s.subject(), eventId),
      send('payment.completed', s.subject()), send('payment.completed', s.subject()),
    ]);
    expect(results.filter((r) => r === 'duplicate')).toHaveLength(1);
    expect(await count('orders', 'transaction_id = ?', s.tx)).toBe(1);
    expect(await access(s.userId, s.productId)).toEqual(['active']);
    expect(await count('email_outbox', 'user_id = ?', s.userId)).toBe(1);
  });

  it('a concurrent completion and refund never leave access', async () => {
    for (let i = 0; i < 5; i += 1) {
      const s = await sale();
      await Promise.all([send('payment.completed', s.subject()), send('payment.refunded', s.subject())]);
      expect((await order(s.tx))!.status).toBe('refunded');
      expect(await access(s.userId, s.productId)).not.toContain('active');
    }
  });

  it('a failure in the last statement leaves nothing behind, and a resend succeeds', async () => {
    const s = await sale();
    const eventId = `evt-${crypto.randomUUID()}`;
    await db.prepare(`CREATE TRIGGER test_outbox_down BEFORE INSERT ON email_outbox BEGIN SELECT RAISE(ABORT, 'synthetic_outage'); END`).run();
    try {
      await expect(send('payment.completed', s.subject(), eventId)).rejects.toThrow();
    } finally {
      await db.prepare('DROP TRIGGER test_outbox_down').run();
    }
    expect(await order(s.tx)).toBeNull();
    expect(await access(s.userId, s.productId)).toEqual([]);
    expect(await one('SELECT status FROM webhook_events WHERE event_id = ?', eventId)).toEqual({ status: 'failed' });
    expect(await send('payment.completed', s.subject(), eventId)).toBe('processed');
    expect(await access(s.userId, s.productId)).toEqual(['active']);
  });

  it('the same event ID with other content changes nothing and raises an issue', async () => {
    const s = await sale();
    const eventId = `evt-${crypto.randomUUID()}`;
    await send('payment.completed', s.subject(), eventId);
    expect(await send('payment.refunded', s.subject(), eventId, 'b'.repeat(64))).toBe('conflict');
    expect((await order(s.tx))!.status).toBe('paid');
    expect(await count('commerce_issues', `kind = 'event_payload_conflict' AND note LIKE ?`, `%${eventId}%`)).toBe(1);
  });

  it('the database itself refuses to revive a refunded order or a revoked entitlement', async () => {
    const s = await sale();
    await send('payment.completed', s.subject());
    await send('payment.refunded', s.subject());
    await expect(db.prepare(`UPDATE orders SET status = 'paid' WHERE transaction_id = ?`).bind(s.tx).run()).rejects.toThrow('order_status_terminal');
    await expect(db.prepare(`UPDATE entitlements SET status = 'active' WHERE user_id = ?`).bind(s.userId).run()).rejects.toThrow(/entitlement_(revoked|order_state)/);
  });

  it('an oversized webhook body is refused', async () => {
    const res = await appFor(null).fetch(new Request(`${ORIGIN}/api/v2/webhooks/tebex`, {
      method: 'POST', headers: { 'cf-connecting-ip': '18.209.80.3' }, body: 'x'.repeat(64 * 1024 + 1),
    }), commerceEnv);
    expect(res.status).toBe(413);
  });
});

describe('C-4, C-11: customer writes', () => {
  it('needs the exact Origin and the CSRF token of this session, with the real session bridge', async () => {
    const keys = await testKeys();
    const user = await activeUser(keys, new Date());
    const { slug } = await product();
    const runtime = { environment: 'development', origin: ORIGIN, db, keys, clock: () => new Date() } as unknown as IdentityRuntime;
    const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(createCommerceSessionResolver(() => runtime, () => runtime))) });
    const cookie = `${SESSION_COOKIE}=${user.session.token}`;
    const sessionId = user.session.sessionId;
    const token = await createCsrfToken(keys.csrf, 'session:' + sessionId);
    const other = await createCsrfToken(keys.csrf, 'session:' + crypto.randomUUID());
    const attempt = (headers: Record<string, string>) => app.fetch(new Request(`${ORIGIN}/api/v2/store/checkout`, {
      method: 'POST', headers: { cookie, 'content-type': 'application/json', ...headers }, body: JSON.stringify({ items: [{ productSlug: slug }] }),
    }), commerceEnv);

    expect((await attempt({ 'X-CSRF-Token': token })).status).toBe(419);
    expect((await attempt({ origin: ORIGIN })).status).toBe(419);
    expect((await attempt({ origin: ORIGIN, 'X-CSRF-Token': other })).status).toBe(419);
    expect((await attempt({ origin: `${ORIGIN}.evil.example`, 'X-CSRF-Token': token })).status).toBe(419);
    expect(await count('checkouts', 'user_id = ?', user.userId)).toBe(0);
    expect((await attempt({ origin: ORIGIN, 'X-CSRF-Token': token })).status).toBe(201);
    expect((await attempt({ cookie: '', origin: ORIGIN, 'X-CSRF-Token': token })).status).toBe(401);
  });

  it('refuses any return address in the body, and resumes an open checkout', async () => {
    const user = await activeUser(await testKeys());
    const { slug } = await product();
    const items = [{ productSlug: slug }];
    for (const completeUrl of ['https://fivemdepot.com.evil.example/x', 'https://fivemdepot.com/account']) {
      expect((await call(customer(user.userId), 'POST', '/store/checkout', { items, completeUrl })).status).toBe(422);
    }
    const first = await call(customer(user.userId), 'POST', '/store/checkout', { items });
    const again = await call(customer(user.userId), 'POST', '/store/checkout', { items });
    expect([first.status, again.status]).toEqual([201, 200]);
    expect(await again.json()).toEqual(await first.json());
    expect((await call(customer(user.userId), 'POST', '/store/checkout', { items: [...items, ...items] })).status).toBe(422);
    expect((await call({ ...customer(user.userId), closing: true }, 'POST', '/store/checkout', { items })).status).toBe(403);
  });

  // The newest contact text no longer has its fingerprint, so it counts as missing.
  it('sells nothing while one of the four texts cannot be read', async () => {
    const user = await activeUser(await testKeys());
    const { slug } = await product();
    const items = [{ productSlug: slug }];
    const at = new Date(Date.now() - 1000).toISOString();
    const guards = (await db.prepare(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'legal_texts'`).all<{ name: string; sql: string }>()).results;
    await db.prepare(`INSERT INTO legal_texts (document, version, body, content_sha256, approval, effective_at, created_at) VALUES ('contact', 'broken', 'Body', ?, 'Approval', ?, ?)`)
      .bind('0'.repeat(64), at, at).run();
    const refused = await call(customer(user.userId), 'POST', '/store/checkout', { items });
    expect([refused.status, (await refused.json<{ error: { type: string } }>()).error.type]).toEqual([503, 'legal_unpublished']);
    expect(await count('checkouts', 'user_id = ?', user.userId)).toBe(0);
    await db.batch([...guards.map((g) => db.prepare(`DROP TRIGGER ${g.name}`)), db.prepare(`DELETE FROM legal_texts WHERE version = 'broken'`), ...guards.map((g) => db.prepare(g.sql))]);
    expect((await call(customer(user.userId), 'POST', '/store/checkout', { items })).status).toBe(201);
  });
});

describe('C-5, C-12: staff writes', () => {
  async function reviewed() {
    const s = await sale();
    await send('payment.completed', s.subject({ price: usd(1) }));
    return { ...s, orderId: (await order(s.tx))!.id };
  }

  it('need an owner, a reason and a confirmation bound to the action and target', async () => {
    const s = await reviewed();
    const path = `/admin/orders/${s.orderId}/status`;
    const body = { status: 'paid', reason: REASON, evidence: await evidenceOf(s.orderId) };
    const staff = owner(crypto.randomUUID(), []);
    expect((await call(customer(s.userId), 'PATCH', path, body)).status).toBe(403);
    const { role: _role, ...withoutRole } = owner(crypto.randomUUID());
    expect((await call(withoutRole, 'PATCH', path, body)).status).toBe(403);
    expect((await call(staff, 'PATCH', path, { status: 'paid' })).status).toBe(422);
    const refused = await call(staff, 'PATCH', path, body);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { type: 'reauthentication_required' } });
    expect((await call(owner(crypto.randomUUID(), [`order.status|${s.orderId}:refunded`]), 'PATCH', path, body)).status).toBe(403);
    expect((await call(owner(crypto.randomUUID()), 'PATCH', path, body, { 'content-type': 'application/json', origin: ORIGIN })).status).toBe(419);
    expect((await order(s.tx))!.status).toBe('review');
    expect(await count('activity_log', 'entity_id = ?', s.orderId)).toBe(0);
  });

  it('accepting a reviewed order grants its products and is audited with the reason', async () => {
    const s = await reviewed();
    const actor = crypto.randomUUID();
    const session = owner(actor, [`order.status|${s.orderId}:paid`]);
    const path = `/admin/orders/${s.orderId}/status`;
    expect((await call(session, 'PATCH', path, { status: 'paid', reason: REASON, evidence: await evidenceOf(s.orderId) })).status).toBe(200);
    expect(await access(s.userId, s.productId)).toEqual(['active']);
    const log = await one<{ user_id: string; details: string }>('SELECT user_id, details FROM activity_log WHERE entity_id = ?', s.orderId);
    expect(log!.user_id).toBe(actor);
    expect(JSON.parse(log!.details)).toMatchObject({ from: 'review', to: 'paid', reason: REASON });
    // The confirmation was used up.
    expect((await call(session, 'PATCH', path, { status: 'paid', reason: REASON, evidence: await evidenceOf(s.orderId) })).status).toBe(422);
  });

  it('cannot grant a product by hand or an order without a known buyer', async () => {
    const s = await sale();
    const grant = { userId: s.userId, productId: s.productId, reason: REASON };
    expect((await call(owner(crypto.randomUUID()), 'POST', '/admin/entitlements', grant)).status).toBe(404);
    await send('payment.completed', s.subject({ custom: null }));
    const { id } = (await order(s.tx))!;
    expect((await call(owner(crypto.randomUUID()), 'PATCH', `/admin/orders/${id}/status`, { status: 'paid', reason: REASON, evidence: await evidenceOf(id) })).status).toBe(422);
  });

  it('the session bridge opens no staff path where the environment has no staff gate', async () => {
    const bridge = createCommerceSessionResolver(() => null as never, () => ({}) as never);
    const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(bridge)) });
    for (const [method, path] of [['GET', '/admin/orders'], ['GET', '/admin/cases'], ['POST', '/admin/recovery/open'], ['POST', '/admin/packages/sync']] as const) {
      const res = await app.fetch(new Request(`${ORIGIN}/api/v2${path}`, { method }), { ...commerceEnv, SITE_ORIGIN: ORIGIN });
      expect(res.status, path).toBe(403);
    }
  });
});

it('production refuses the mock payment adapter', () => {
  expect(() => parseCommerceConfig({ ...commerceEnv, ENVIRONMENT: 'production' })).toThrow('TEBEX_USE_MOCK');
});
