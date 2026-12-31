/**
 * Stage G — Tebex webhook security tests (parity COM-4, H2, H3).
 * Covers: source IP gate, HMAC-SHA256 signature verification, idempotency,
 * payment.completed order/entitlement creation, payment.refunded revocation.
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { migrate, db, testKeys, activeUser } from './support/identity-fixtures';

// ─── Setup ───────────────────────────────────────────────────────────────────

beforeAll(async () => { await migrate(); });

const WEBHOOK_SECRET = 'test-webhook-secret-32-bytes-long!';
const SECRET_KEY     = 'test-secret-key';
const TEBEX_IP       = '18.209.80.3';
const OTHER_IP       = '1.2.3.4';
const ENDPOINT       = 'http://localhost/api/v2/webhooks/tebex';

/** Commerce env overlay — identical shape to AppEnv Bindings */
const commerceEnv = {
  ...env,
  COMMERCE_ENABLED:     'enabled' as unknown,
  TEBEX_SECRET_KEY:     SECRET_KEY as unknown,
  TEBEX_WEBHOOK_SECRET: WEBHOOK_SECRET as unknown,
};

const app = createApp({ register: (a) => a.route('/api/v2/webhooks', webhookTebexRoutes()) });

/** Compute HMAC-SHA256(key, hexSHA256(body)) — mirrors the handler. */
async function sign(body: string, secret = WEBHOOK_SECRET): Promise<string> {
  const bodyBuf = new TextEncoder().encode(body);
  const hash    = await crypto.subtle.digest('SHA-256', bodyBuf);
  const hex     = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  const key     = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig     = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(hex));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function post(ip: string, body: string, sig: string, envOverride: object = commerceEnv) {
  return app.fetch(
    new Request(ENDPOINT, {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip, 'x-signature': sig, 'content-type': 'application/json' },
      body,
    }),
    envOverride,
  );
}

function payload(eventId: string, type: string, subject: object = {}) {
  return JSON.stringify({ id: eventId, type, date: '2026-12-16T00:00:00Z', subject });
}

// ─── Source IP gate (security invariant) ─────────────────────────────────────

describe('source IP gate (COM-4)', () => {
  it('returns 404 for non-Tebex IPs regardless of signature', async () => {
    const body = payload('evt-ip-1', 'payment.completed');
    const res  = await post(OTHER_IP, body, await sign(body));
    expect(res.status).toBe(404);
  });

  it('accepts both documented Tebex source IPs', async () => {
    for (const ip of ['18.209.80.3', '54.87.231.232']) {
      const body = payload(`evt-ip-${ip}`, 'payment.declined', { transaction_id: `TX-ip-${ip}`, price: { amount: '1.00', currency: 'USD' } });
      const res  = await post(ip, body, await sign(body));
      expect(res.status, `IP ${ip}`).toBe(200);
    }
  });

  it('returns 404 when cf-connecting-ip is missing', async () => {
    const body = payload('evt-ip-miss', 'payment.declined');
    const res  = await app.fetch(
      new Request(ENDPOINT, { method: 'POST', headers: { 'x-signature': await sign(body) }, body }),
      commerceEnv,
    );
    expect(res.status).toBe(404);
  });
});

// ─── Commerce disabled (fail-closed) ─────────────────────────────────────────

describe('commerce disabled (COM-4 fail-closed)', () => {
  it('returns 503 when COMMERCE_ENABLED is absent', async () => {
    const body = payload('evt-dis-1', 'payment.completed');
    // env without commerce vars — only DB is passed
    const res = await app.fetch(
      new Request(ENDPOINT, {
        method: 'POST',
        headers: { 'cf-connecting-ip': TEBEX_IP, 'x-signature': await sign(body), 'content-type': 'application/json' },
        body,
      }),
      env, // base env — no COMMERCE_ENABLED
    );
    expect(res.status).toBe(503);
  });
});

// ─── HMAC signature verification (COM-4) ────────────────────────────────────

describe('HMAC signature verification (COM-4)', () => {
  it('rejects a wrong signature', async () => {
    const body = payload('evt-sig-bad', 'payment.declined', { transaction_id: 'TX-sig-bad', price: { amount: '1.00', currency: 'USD' } });
    const res  = await post(TEBEX_IP, body, 'deadbeefdeadbeef');
    expect(res.status).toBe(400);
  });

  it('rejects a signature computed with a different secret', async () => {
    const body = payload('evt-sig-wr', 'payment.declined', { transaction_id: 'TX-sig-wr', price: { amount: '1.00', currency: 'USD' } });
    const badSig = await sign(body, 'wrong-secret');
    const res = await post(TEBEX_IP, body, badSig);
    expect(res.status).toBe(400);
  });

  it('accepts a correctly signed payload', async () => {
    const body = payload('evt-sig-ok', 'payment.declined', { transaction_id: 'TX-sig-ok', price: { amount: '1.00', currency: 'USD' } });
    const res  = await post(TEBEX_IP, body, await sign(body));
    expect(res.status).toBe(200);
  });
});

