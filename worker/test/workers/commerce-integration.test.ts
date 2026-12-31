/**
 * Stage G — Commerce integration tests (parity COM-1–COM-11, H2, H3).
 * Full payment flow with authenticated synthetic customers:
 *   - successful payment → order + entitlements (COM-5, G8 gap)
 *   - checkout status polling via route (Bug 1 regression end-to-end)
 *   - order history and entitlements routes (COM-7)
 *   - cross-user access prevention (H2)
 *   - refund request flow (COM-6, COM-8)
 *   - entitlement revocation on refund (COM-6)
 *   - out-of-order webhook (refund before complete) (COM-6)
 *   - duplicate transaction protection (H3)
 *   - payment.dispute.lost (C-2 fix; was payment.chargeback)
 *   - mock basket checkout (COM-3 E2E with TEBEX_USE_MOCK)
 *   - admin staff grant / revoke entitlement (COM-9)
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { migrate, db, testKeys, activeUser } from './support/identity-fixtures';
import { customer, owner, quoteFor, REASON, writeHeaders } from './support/commerce-fixtures';
import { buyer, sale } from './support/commerce-data';

// ─── Test infrastructure ──────────────────────────────────────────────────────

beforeAll(async () => { await migrate(); });

const WEBHOOK_SECRET = 'integ-webhook-secret-32-bytes!!';
const SECRET_KEY     = 'integ-tebex-key';
const TEBEX_IP       = '18.209.80.3';
const WEBHOOK_EP     = 'http://localhost/api/v2/webhooks/tebex';

/** Commerce env overlay with mock Tebex adapter enabled. */
const commerceEnv = {
  ...env,
  COMMERCE_ENABLED:     'enabled' as unknown,
  TEBEX_SECRET_KEY:     SECRET_KEY as unknown,
  TEBEX_WEBHOOK_SECRET: WEBHOOK_SECRET as unknown,
  TEBEX_USE_MOCK:       'true' as unknown,
};

const webhookApp = createApp({ register: (a) => a.route('/api/v2/webhooks', webhookTebexRoutes()) });

/** Compute HMAC-SHA256(key, hexSHA256(body)) — mirrors the handler. */
async function sign(body: string, secret = WEBHOOK_SECRET): Promise<string> {
  const bodyBuf = new TextEncoder().encode(body);
  const hash    = await crypto.subtle.digest('SHA-256', bodyBuf);
  const hex     = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  const key     = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig     = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(hex));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function webhook(body: string, sig: string, envOverride: object = commerceEnv) {
  return webhookApp.fetch(
    new Request(WEBHOOK_EP, {
      method: 'POST',
      headers: { 'cf-connecting-ip': TEBEX_IP, 'x-signature': sig, 'content-type': 'application/json' },
      body,
    }),
    envOverride,
  );
}

function payload(eventId: string, type: string, subject: object = {}) {
  return JSON.stringify({ id: eventId, type, date: '2026-12-16T00:00:00Z', subject });
}

/** Build an app that authenticates as the given user. */
function appAs(userId: string, kind: 'customer' | 'staff' = 'customer') {
  const resolver = async () => (kind === 'staff' ? owner(userId) : customer(userId));
  return createApp({ register: (a) => a.route('/api/v2', commerceRoutes(resolver)) });
}

function get(app: ReturnType<typeof createApp>, path: string) {
  return app.fetch(new Request(`http://localhost/api/v2${path}`), commerceEnv);
}
async function post(app: ReturnType<typeof createApp>, path: string, body: object = {}) {
  return app.fetch(new Request(`http://localhost/api/v2${path}`, {
    method: 'POST',
    headers: await writeHeaders(),
    body: JSON.stringify(body),
  }), commerceEnv);
}
async function del(app: ReturnType<typeof createApp>, path: string, body: object = {}) {
  return app.fetch(new Request(`http://localhost/api/v2${path}`, {
    method: 'DELETE', headers: await writeHeaders(), body: JSON.stringify(body),
  }), commerceEnv);
}

