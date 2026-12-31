/** Synthetic products, payments and Tebex answers shared by the commerce tests. */
import { env } from 'cloudflare:workers';
import { parseCommerceConfig } from '../../../src/lib/commerce-config';
import { recordPaymentEvent } from '../../../src/lib/commerce-store';
import { registered, registerOf, type Register } from '../../../src/lib/decision-register';
import { quoteFor, SYNCED_AT } from './commerce-fixtures';
import { activeUser, db, registerDb, testKeys } from './identity-fixtures';

/** The real Tebex client. Requests stop at stubTebex(). */
export const liveEnv = {
  ...env, COMMERCE_ENABLED: 'enabled', TEBEX_SECRET_KEY: 'synthetic-private-key', TEBEX_WEBHOOK_SECRET: 'synthetic-webhook-secret',
  TEBEX_STORE_IDENT: 'public-token', TEBEX_PROJECT_ID: 'project-1', TEBEX_USE_MOCK: 'false',
};
export const mockEnv = { ...liveEnv, TEBEX_USE_MOCK: 'true' };
/** The register as the routes with mockEnv see it. */
export const register = (epoch = 'initial'): Register =>
  ({ ...registerOf({ ...mockEnv, REGISTER: registerDb } as Parameters<typeof registerOf>[0], parseCommerceConfig(mockEnv)!), epoch });
export const one = <T>(sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args).first<T>();
export const usd = (minor: number) => ({ amount: (minor / 100).toFixed(2), currency: 'USD' });

export async function product(options: { minor?: number; mapped?: boolean; delivery?: 'tebex' | 'site_file'; by?: string; syncedAt?: string } = {}) {
  const { minor = 999, mapped = true, delivery, by, syncedAt = new Date().toISOString() } = options;
  const productId = crypto.randomUUID();
  const packageId = String(1_000_000 + crypto.getRandomValues(new Uint32Array(1))[0]!);
  const slug = `item-${packageId}`;
  await db.batch([
    db.prepare(`INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents)
      VALUES (?, ?, 'Synthetic product', '', 'verified', 'published', ?, ?)`).bind(productId, slug, SYNCED_AT, minor),
    db.prepare(`INSERT INTO tebex_packages (package_id, name, base_minor, total_minor, currency, synced_at) VALUES (?, 'Package', ?, ?, 'USD', ?)`)
      .bind(packageId, minor, minor, syncedAt),
    ...(mapped ? [db.prepare('INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)').bind(productId, packageId)] : []),
    ...(delivery ? [db.prepare(`INSERT INTO product_rights (product_id, basis, reference, delivery, verified_by, verified_at) VALUES (?, 'own_work', 'Synthetic record', ?, ?, ?)`)
      .bind(productId, delivery, by, SYNCED_AT)] : []),
  ]);
  return { productId, packageId, slug, minor };
}

export const buyer = async () => (await activeUser(await testKeys())).userId;