// ─── Idempotency (COM-4, H3) ──────────────────────────────────────────────────

describe('idempotency (H3)', () => {
  it('processes a new event and marks it; replays return duplicate:true', async () => {
    const eventId = `evt-idem-${crypto.randomUUID()}`;
    const txId    = `TX-idem-${crypto.randomUUID()}`;
    const body    = payload(eventId, 'payment.declined', { transaction_id: txId, price: { amount: '5.00', currency: 'USD' } });
    const sig     = await sign(body);

    const first  = await post(TEBEX_IP, body, sig);
    expect(first.status).toBe(200);
    const firstJson = await first.json() as { data: { received: boolean; duplicate?: boolean } };
    expect(firstJson.data.received).toBe(true);
    expect(firstJson.data.duplicate).toBeFalsy();

    const second = await post(TEBEX_IP, body, sig);
    expect(second.status).toBe(200);
    const secondJson = await second.json() as { data: { received: boolean; duplicate: boolean } };
    expect(secondJson.data.duplicate).toBe(true);
  });
});

// ─── payment.completed → order + entitlements (COM-5) ────────────────────────

describe('payment.completed handler (COM-5)', () => {
  it('creates an order and order_lines atomically', async () => {
    // Insert fixture data with the correct schema.
    const productId = crypto.randomUUID();
    const packageId = `pkg-comp-${crypto.randomUUID().slice(0, 8)}`;
    const syncedAt  = '2026-12-16T00:00:00.000Z';
    await db.batch([
      db.prepare(
        `INSERT INTO products (id, slug, title, description, rights_status, price_cents)
         VALUES (?, ?, 'Test Product', '', 'verified', 500)`,
      ).bind(productId, `test-product-${packageId}`),
      db.prepare(
        `INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at)
         VALUES (?, 'Test Package', 500, 500, 'USD', ?)`,
      ).bind(packageId, syncedAt),
      db.prepare(`INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)`).bind(productId, packageId),
    ]);

    const eventId = `evt-comp-${crypto.randomUUID()}`;
    const txId    = `TX-comp-${crypto.randomUUID()}`;

    // No checkout: recorded for a person to check, never paid, and no access.
    const subject = {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '5.00', currency: 'USD' },
      products: [{ id: packageId, name: 'Test Product', quantity: 1, base_price: { amount: '5.00', currency: 'USD' } }],
    };
    const body = payload(eventId, 'payment.completed', subject);
    const res  = await post(TEBEX_IP, body, await sign(body));
    expect(res.status).toBe(200);

    // Verify order created.
    const order = await db.prepare('SELECT * FROM orders WHERE transaction_id = ?').bind(txId).first<{ status: string; total_minor: number; user_id: string | null }>();
    expect(order).not.toBeNull();
    expect(order!.status).toBe('review');
    expect(order!.total_minor).toBe(500);
    expect(order!.user_id).toBeNull();

    // The line names the package Tebex sold. Without a checkout nobody knows which product that was, and
    // today's mapping is no proof of it (MP32A contract E).
    const lines = await db.prepare(
      `SELECT ol.package_id, ol.product_id, ol.paid_minor
       FROM order_lines ol JOIN orders o ON o.id = ol.order_id WHERE o.transaction_id = ?`,
    ).bind(txId).all<{ package_id: string; product_id: string | null; paid_minor: number }>();
    expect(lines.results).toHaveLength(1);
    expect(lines.results[0]!.package_id).toBe(packageId);
    expect(lines.results[0]!.product_id).toBeNull();
    expect(lines.results[0]!.paid_minor).toBe(500);
  });
});

// ─── Bug 1 regression: checkout_id must be checkouts.id PK, not order_ref ────