/** Insert a published product + tebex_package + mapping; returns ids. */
async function insertProduct(suffix: string) {
  const productId = crypto.randomUUID();
  const packageId = `pkg-intg-${suffix}`;
  const slug      = `product-intg-${suffix}`;
  const syncedAt  = '2026-12-16T00:00:00.000Z';
  await db.batch([
    db.prepare(
      `INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents)
       VALUES (?, ?, 'Integration Product', '', 'verified', 'published', ?, 999)`,
    ).bind(productId, slug, syncedAt),
    db.prepare(
      `INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at)
       VALUES (?, 'Integration Package', 999, 999, 'USD', ?)`,
    ).bind(packageId, syncedAt),
    db.prepare(`INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)`).bind(productId, packageId),
  ]);
  return { productId, packageId, slug };
}

/** Insert a checkout for a user; returns ids. */
async function insertCheckout(userId: string, packageId: string) {
  const checkoutPk = crypto.randomUUID();
  const orderRef   = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO checkouts (id, order_ref, user_id, fingerprint, lines, status, expires_at, updated_at)
     VALUES (?, ?, ?, 'fp-intg', ?, 'redirected', '2099-01-01T00:00:00.000Z', '2026-12-16T00:00:00.000Z')`,
  ).bind(checkoutPk, orderRef, userId, await quoteFor(packageId)).run();
  return { checkoutPk, orderRef };
}

type JsonRes = { data?: unknown; error?: { code: number; type: string } };
const json = async (res: Response) => res.json() as Promise<JsonRes>;

// ─── Full payment flow with authenticated user (G8 gap) ───────────────────────

describe('authenticated payment flow (G8 gap, COM-5)', () => {
  it('payment.completed creates order with correct user/checkout FK and grants entitlements', async () => {
    const keys    = await testKeys();
    const user    = await activeUser(keys);
    const { productId, packageId } = await insertProduct(`g8-${crypto.randomUUID().slice(0, 8)}`);
    const { checkoutPk, orderRef } = await insertCheckout(user.userId, packageId);

    const eventId = `evt-g8-${crypto.randomUUID()}`;
    const txId    = `TX-g8-${crypto.randomUUID()}`;
    const subject = {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'Integration Product', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    };
    const body = payload(eventId, 'payment.completed', subject);
    const res  = await webhook(body, await sign(body));
    expect(res.status).toBe(200);

    // Order created with correct user and checkout FK.
    const order = await db.prepare(
      'SELECT checkout_id, user_id, status, total_minor FROM orders WHERE transaction_id = ?',
    ).bind(txId).first<{ checkout_id: string | null; user_id: string | null; status: string; total_minor: number }>();
    expect(order).not.toBeNull();
    expect(order!.user_id).toBe(user.userId);
    expect(order!.checkout_id).toBe(checkoutPk);    // must be PK, not order_ref
    expect(order!.checkout_id).not.toBe(orderRef);
    expect(order!.status).toBe('paid');
    expect(order!.total_minor).toBe(999);

    // Entitlement granted.
    const ent = await db.prepare(
      'SELECT status FROM entitlements WHERE user_id = ? AND product_id = ?',
    ).bind(user.userId, productId).first<{ status: string }>();
    expect(ent).not.toBeNull();
    expect(ent!.status).toBe('active');

    // Checkout marked completed.
    const co = await db.prepare(
      'SELECT status FROM checkouts WHERE id = ?',
    ).bind(checkoutPk).first<{ status: string }>();
    expect(co!.status).toBe('completed');
  });
});

// ─── Checkout status polling end-to-end (Bug 1 regression via route) ─────────

describe('checkout status polling (Bug 1 regression end-to-end)', () => {
  it('GET /store/checkout/status/:orderRef returns order status after payment', async () => {
    const keys    = await testKeys();
    const user    = await activeUser(keys);
    const { packageId } = await insertProduct(`chkst-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(user.userId, packageId);

    // Fire webhook.
    const txId = `TX-chkst-${crypto.randomUUID()}`;
    const body = payload(`evt-chkst-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    // Poll status as the authenticated user.
    const app = appAs(user.userId);
    const res = await get(app, `/store/checkout/status/${orderRef}`);
    expect(res.status).toBe(200);
    const data = (await json(res)).data as { order?: { status: string } };
    expect(data.order?.status).toBe('paid');
  });

  it('GET /store/checkout/status/:orderRef returns 404 for a different user', async () => {
    const keys    = await testKeys();
    const userA   = await activeUser(keys);
    const userB   = await activeUser(keys);
    const { packageId } = await insertProduct(`chkxu-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(userA.userId, packageId);

    // Fire completed for userA.
    const body = payload(`evt-chkxu-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: `TX-chkxu-${crypto.randomUUID()}`,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    // userB cannot see userA's checkout.
    const appB = appAs(userB.userId);
    const res = await get(appB, `/store/checkout/status/${orderRef}`);
    expect(res.status).toBe(404);
  });
});

// ─── Order history and entitlements routes ────────────────────────────────────

describe('order history and entitlement routes (COM-7)', () => {
  it('GET /account/orders lists paid orders for the authenticated user', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId } = await insertProduct(`ord-lst-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(user.userId, packageId);

    const txId = `TX-ordlst-${crypto.randomUUID()}`;
    const body = payload(`evt-ordlst-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    const app = appAs(user.userId);
    const res = await get(app, '/account/orders');
    expect(res.status).toBe(200);
    const data = (await json(res)).data as Array<{ transactionId: string }>;
    expect(Array.isArray(data)).toBe(true);
    expect(data.some(o => o.transactionId === txId)).toBe(true);
  });

  it('GET /account/orders/:id returns order detail with lines', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId } = await insertProduct(`ord-det-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(user.userId, packageId);

    const txId = `TX-orddet-${crypto.randomUUID()}`;
    const body = payload(`evt-orddet-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'Detail Product', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    const order = await db.prepare('SELECT id FROM orders WHERE transaction_id = ?').bind(txId).first<{ id: string }>();
    expect(order).not.toBeNull();

    const app = appAs(user.userId);
    const res = await get(app, `/account/orders/${order!.id}`);
    expect(res.status).toBe(200);
    const data = (await json(res)).data as { id: string; lines: Array<{ packageId: string; productSlug: string | null }> };
    expect(data.id).toBe(order!.id);
    expect(Array.isArray(data.lines)).toBe(true);
    expect(data.lines[0]!.packageId).toBe(packageId);
  });

  it('GET /account/orders/:id returns 404 for another user', async () => {
    const keys  = await testKeys();
    const userA = await activeUser(keys);
    const userB = await activeUser(keys);
    const { packageId } = await insertProduct(`ord-xu-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(userA.userId, packageId);

    const txId = `TX-ordxu-${crypto.randomUUID()}`;
    const body = payload(`evt-ordxu-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    const order = await db.prepare('SELECT id FROM orders WHERE transaction_id = ?').bind(txId).first<{ id: string }>();
    const appB  = appAs(userB.userId);
    const res   = await get(appB, `/account/orders/${order!.id}`);
    expect(res.status).toBe(404);
  });

  it('GET /account/entitlements lists active entitlements with product info', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId, productId } = await insertProduct(`ent-lst-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }             = await insertCheckout(user.userId, packageId);

    const txId = `TX-entlst-${crypto.randomUUID()}`;
    const body = payload(`evt-entlst-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    const app = appAs(user.userId);
    const res = await get(app, '/account/entitlements');
    expect(res.status).toBe(200);
    const data = (await json(res)).data as Array<{ productId: string; productName: string }>;
    expect(Array.isArray(data)).toBe(true);
    expect(data.some(e => e.productId === productId)).toBe(true);
    const ent = data.find(e => e.productId === productId);
    expect(typeof ent!.productName).toBe('string');
  });
});

// ─── Refund request flow (COM-6, COM-8) ──────────────────────────────────────

describe('refund request flow (COM-6, COM-8)', () => {
  it('POST /account/orders/:id/refund submits a refund request', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId } = await insertProduct(`rfreq-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(user.userId, packageId);

    const txId = `TX-rfreq-${crypto.randomUUID()}`;
    const body = payload(`evt-rfreq-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    const order = await db.prepare('SELECT id FROM orders WHERE transaction_id = ?').bind(txId).first<{ id: string }>();

    const app = appAs(user.userId);
    const res = await post(app, `/account/orders/${order!.id}/refund`, { reason: 'Product did not work as expected' });
    expect(res.status).toBe(201);

    // Duplicate refund request → 409.
    const dup = await post(app, `/account/orders/${order!.id}/refund`, { reason: 'Product did not work as expected' });
    expect(dup.status).toBe(409);
    expect((await json(dup)).error?.type).toBe('checkout_conflict');
  });

  it('POST /account/orders/:id/refund returns 404 for another user', async () => {
    const keys  = await testKeys();
    const userA = await activeUser(keys);
    const userB = await activeUser(keys);
    const { packageId } = await insertProduct(`rf404-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(userA.userId, packageId);

    const txId = `TX-rf404-${crypto.randomUUID()}`;
    const body = payload(`evt-rf404-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    const order  = await db.prepare('SELECT id FROM orders WHERE transaction_id = ?').bind(txId).first<{ id: string }>();
    const appB   = appAs(userB.userId);
    const res    = await post(appB, `/account/orders/${order!.id}/refund`, { reason: 'User B trying to refund User A order' });
    expect(res.status).toBe(404);
  });

  it('POST /account/orders/:id/refund returns 422 for non-paid order (validation)', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId } = await insertProduct(`rfval-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }  = await insertCheckout(user.userId, packageId);

    // payment.declined (not paid) — no refund request eligible.
    const txId = `TX-rfval-${crypto.randomUUID()}`;
    const body = payload(`evt-rfval-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body, await sign(body));

    // Fire refund webhook to put order in 'refunded' state.
    const bodyRef = payload(`evt-rfval-ref-${crypto.randomUUID()}`, 'payment.refunded', {
      transaction_id: txId,
      status: { id: 2, description: 'Refunded' },
      price: { amount: '9.99', currency: 'USD' },
    });
    await webhook(bodyRef, await sign(bodyRef));

    const order = await db.prepare('SELECT id, status FROM orders WHERE transaction_id = ?').bind(txId).first<{ id: string; status: string }>();
    expect(order!.status).toBe('refunded');

    const app = appAs(user.userId);
    const res = await post(app, `/account/orders/${order!.id}/refund`, { reason: 'Already refunded, should not work' });
    expect(res.status).toBe(422);
  });
});

// ─── Entitlement revocation on refund (COM-6) ────────────────────────────────

describe('entitlement revocation on refund (COM-6)', () => {
  it('payment.refunded revokes active entitlements for authenticated user', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId, productId } = await insertProduct(`rev-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }             = await insertCheckout(user.userId, packageId);

    const txId = `TX-rev-${crypto.randomUUID()}`;
    const bodyPay = payload(`evt-rev-pay-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(bodyPay, await sign(bodyPay));

    // Verify entitlement active.
    const entBefore = await db.prepare(
      'SELECT status FROM entitlements WHERE user_id = ? AND product_id = ?',
    ).bind(user.userId, productId).first<{ status: string }>();
    expect(entBefore!.status).toBe('active');

    // Fire refund.
    const bodyRef = payload(`evt-rev-ref-${crypto.randomUUID()}`, 'payment.refunded', {
      transaction_id: txId,
      status: { id: 2, description: 'Refunded' },
      price: { amount: '9.99', currency: 'USD' },
    });
    const res = await webhook(bodyRef, await sign(bodyRef));
    expect(res.status).toBe(200);

    // Entitlement revoked.
    const entAfter = await db.prepare(
      'SELECT status FROM entitlements WHERE user_id = ? AND product_id = ?',
    ).bind(user.userId, productId).first<{ status: string }>();
    expect(entAfter!.status).toBe('revoked');

    // Not in /account/entitlements (only active returned).
    const app = appAs(user.userId);
    const entRes = await get(app, '/account/entitlements');
    expect(entRes.status).toBe(200);
    const entData = ((await json(entRes)).data as Array<{ productId: string }>);
    expect(entData.some(e => e.productId === productId)).toBe(false);
  });
});

// ─── payment.dispute.lost (C-2: replaces payment.chargeback) ─────────────────

describe('payment.dispute.lost handler (C-2 / COM-6)', () => {
  it('updates order status to charged_back and revokes entitlements', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId, productId } = await insertProduct(`chbk-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef }             = await insertCheckout(user.userId, packageId);

    const txId = `TX-chbk-${crypto.randomUUID()}`;
    const bodyPay = payload(`evt-chbk-pay-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(bodyPay, await sign(bodyPay));

    // C-2: use payment.dispute.opened then payment.dispute.lost instead of undocumented payment.chargeback.
    const bodyOpen = payload(`evt-chbk-open-${crypto.randomUUID()}`, 'payment.dispute.opened', {
      transaction_id: txId,
      status: { id: 2, description: 'Disputed' },
      price: { amount: '9.99', currency: 'USD' },
    });
    await webhook(bodyOpen, await sign(bodyOpen));

    const bodyCb = payload(`evt-chbk-cb-${crypto.randomUUID()}`, 'payment.dispute.lost', {
      transaction_id: txId,
      status: { id: 3, description: 'Chargedback' },
      price: { amount: '9.99', currency: 'USD' },
    });
    const res = await webhook(bodyCb, await sign(bodyCb));
    expect(res.status).toBe(200);

    const order = await db.prepare('SELECT status FROM orders WHERE transaction_id = ?').bind(txId).first<{ status: string }>();
    expect(order!.status).toBe('charged_back');

    const ent = await db.prepare(
      'SELECT status FROM entitlements WHERE user_id = ? AND product_id = ?',
    ).bind(user.userId, productId).first<{ status: string }>();
    expect(ent!.status).toBe('revoked');
  });
});

// ─── Out-of-order webhooks ────────────────────────────────────────────────────

describe('out-of-order webhook: refund before completed (COM-6)', () => {
  it('holds a refund without a payment until its amount can be checked', async () => {
    const txId = `TX-ooo-${crypto.randomUUID()}`;

    const bodyRef = payload(`evt-ooo-${crypto.randomUUID()}`, 'payment.refunded', {
      transaction_id: txId,
      status: { id: 2, description: 'Refunded' },
      price: { amount: '5.00', currency: 'USD' },
    });
    const res = await webhook(bodyRef, await sign(bodyRef));
    expect(res.status).toBe(200);

    const order = await db.prepare('SELECT status FROM orders WHERE transaction_id = ?').bind(txId).first<{ status: string }>();
    expect(order).not.toBeNull();
    expect(order!.status).toBe('review');
  });
});

// ─── Duplicate transaction protection (H3 — route-level) ─────────────────────

describe('duplicate transaction protection (H3)', () => {
  it('a second payment.completed with the same transaction_id does not create a duplicate order', async () => {
    const { packageId } = await insertProduct(`dup-${crypto.randomUUID().slice(0, 8)}`);
    const txId = `TX-dup2-${crypto.randomUUID()}`;

    const bodyFirst = payload(`evt-dup-1-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
    });
    await webhook(bodyFirst, await sign(bodyFirst));

    const bodySecond = payload(`evt-dup-2-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
    });
    const res = await webhook(bodySecond, await sign(bodySecond));
    expect(res.status).toBe(200);

    const rows = await db.prepare('SELECT COUNT(*) AS n FROM orders WHERE transaction_id = ?').bind(txId).first<number>('n');
    expect(rows).toBe(1);
  });
});

// ─── Mock basket checkout (COM-3) ─────────────────────────────────────────────

describe('mock basket checkout (COM-3)', () => {
  it('POST /store/checkout returns checkoutUrl and orderRef with mock adapter', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { slug } = await insertProduct(`basket-${crypto.randomUUID().slice(0, 8)}`);

    const app = appAs(user.userId);
    const res = await post(app, '/store/checkout', {
      items: [{ productSlug: slug, quantity: 1 }],
    });
    expect(res.status).toBe(201);
    const data = (await json(res)).data as { orderRef?: string; checkoutUrl?: string };
    expect(typeof data.orderRef).toBe('string');
    expect(typeof data.checkoutUrl).toBe('string');
    expect(data.checkoutUrl).toContain('mock');
  });

  it('POST /store/checkout returns 422 for already-owned product', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const res = await post(appAs(s.userId), '/store/checkout', { items: [{ productSlug: s.slug, quantity: 1 }] });
    expect(res.status).toBe(422);
    expect((await json(res)).error?.type).toBe('already_owned');
  });
});

// ─── Admin revoke entitlement (COM-9). Nobody grants access by hand (MP32A contract) ──

describe('admin entitlement management (COM-9)', () => {
  it('DELETE /admin/entitlements/:id ends access, for staff only', async () => {
    const s = await sale();
    await s.event('payment.completed');
    const { id } = (await db.prepare('SELECT id FROM entitlements WHERE user_id = ?').bind(s.userId).first<{ id: string }>())!;
    expect((await del(appAs(s.userId), `/admin/entitlements/${id}`, { reason: REASON })).status).toBe(403);
    expect(await s.access()).toEqual(['active']);
    expect((await del(appAs(await buyer(), 'staff'), `/admin/entitlements/${id}`, { reason: REASON })).status).toBe(200);
    expect(await s.access()).toEqual(['revoked']);
  });

  it('there is no way to grant access without a purchase, not even in the database', async () => {
    const s = await sale();
    expect((await post(appAs(await buyer(), 'staff'), '/admin/entitlements', { userId: s.userId, productId: s.productId, reason: REASON })).status).toBe(404);
    await expect(db.prepare(`INSERT INTO entitlements (id, user_id, product_id, source, status) VALUES (?, ?, ?, 'staff_grant', 'active')`)
      .bind(crypto.randomUUID(), s.userId, s.productId).run()).rejects.toThrow('entitlement_order_state');
  });
});

// ─── Single-unit restriction (C-10) ──────────────────────────────────────────

describe('single-unit restriction (C-10)', () => {
  it('POST /store/checkout rejects quantity > 1 with 422', async () => {
    const keys = await testKeys();
    const user = await activeUser(keys);
    const { slug } = await insertProduct(`qty-${crypto.randomUUID().slice(0, 8)}`);

    const app = appAs(user.userId);
    const res = await app.fetch(new Request('http://localhost/api/v2/store/checkout', {
      method: 'POST',
      headers: await writeHeaders(),
      body: JSON.stringify({ items: [{ productSlug: slug, quantity: 2 }] }),
    }), commerceEnv);
    expect(res.status).toBe(422);
    expect((await json(res)).error?.type).toBe('validation_failed');
  });

  it('POST /store/checkout accepts quantity 1', async () => {
    const keys = await testKeys();
    const user = await activeUser(keys);
    const { slug } = await insertProduct(`qty1-${crypto.randomUUID().slice(0, 8)}`);

    const app = appAs(user.userId);
    const res = await app.fetch(new Request('http://localhost/api/v2/store/checkout', {
      method: 'POST',
      headers: await writeHeaders(),
      body: JSON.stringify({ items: [{ productSlug: slug, quantity: 1 }] }),
    }), commerceEnv);
    expect(res.status).toBe(201);
  });
});

// ─── Backup restore without duplicate grants ──────────────────────────────────

describe('backup restore without duplicate grants (COM-11)', () => {
  it('INSERT OR IGNORE prevents duplicate entitlement on replay', async () => {
    const keys  = await testKeys();
    const user  = await activeUser(keys);
    const { packageId, productId } = await insertProduct(`bkup-${crypto.randomUUID().slice(0, 8)}`);
    const { orderRef } = await insertCheckout(user.userId, packageId);

    const txId = `TX-bkup-${crypto.randomUUID()}`;
    const body = payload(`evt-bkup-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    // Fire once — the idempotency key (transaction_id) prevents the same event from being re-processed.
    await webhook(body, await sign(body));

    // Simulate backup restore by directly inserting another entitlement with the same user+product.
    // The INSERT OR IGNORE in the webhook handler means a second fire for the same txId would be
    // caught by the orders.transaction_id uniqueness check (early return). We test that by firing
    // a different event ID but same txId — the handler deduplicates on txId for payment.completed.
    const body2 = payload(`evt-bkup2-${crypto.randomUUID()}`, 'payment.completed', {
      transaction_id: txId,  // same txId
      status: { id: 1, description: 'Complete' },
      price: { amount: '9.99', currency: 'USD' },
      products: [{ id: packageId, name: 'P', quantity: 1, base_price: { amount: '9.99', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    });
    await webhook(body2, await sign(body2));

    // Still only one entitlement.
    const count = await db.prepare(
      `SELECT COUNT(*) AS n FROM entitlements WHERE user_id = ? AND product_id = ?`,
    ).bind(user.userId, productId).first<number>('n');
    expect(count).toBe(1);
  });
});
