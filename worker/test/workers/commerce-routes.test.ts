/**
 * Stage G — Commerce route isolation tests (parity COM-1, COM-3, COM-7, COM-11).
 * Covers: commerce_unavailable 503 when disabled, unauthenticated 401, staff-only 403.
 * Does not exercise the full Tebex flow (requires hosted + test store credentials).
 */
import { env } from 'cloudflare:workers';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { parseCommerceConfig } from '../../src/lib/commerce-config';
import type { createCommerceSessionResolver } from '../../src/lib/commerce-auth';
import { migrate } from './support/identity-fixtures';

beforeAll(async () => { await migrate(); });

// ─── Null resolver (no hosted identity runtime available in development) ──────

const nullResolver: ReturnType<typeof createCommerceSessionResolver> = async () => null;

const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(nullResolver)) });

const json = async (res: Response) => res.json() as Promise<{ error?: { code: number; type: string } }>;

function get(path: string, envOverride: object = env) {
  return app.fetch(new Request(`http://localhost/api/v2${path}`, { method: 'GET' }), envOverride);
}
function post(path: string, body: object = {}, envOverride: object = env) {
  return app.fetch(new Request(`http://localhost/api/v2${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }), envOverride);
}

// ─── Commerce disabled (all routes → 503) ────────────────────────────────────

describe('commerce disabled (fail-closed)', () => {
  const disabledRoutes = [
    ['GET',  '/account/orders'],
    ['GET',  '/account/entitlements'],
    ['POST', '/store/checkout'],
    ['GET',  '/admin/orders'],
    ['GET',  '/admin/refund-requests'],
  ] as const;

  for (const [method, path] of disabledRoutes) {
    it(`${method} ${path} → 503 commerce_unavailable when COMMERCE_ENABLED absent`, async () => {
      const req = new Request(`http://localhost/api/v2${path}`, { method, headers: { 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined });
      const res = await app.fetch(req, env); // base env — no COMMERCE_ENABLED
      expect(res.status).toBe(503);
      expect((await json(res)).error?.type).toBe('commerce_unavailable');
    });
  }
});

// ─── Unauthenticated (all customer/admin routes → 401) ───────────────────────

const commerceEnv = {
  ...env,
  COMMERCE_ENABLED:     'enabled' as unknown,
  TEBEX_SECRET_KEY:     'test-key' as unknown,
  TEBEX_WEBHOOK_SECRET: 'test-secret' as unknown,
};

describe('unauthenticated access (nullResolver)', () => {
  it('GET /account/orders → 401', async () => {
    const res = await get('/account/orders', commerceEnv);
    expect(res.status).toBe(401);
    expect((await json(res)).error?.type).toBe('unauthenticated');
  });

  it('GET /account/entitlements → 401', async () => {
    const res = await get('/account/entitlements', commerceEnv);
    expect(res.status).toBe(401);
  });

  it('POST /store/checkout → 401', async () => {
    const res = await post('/store/checkout', { items: [{ productSlug: 'test', quantity: 1 }] }, commerceEnv);
    expect(res.status).toBe(401);
  });

  it('GET /admin/orders → 401', async () => {
    const res = await get('/admin/orders', commerceEnv);
    expect(res.status).toBe(401);
  });

  it('GET /admin/refund-requests → 401', async () => {
    const res = await get('/admin/refund-requests', commerceEnv);
    expect(res.status).toBe(401);
  });
});

// ─── Staff-only routes → 403 for customer session ────────────────────────────

describe('customer cannot access admin routes (403)', () => {
  // Build an app that always resolves to a customer session.
  const customerResolver: ReturnType<typeof createCommerceSessionResolver> = async () =>
    ({ userId: 'user-cust-001', kind: 'customer' });
  const appWithCustomer = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(customerResolver)) });

  it('GET /admin/orders → 403 for customer', async () => {
    const res = await appWithCustomer.fetch(new Request('http://localhost/api/v2/admin/orders'), commerceEnv);
    expect(res.status).toBe(403);
    expect((await res.json() as { error?: { code: number; type: string } }).error?.type).toBe('forbidden');
  });

  it('GET /admin/refund-requests → 403 for customer', async () => {
    const res = await appWithCustomer.fetch(new Request('http://localhost/api/v2/admin/refund-requests'), commerceEnv);
    expect(res.status).toBe(403);
  });

  it('PATCH /admin/orders/:id/status → 403 for customer', async () => {
    const res = await appWithCustomer.fetch(new Request('http://localhost/api/v2/admin/orders/some-id/status', {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'review' }),
    }), commerceEnv);
    expect(res.status).toBe(403);
  });
});

// ─── Migration 0020 idempotency ───────────────────────────────────────────────

describe('migration 0020 schema', () => {
  it('commerce tables exist after migrate()', async () => {
    const tables = ['tebex_packages', 'product_packages', 'checkouts', 'orders', 'order_lines', 'entitlements', 'refund_requests', 'email_outbox', 'commerce_issues'];
    const { DB } = env as unknown as { DB: D1Database };
    for (const tbl of tables) {
      const row = await DB.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name=?`).bind(tbl).first<{ name: string }>();
      expect(row?.name, `table ${tbl}`).toBe(tbl);
    }
  });

  it('applies 0020 without error on empty replay', async () => {
    // applyD1Migrations is idempotent — already applied in beforeAll, running again is a no-op.
    const { applyD1Migrations } = await import('cloudflare:test') as { applyD1Migrations: (db: D1Database, m: unknown[]) => Promise<void> };
    const wEnv = env as unknown as { DB: D1Database; TEST_MIGRATIONS: unknown[] };
    await expect(applyD1Migrations(wEnv.DB, wEnv.TEST_MIGRATIONS)).resolves.not.toThrow();
  });
});

// ─── Production epoch safeguard (C-14 / restore detection) ───────────────────

describe('production epoch safeguard', () => {
  const baseEnv = {
    COMMERCE_ENABLED:     'enabled',
    TEBEX_SECRET_KEY:     'key-x',
    TEBEX_WEBHOOK_SECRET: 'secret-x',
    TEBEX_STORE_IDENT:    'public-x',
    ENVIRONMENT:          'production',
  };

  it("parseCommerceConfig throws when ENVIRONMENT=production and COMMERCE_DATA_EPOCH is 'initial'", () => {
    expect(() => parseCommerceConfig({ ...baseEnv, COMMERCE_DATA_EPOCH: 'initial' }))
      .toThrow(/COMMERCE_DATA_EPOCH/);
  });

  it("parseCommerceConfig throws when ENVIRONMENT=production and COMMERCE_DATA_EPOCH is unset (defaults to 'initial')", () => {
    expect(() => parseCommerceConfig(baseEnv)).toThrow(/COMMERCE_DATA_EPOCH/);
  });

  it('parseCommerceConfig succeeds when ENVIRONMENT=production and COMMERCE_DATA_EPOCH is explicit', () => {
    expect(() => parseCommerceConfig({ ...baseEnv, COMMERCE_DATA_EPOCH: '2026-12-16-v1' })).not.toThrow();
  });

  it("parseCommerceConfig allows 'initial' in development", () => {
    expect(() => parseCommerceConfig({ ...baseEnv, ENVIRONMENT: 'development', COMMERCE_DATA_EPOCH: 'initial' })).not.toThrow();
  });

  it("parseCommerceConfig allows 'initial' in preview", () => {
    expect(() => parseCommerceConfig({ ...baseEnv, ENVIRONMENT: 'preview', COMMERCE_DATA_EPOCH: 'initial' })).not.toThrow();
  });
});