/** A buyer at the payment page, and the payment Tebex would report. */
export async function sale(options: Parameters<typeof product>[0] & { userId?: string; registered?: boolean } = {}) {
  const userId = options.userId ?? await buyer();
  const item = await product({ ...options, by: options.by ?? userId });
  const orderRef = crypto.randomUUID();
  const checkoutId = crypto.randomUUID();
  const lines = await quoteFor(item.packageId);
  const insert = db.prepare(`INSERT INTO checkouts (id, order_ref, user_id, basket_ident, fingerprint, lines, status, expires_at, updated_at)
    VALUES (?, ?, ?, ?, 'fp', ?, 'redirected', '2099-01-01T00:00:00.000Z', ?)`)
    .bind(checkoutId, orderRef, userId, `basket-${item.packageId}`, lines, SYNCED_AT);
  // Registered like the real route does it, unless a test is about a checkout that is not.
  if (options.registered === false) await insert.run();
  else await registered(db, register(), { operation: checkoutId, action: 'checkout', actor: userId, refs: { checkout: checkoutId, ref: orderRef, user: userId, lines: JSON.parse(lines) as unknown } },
    (receipt) => db.batch([receipt, insert]));
  const tx = `tbx-${crypto.randomUUID()}`;
  const subject = (over: object = {}) => ({
    transaction_id: tx, status: { id: 1, description: 'Complete' }, price: usd(item.minor), price_paid: usd(item.minor),
    products: [{ id: Number(item.packageId), name: 'Package', quantity: 1, base_price: usd(item.minor), paid_price: usd(item.minor) }],
    custom: { order_ref: orderRef }, ...over,
  });
  /** `date` is when Tebex made the event. Without it a dispute cannot be ordered by arrival. */
  const event = (type: string, over?: object, date?: string) =>
    recordPaymentEvent(db, { eventId: `evt-${crypto.randomUUID()}`, type, payloadHash: 'a'.repeat(64), subject: subject(over), ...(date ? { date } : {}) });
  const order = () => one<{ id: string; status: string; user_id: string | null }>('SELECT id, status, user_id FROM orders WHERE transaction_id = ?', tx);
  const access = async () => (await db.prepare('SELECT status FROM entitlements WHERE user_id = ? AND product_id = ?')
    .bind(userId, item.productId).all<{ status: string }>()).results.map((r) => r.status);
  return { ...item, userId, orderRef, checkoutId, tx, subject, event, order, access };
}

export interface TebexCall { method: string; path: string; auth: string | null; body: Record<string, unknown> | null }
type Answer = (call: TebexCall) => unknown;

/**
 * Replaces the network for one test. Only Tebex addresses with an answer get one. A number is a
 * bare status, anything else is the JSON body. Returns the calls and the restore function.
 */
export function stubTebex(answers: Record<string, Answer>) {
  const calls: TebexCall[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (!['headless.tebex.io', 'checkout.tebex.io'].includes(url.hostname)) throw new Error(`no network in tests: ${url.hostname}`);
    const text = await request.text();
    const call = { method: request.method, path: url.pathname + url.search, auth: request.headers.get('authorization'), body: text ? JSON.parse(text) as Record<string, unknown> : null };
    calls.push(call);
    const key = Object.keys(answers).find((k) => `${call.method} ${url.pathname}`.startsWith(k));
    const answer = key ? answers[key]!(call) : 404;
    return typeof answer === 'number' ? new Response('{}', { status: answer }) : Response.json(answer);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

/** A basket as the Headless API documents it, driven by the calls it gets. */
export function basketStore() {
  const state = { ident: `bsk-${crypto.randomUUID()}`, custom: null as unknown, packages: [] as Array<{ id: number; in_basket: { quantity: number; price: number } }>,
    username: null as string | null, complete: false, prices: {} as Record<string, number>, checkout: 'https://pay.tebex.io/synthetic', signIn: 'https://ident.tebex.io/login/synthetic' };
  const basket = () => ({ data: {
    ident: state.ident, complete: state.complete, username: state.username, username_id: null, currency: 'USD', custom: state.custom,
    packages: state.packages, links: state.complete ? [] : { checkout: state.checkout },
  } });
  const answers: Record<string, Answer> = {
    'POST /api/accounts/public-token/baskets': ({ body }) => { state.custom = body!.custom; return basket(); },
    [`GET /api/accounts/public-token/baskets/${state.ident}/auth`]: () => [{ name: 'FiveM', url: state.signIn }],
    [`GET /api/accounts/public-token/baskets/${state.ident}`]: () => basket(),
    [`POST /api/baskets/${state.ident}/packages`]: ({ body }) => {
      if (!state.username) return 422;
      const id = String(body!.package_id);
      state.packages.push({ id: Number(id), in_basket: { quantity: Number(body!.quantity), price: state.prices[id]! } });
      return basket();
    },
  };
  return { state, answers };
}