describe('Bug 1 regression — checkout_id FK correctness', () => {
  it('stores checkouts.id (PK) in orders.checkout_id, not order_ref', async () => {
    const keys     = await testKeys();
    const user     = await activeUser(keys);
    const userId   = user.userId;

    const checkoutPk = crypto.randomUUID();
    const orderRef   = crypto.randomUUID();
    const syncedAt   = '2026-12-16T00:00:00.000Z';
    const packageId4 = `pkg-b1-${crypto.randomUUID().slice(0, 8)}`;
    const productId4 = crypto.randomUUID();

    await db.batch([
      db.prepare(
        `INSERT INTO products (id, slug, title, description, rights_status, price_cents)
         VALUES (?, ?, 'Bug1 Product', '', 'verified', 100)`,
      ).bind(productId4, `bug1-prod-${packageId4}`),
      db.prepare(
        `INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at)
         VALUES (?, 'Bug1 Pkg', 100, 100, 'USD', ?)`,
      ).bind(packageId4, syncedAt),
      db.prepare(`INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)`).bind(productId4, packageId4),
      db.prepare(
        `INSERT INTO checkouts (id, order_ref, user_id, fingerprint, lines, status, expires_at, updated_at)
         VALUES (?, ?, ?, 'fp-bug1', '[]', 'redirected', '2099-01-01T00:00:00.000Z', '2026-12-16T00:00:00.000Z')`,
      ).bind(checkoutPk, orderRef, userId),
    ]);

    const eventId = `evt-b1-${crypto.randomUUID()}`;
    const txId    = `TX-b1-${crypto.randomUUID()}`;
    const subject = {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '1.00', currency: 'USD' },
      products: [{ id: packageId4, name: 'Bug1 Product', quantity: 1, base_price: { amount: '1.00', currency: 'USD' } }],
      custom: { order_ref: orderRef },
    };
    const body = payload(eventId, 'payment.completed', subject);
    const res  = await post(TEBEX_IP, body, await sign(body));
    expect(res.status).toBe(200);

    const order = await db.prepare('SELECT checkout_id, user_id FROM orders WHERE transaction_id = ?').bind(txId).first<{ checkout_id: string | null; user_id: string | null }>();
    expect(order).not.toBeNull();
    expect(order!.user_id).toBe(userId);
    // checkout_id must equal checkouts.id (PK), NOT order_ref.
    expect(order!.checkout_id).toBe(checkoutPk);
    expect(order!.checkout_id).not.toBe(orderRef);
  });
});

// ─── payment.refunded → order status updated (COM-6) ─────────────────────────

describe('payment.refunded handler (COM-6)', () => {
  it('updates order status to refunded', async () => {
    const eventIdPay = `evt-ref-pay-${crypto.randomUUID()}`;
    const eventIdRef = `evt-ref-${crypto.randomUUID()}`;
    const txId       = `TX-ref-${crypto.randomUUID()}`;
    const syncedAt   = '2026-12-16T00:00:00.000Z';
    const packageId3 = `pkg-rfnd-${crypto.randomUUID().slice(0, 8)}`;
    const productId3 = crypto.randomUUID();

    await db.batch([
      db.prepare(
        `INSERT INTO products (id, slug, title, description, rights_status, price_cents)
         VALUES (?, ?, 'Refund Product', '', 'verified', 100)`,
      ).bind(productId3, `refund-prod-${packageId3}`),
      db.prepare(
        `INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at)
         VALUES (?, 'Refund Pkg', 100, 100, 'USD', ?)`,
      ).bind(packageId3, syncedAt),
      db.prepare(`INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)`).bind(productId3, packageId3),
    ]);

    // Fire payment.completed first (no user so no entitlements).
    const bodyPay = payload(eventIdPay, 'payment.completed', {
      transaction_id: txId,
      status: { id: 1, description: 'Complete' },
      price: { amount: '1.00', currency: 'USD' },
      products: [{ id: packageId3, name: 'Refund Product', quantity: 1, base_price: { amount: '1.00', currency: 'USD' } }],
    });
    const resPay = await post(TEBEX_IP, bodyPay, await sign(bodyPay));
    expect(resPay.status).toBe(200);

    // No checkout, so it waits for review. A refund must still close it.
    const orderBefore = await db.prepare('SELECT status FROM orders WHERE transaction_id = ?').bind(txId).first<{ status: string }>();
    expect(orderBefore!.status).toBe('review');

    // Fire payment.refunded.
    const bodyRef = payload(eventIdRef, 'payment.refunded', {
      transaction_id: txId,
      status: { id: 2, description: 'Refunded' },
      price: { amount: '1.00', currency: 'USD' },
    });
    const res = await post(TEBEX_IP, bodyRef, await sign(bodyRef));
    expect(res.status).toBe(200);

    const orderAfter = await db.prepare('SELECT status FROM orders WHERE transaction_id = ?').bind(txId).first<{ status: string }>();
    expect(orderAfter!.status).toBe('refunded');
  });
});
