/**
 * Commerce routes (Phase 5; parity COM-1 to COM-11). PHASE5_COMMERCE_ARCHITECTURE §4, §7, §9, §10.
 * The staff half is admin-commerce.ts.
 *
 * Sessions arrive through CommerceSessionResolver (lib/commerce-auth), because
 * identity-security.test.ts forbids identity internals in routes/*.ts.
 *
 * Public:
 *   GET    /store/quote?items=a,b          current prices and availability, and what you own when signed in
 *
 * Customer (active session; every write also needs the site Origin and the session's CSRF token):
 *   POST   /store/checkout                 start or resume a Tebex checkout
 *   POST   /store/checkout/:ref/continue   after the sign-in at Tebex: fill and check the basket
 *   GET    /store/checkout/status/:ref     poll a checkout
 *   GET    /account/orders, /account/orders/:id
 *   GET    /account/entitlements
 *   GET    /account/cases                  orders being checked, and what this account reported
 *   POST   /account/cases                  "I paid, but the order is not in my account"
 *   POST   /account/orders/:id/refund      request only, the refund itself happens in Tebex
 *   GET    /account/products/:slug/access  what this account may do with a product
 *   POST   /account/products/:slug/download  a link for one download, valid for 5 minutes
 *   GET    /downloads/:token               the file itself
 *
 * Everything answers 503 unless commerce is enabled and the database is reconciled (commerce-restore).
 */

import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { isRefundRequestEligible, type OrderStatus } from '../domain/orders';
import type { QuotedLine } from '../domain/payment-check';
import { formatMoney } from '../domain/pricing';
import type { CommerceSessionResolver } from '../lib/commerce-auth';
import { basketProblems, ownedProducts, sellableProducts, type SellableRules } from '../lib/commerce-catalogue';
import { assertStatement, isRace } from '../lib/commerce-store';
import type { CommerceConfig } from '../lib/commerce-config';
import { heldProducts, paymentBlocked } from '../lib/commerce-checkout';
import { caseStatements, newReference } from '../lib/commerce-cases';
import { untilClosed } from '../lib/commerce-restore';
import { lostRefund } from '../lib/commerce-settlement';
import { legalComplete } from '../lib/legal-store';
import { finish, registerDown, registered, type Register } from '../lib/decision-register';
import { COMMERCE_TARGETS } from '../domain/staff-policy';
import { ApiError, MESSAGES } from '../lib/errors';
import { createTebexClient, type SignInLink, type TebexBasket, type TebexClient } from '../lib/tebex-headless';
import { adminCommerceRoutes } from './admin-commerce';
import { invalid, notFound, openCommerce, readBody, requireWrite, signedIn } from './commerce-shared';

const CHECKOUT_TTL_MS = 30 * 60 * 1000;
const MAX_CHECKOUTS_PER_HOUR = 20;
const MAX_CART = 10;
const DOWNLOAD_TTL_MS = 5 * 60 * 1000;
const MAX_DOWNLOADS_PER_HOUR = 20;
const MAX_CLAIMS_PER_DAY = 10;
const SLUG = /^[a-z0-9-]{1,200}$/;

const startAgain = (message: string) => new ApiError(409, 'checkout_conflict', message);
const paymentDown = () => new ApiError(503, 'service_unavailable', 'The payment service is not available. Nothing was charged.');
const deliveryDown = () => new ApiError(503, 'delivery_unavailable', 'File delivery is not available');

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

const rulesOf = (c: Context<AppEnv>, commerce: CommerceConfig): SellableRules =>
  ({ environment: c.get('config').environment, useMock: commerce.useMock });

/** A paid order, or one that a case holds. Being checked does not take the right to ask away. */
const mayRequestRefund = (order: { status: OrderStatus; held: number }) =>
  isRefundRequestEligible(order) || (order.held === 1 && ['review', 'disputed'].includes(order.status));

interface OpenCheckout { id: string; orderRef: string; basket: string; lines: QuotedLine[] }
/** Where the buyer goes next: the sign-in at Tebex, or the payment page. */
type NextStep = { orderRef: string; checkoutUrl: string } | { orderRef: string; signIn: SignInLink[] };

// ─── Route factory ────────────────────────────────────────────────────────────

export function commerceRoutes(sessionResolver: CommerceSessionResolver): Hono<AppEnv> {
  const h = new Hono<AppEnv>();
  const open = signedIn(sessionResolver);

  // ── Prices ────────────────────────────────────────────────────────────────

  // The cart lives in the browser. This says what its products cost and whether they can be bought now.
  h.get('/store/quote', async (c) => {
    const { commerce, db } = await openCommerce(c);
    const slugs = [...new Set((c.req.query('items') ?? '').split(',').filter(Boolean))];
    if (slugs.length === 0 || slugs.length > MAX_CART || !slugs.every((slug) => SLUG.test(slug))) {
      throw invalid({ items: `Ask for 1 to ${MAX_CART} products` });
    }
    const session = await sessionResolver(c);
    const sellable = await sellableProducts(db, slugs, rulesOf(c, commerce), new Date());
    const owned = session ? await ownedProducts(db, session.userId, slugs) : new Set<string>();
    const items = slugs.map((slug) => {
      const product = sellable.get(slug);
      return {
        slug,
        available: product !== undefined,
        owned: owned.has(slug),
        ...(product ? { title: product.title, priceMinor: product.baseMinor, price: formatMoney(product.baseMinor, product.currency), currency: product.currency } : {}),
      };
    });
    const buyable = slugs.filter((slug) => !owned.has(slug)).flatMap((slug) => sellable.get(slug) ?? []);
    const currencies = new Set(buyable.map((p) => p.currency));
    return c.json({
      data: {
        signedIn: session !== null,
        items,
        // Tebex adds the tax of the buyer's country on its own page.
        total: currencies.size === 1 ? formatMoney(buyable.reduce((sum, p) => sum + p.baseMinor, 0), buyable[0]!.currency) : null,
      },
    });
  });

  // ── Checkout initiation ──────────────────────────────────────────────────

  async function abandon(db: D1Database, id: string): Promise<void> {
    await db.prepare(`UPDATE checkouts SET status = 'abandoned', updated_at = ? WHERE id = ? AND status = 'open'`)
      .bind(new Date().toISOString(), id).run();
  }

  async function requireRecorded(db: D1Database, register: Register, id: string): Promise<void> {
    let recorded: boolean;
    try {
      recorded = await finish(db, register, id);
    } catch {
      throw registerDown();
    }
    if (recorded) return;
    await abandon(db, id);
    throw startAgain('This checkout is closed. Start again.');
  }

  /**
   * Moves an open checkout one step on. Packages are added after the sign-in, which FiveM products
   * need, and the buyer only gets a payment address for a basket that is exactly the quoted one.
   * Nobody can pay for a checkout that the decision register does not hold.
   */
  async function requirePayable(c: Context<AppEnv>, db: D1Database, row: { id: string; order_ref: string }) {
    const blocked = await paymentBlocked(db, row, c.get('config').environment);
    if (blocked === 'legal') throw new ApiError(503, 'legal_unpublished', 'Purchases are paused until all policies and contact details are available.');
    if (blocked) throw startAgain('This payment is being checked. Check your orders or contact support before paying again.');
  }

  async function advance(c: Context<AppEnv>, db: D1Database, register: Register, tebex: TebexClient, checkout: OpenCheckout, returnUrl: string, created?: TebexBasket): Promise<NextStep> {
    await requireRecorded(db, register, checkout.id);
    const row = { id: checkout.id, order_ref: checkout.orderRef };
    await requirePayable(c, db, row);
    let filled: TebexBasket;
    try {
      const basket = created ?? await tebex.getBasket(checkout.basket);
      if (!basket.signedIn) {
        const signIn = await tebex.signInLinks(checkout.basket, returnUrl);
        if (signIn.length > 0) {
          await requirePayable(c, db, row);
          return { orderRef: checkout.orderRef, signIn };
        }
      }
      // A repeated request finds the packages of the first one already there.
      const present = new Set(basket.packages.map((p) => p.packageId));
      for (const line of checkout.lines) if (!present.has(line.packageId)) await tebex.addPackage(checkout.basket, line);
      filled = await tebex.getBasket(checkout.basket);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw paymentDown();
    }
    if (basketProblems(filled, checkout.lines, checkout.orderRef).length > 0 || !filled.checkoutUrl) {
      await abandon(db, checkout.id);
      throw startAgain('The basket no longer matches these prices. Nothing was charged. Start the checkout again.');
    }
    const moved = await db.prepare(
      `UPDATE checkouts SET status = 'redirected', checkout_url = ?, updated_at = ? WHERE id = ? AND status IN ('open', 'redirected')`,
    ).bind(filled.checkoutUrl, new Date().toISOString(), checkout.id).run().catch((error: unknown) => {
      if (isRace(error)) throw startAgain('This payment is being checked. Contact support before paying again.');
      throw error;
    });
    if (moved.meta.changes !== 1) throw startAgain('This checkout is closed. Start again.');
    await requirePayable(c, db, row);
    return { orderRef: checkout.orderRef, checkoutUrl: filled.checkoutUrl };
  }

  /** The current quote for these products. Throws when one cannot be bought by this account. */
  async function quoteFor(c: Context<AppEnv>, commerce: CommerceConfig, db: D1Database, userId: string, slugs: string[]): Promise<QuotedLine[]> {
    const sellable = await sellableProducts(db, slugs, rulesOf(c, commerce), new Date());
    const missing = slugs.filter((slug) => !sellable.has(slug));
    if (missing.length > 0) throw invalid(Object.fromEntries(missing.map((slug) => [slug, 'Product is not available for purchase'])));
    // A suspended row belongs to an open dispute. Selling it again would only cause a second one.
    if ((await ownedProducts(db, userId, slugs)).size > 0) throw new ApiError(422, 'already_owned', 'You already own this product');
    const quote = [...sellable.values()].map((p): QuotedLine => ({
      packageId: p.packageId, productId: p.id, quantity: 1, baseMinor: p.baseMinor, unitMinor: p.totalMinor, currency: p.currency,
    }));
    if (new Set(quote.map((l) => l.currency)).size !== 1) throw invalid({ items: 'These products cannot be bought together' });
    return quote.sort((a, b) => (a.packageId < b.packageId ? -1 : 1));
  }

  async function requireBuyer(db: D1Database, session: { userId: string; closing?: boolean }): Promise<void> {
    const buyer = await db.prepare(
      `SELECT 1 AS ok FROM users u WHERE u.id = ? AND u.status = 'active' AND u.email_verified_at IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.cancelled_at IS NULL)`,
    ).bind(session.userId).first();
    if (!buyer || session.closing) throw new ApiError(403, 'account_pending_deletion', 'This account cannot make purchases');
  }

  const returnUrl = (origin: string, orderRef: string, status: string) => `${origin}/account/checkout?ref=${orderRef}&status=${status}`;

  h.post('/store/checkout', async (c) => {
    const { commerce, session, db, register } = await open(c);
    await requireWrite(c, session);
    const userId = session.userId;

    // Strict: return URLs are fixed by this site, so a body that names one is refused.
    // quantity is locked to 1 (C-10): the Tebex basket API accepts larger values, but FiveM products
    // are one-time purchases. Until Tebex quantity semantics for FiveM package licenses are confirmed
    // against a test store, this site sells exactly one unit per product per checkout.
    const { items } = await readBody(c, z.strictObject({
      items: z.array(z.strictObject({
        productSlug: z.string().min(1).max(200),
        quantity: z.literal(1).default(1),
      })).min(1).max(MAX_CART),
    }), (error) => ({ items: error.issues.map((i) => i.message).join('; ') }));
    const slugs = items.map((i) => i.productSlug);
    if (new Set(slugs).size !== slugs.length) throw invalid({ items: 'Each product can be bought once' });

    const origin = c.get('config').siteOrigin;
    if (!origin) throw new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
    // Nobody buys without terms, a refund policy and a contact that can be read.
    if (!await legalComplete(db, new Date(), c.get('config').environment)) {
      throw new ApiError(503, 'legal_unpublished', 'Purchases open once the terms, the refund policy and the contact page are published');
    }
    await requireBuyer(db, session);
    const quote = await quoteFor(c, commerce, db, userId, slugs);
    if ((await heldProducts(db, userId, quote.map((line) => line.productId))).length) {
      throw startAgain('An earlier payment for this product is being checked. Contact support before paying again.');
    }
    const lines = JSON.stringify(quote);
    const fingerprint = await sha256Hex(`${userId}|${lines}`);
    const now = new Date();
    const tebex = createTebexClient(commerce);

    // Same buyer, same products, same prices: continue the basket that is already open.
    const current = await db.prepare(
      `SELECT id, order_ref, basket_ident, status, checkout_url FROM checkouts
       WHERE user_id = ? AND fingerprint = ? AND status IN ('open', 'redirected') AND expires_at > ? AND basket_ident IS NOT NULL
         AND EXISTS (SELECT 1 FROM commerce_receipts r WHERE r.operation = checkouts.id AND r.state <> 'barred')
       ORDER BY created_at DESC LIMIT 1`,
    ).bind(userId, fingerprint, now.toISOString())
      .first<{ id: string; order_ref: string; basket_ident: string; status: string; checkout_url: string | null }>();
    if (current?.status === 'redirected' && current.checkout_url) {
      await requireRecorded(db, register, current.id);
      await requirePayable(c, db, current);
      return c.json({ data: { orderRef: current.order_ref, checkoutUrl: current.checkout_url } });
    }
    if (current) {
      const checkout = { id: current.id, orderRef: current.order_ref, basket: current.basket_ident, lines: quote };
      return c.json({ data: await advance(c, db, register, tebex, checkout, returnUrl(origin, current.order_ref, 'signin')) });
    }

    const recent = await db.prepare('SELECT COUNT(*) AS n FROM checkouts WHERE user_id = ? AND created_at > ?')
      .bind(userId, new Date(now.getTime() - 3600_000).toISOString()).first<number>('n');
    if ((recent ?? 0) >= MAX_CHECKOUTS_PER_HOUR) {
      throw new ApiError(429, 'rate_limited', 'Too many checkouts. Please wait and try again.');
    }

    const orderRef = crypto.randomUUID();
    let basket: TebexBasket;
    try {
      // The random reference and the buyer's IP address, which Tebex requires. No name, email or account ID.
      basket = await tebex.createBasket({
        completeUrl: returnUrl(origin, orderRef, 'complete'),
        cancelUrl: returnUrl(origin, orderRef, 'cancel'),
        orderRef,
        ipAddress: c.req.header('cf-connecting-ip') ?? '127.0.0.1',
      });
    } catch {
      throw paymentDown();
    }
    const checkout = { id: crypto.randomUUID(), orderRef, basket: basket.basketIdent, lines: quote };
    // First the register, so it names the buyer and the products before anybody can pay (MP32A contract F).
    await registered(db, register, {
      operation: checkout.id, action: 'checkout', actor: userId, at: now.toISOString(), refs: { checkout: checkout.id, ref: orderRef, user: userId, lines: quote },
    }, (receipt) => untilClosed(db.batch([receipt,
      assertStatement(db, `NOT EXISTS (SELECT 1 FROM checkouts WHERE user_id = ? AND fingerprint = ?
        AND status IN ('open', 'redirected') AND expires_at > ? AND basket_ident IS NOT NULL)`, userId, fingerprint, now.toISOString()), db.prepare(
      `INSERT INTO checkouts (id, order_ref, user_id, basket_ident, fingerprint, lines, status, expires_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
    ).bind(checkout.id, orderRef, userId, checkout.basket, fingerprint, lines,
      new Date(now.getTime() + CHECKOUT_TTL_MS).toISOString(), now.toISOString(), now.toISOString())]))).catch((error: unknown) => {
      if (isRace(error)) throw startAgain('A checkout is already open. Retry to continue the existing basket.');
      throw error;
    });
    return c.json({ data: await advance(c, db, register, tebex, checkout, returnUrl(origin, orderRef, 'signin'), basket) }, 201);
  });

  // ── After the sign-in at Tebex ───────────────────────────────────────────

  h.post('/store/checkout/:orderRef/continue', async (c) => {
    const { commerce, session, db, register } = await open(c);
    await requireWrite(c, session);
    await readBody(c, z.strictObject({}));
    const origin = c.get('config').siteOrigin;
    if (!origin) throw new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
    const row = await db.prepare(
      `SELECT id, order_ref, basket_ident, status, checkout_url, lines, expires_at,
         (SELECT json_group_array(p.slug) FROM json_each(checkouts.lines) l JOIN products p ON p.id = l.value ->> 'productId') AS slugs
       FROM checkouts WHERE order_ref = ? AND user_id = ?`,
    ).bind(c.req.param('orderRef'), session.userId).first<{
      id: string; order_ref: string; basket_ident: string | null; status: string; checkout_url: string | null; lines: string; expires_at: string; slugs: string;
    }>();
    if (!row) throw notFound();
    const usable = ['open', 'redirected'].includes(row.status) && row.expires_at > new Date().toISOString() && row.basket_ident;
    if (!usable) throw startAgain('This checkout is closed. Start again.');
    await requireBuyer(db, session);
    await requireRecorded(db, register, row.id);
    await requirePayable(c, db, row);
    if (row.status === 'redirected' && row.checkout_url) return c.json({ data: { orderRef: row.order_ref, checkoutUrl: row.checkout_url } });

    // Time passed at Tebex: the same products must still be on sale at the same prices.
    const quote = await quoteFor(c, commerce, db, session.userId, JSON.parse(row.slugs) as string[]);
    if (JSON.stringify(quote) !== row.lines) {
      await abandon(db, row.id);
      throw startAgain('A price changed since you started. Nothing was charged. Start the checkout again.');
    }
    const checkout = { id: row.id, orderRef: row.order_ref, basket: row.basket_ident!, lines: quote };
    return c.json({ data: await advance(c, db, register, createTebexClient(commerce), checkout, returnUrl(origin, row.order_ref, 'signin')) });
  });

  // ── Checkout status ──────────────────────────────────────────────────────

  h.get('/store/checkout/status/:orderRef', async (c) => {
    const { session, db } = await open(c);
    const row = await db.prepare(
      `SELECT h.id, h.order_ref, h.status, h.checkout_url, h.expires_at, o.id AS order_id, s.shown AS order_status
       FROM checkouts h LEFT JOIN orders o ON o.checkout_id = h.id LEFT JOIN order_standing s ON s.order_id = o.id WHERE h.order_ref = ? AND h.user_id = ?
       ORDER BY o.status = 'declined', s.shown <> 'paid', o.created_at DESC LIMIT 1`, // a failed attempt never hides the payment
    ).bind(c.req.param('orderRef'), session.userId).first<{
      id: string; order_ref: string; status: string; checkout_url: string | null; expires_at: string; order_id: string | null; order_status: string | null;
    }>();
    if (!row) throw notFound();
    return c.json({
      data: {
        checkoutStatus: row.status,
        checkoutUrl: row.checkout_url && row.status === 'redirected' && row.expires_at > new Date().toISOString()
          && !await paymentBlocked(db, row, c.get('config').environment) ? row.checkout_url : null,
        expired: row.expires_at <= new Date().toISOString(),
        order: row.order_id ? { id: row.order_id, status: row.order_status } : null,
      },
    });
  });

  // ── Customer: order history ───────────────────────────────────────────────

  h.get('/account/orders', async (c) => {
    const { session, db } = await open(c);

    const rows = await db.prepare(
      `SELECT o.id, o.transaction_id, s.shown AS status, s.reference, o.currency, o.total_minor, o.created_at
       FROM orders o JOIN order_standing s ON s.order_id = o.id WHERE o.user_id = ? ORDER BY o.created_at DESC LIMIT 50`,
    ).bind(session.userId).all<{
      id: string; transaction_id: string; status: string; reference: string | null;
      currency: string; total_minor: number; created_at: string;
    }>();

    return c.json({
      data: (rows.results ?? []).map((r) => ({
        id:            r.id,
        transactionId: r.transaction_id,
        status:        r.status,
        caseReference: r.reference,
        // An amount that is being checked is not shown as what was paid.
        total:         r.reference ? null : formatMoney(r.total_minor, r.currency),
        createdAt:     r.created_at,
      })),
    });
  });

  h.get('/account/orders/:id', async (c) => {
    const { session, db } = await open(c);

    const order = await db.prepare(
      `SELECT o.id, o.transaction_id, o.status, s.shown, s.held, s.reference, o.currency, o.total_minor, o.tax_minor, o.created_at
       FROM orders o JOIN order_standing s ON s.order_id = o.id WHERE o.id = ? AND o.user_id = ?`,
    ).bind(c.req.param('id'), session.userId).first<{
      id: string; transaction_id: string; status: OrderStatus; shown: string; held: number; reference: string | null;
      currency: string; total_minor: number; tax_minor: number; created_at: string;
    }>();
    if (!order) throw notFound();

    const lines = await db.prepare(
      `SELECT ol.package_id, ol.title_snap, ol.quantity, ol.paid_minor, p.slug
       FROM order_lines ol LEFT JOIN products p ON p.id = ol.product_id
       WHERE ol.order_id = ?`,
    ).bind(order.id).all<{
      package_id: string; title_snap: string; quantity: number; paid_minor: number; slug: string | null;
    }>();

    const refundReq = await db.prepare(
      `SELECT status FROM refund_requests WHERE order_id = ?`,
    ).bind(order.id).first<{ status: string }>();

    return c.json({
      data: {
        id:            order.id,
        transactionId: order.transaction_id,
        status:        order.shown,
        caseReference: order.reference,
        total:         order.reference ? null : formatMoney(order.total_minor, order.currency),
        tax:           order.reference ? null : formatMoney(order.tax_minor, order.currency),
        createdAt:     order.created_at,
        canRefund:     mayRequestRefund(order) && !refundReq && !await lostRefund(db, order.transaction_id),
        refundStatus:  refundReq?.status ?? null,
        lines: (lines.results ?? []).map((l) => ({
          packageId:   l.package_id,
          title:       l.title_snap,
          quantity:    l.quantity,
          paid:        order.reference ? null : formatMoney(l.paid_minor, order.currency),
          productSlug: l.slug,
        })),
      },
    });
  });

  // ── Customer: entitlements ────────────────────────────────────────────────

  h.get('/account/entitlements', async (c) => {
    const { session, db } = await open(c);
    const { results } = await db.prepare(
      `SELECT e.id, e.product_id AS productId, p.slug AS productSlug, p.title AS productName, e.source, e.granted_at AS grantedAt,
         COALESCE(r.delivery, 'tebex') AS delivery, f.version AS fileVersion
       FROM usable_access e JOIN products p ON p.id = e.product_id
       LEFT JOIN product_rights r ON r.product_id = p.id
       LEFT JOIN deliverable d ON d.entitlement_id = e.id
       LEFT JOIN product_files f ON f.id = d.file_id
       WHERE e.user_id = ?
       ORDER BY e.granted_at DESC`,
    ).bind(session.userId).all<Record<string, string | null>>();
    const files = Boolean(c.env.FILES);
    return c.json({
      data: results.map(({ fileVersion, ...row }) => ({ ...row, download: files && fileVersion ? { version: fileVersion } : null })),
    });
  });

  // ── Customer: refund request ──────────────────────────────────────────────

  h.post('/account/orders/:id/refund', async (c) => {
    const { session, db, register } = await open(c);
    await requireWrite(c, session);

    const order = await db.prepare(
      `SELECT o.id, o.transaction_id, o.status, s.held FROM orders o JOIN order_standing s ON s.order_id = o.id WHERE o.id = ? AND o.user_id = ?`,
    ).bind(c.req.param('id'), session.userId).first<{ id: string; transaction_id: string; status: OrderStatus; held: number }>();
    if (!order) throw notFound();
    if (!mayRequestRefund(order)) {
      throw new ApiError(422, 'validation_failed', 'This order is not eligible for a refund request');
    }
    const { reason } = await readBody(c, z.strictObject({ reason: z.string().trim().min(10).max(2000) }),
      () => ({ reason: 'Reason must be 10–2000 characters' }));
    const exists = () => startAgain('A refund request already exists for this order');
    const lost = await lostRefund(db, order.transaction_id);
    if (lost) throw startAgain(`Your earlier refund request for this order is being checked in case ${lost}. You do not need to send it again.`);
    if (await db.prepare('SELECT 1 FROM refund_requests WHERE order_id = ?').bind(order.id).first()) throw exists();

    // One request per order. The database keeps the first one, and the register knows that it was made.
    const id = crypto.randomUUID();
    const at = new Date().toISOString();
    try {
      await registered(db, register, {
        operation: id, action: 'refund.request', actor: session.userId, at, refs: { request: id, order: order.id, transaction: order.transaction_id, user: session.userId },
      }, (receipt) => untilClosed(db.batch([
        assertStatement(db, 'EXISTS (SELECT 1 FROM orders o WHERE o.id = ? AND o.user_id = ? AND o.status = ?)', order.id, session.userId, order.status),
        receipt,
        db.prepare(`INSERT INTO refund_requests (id, order_id, user_id, reason, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`)
          .bind(id, order.id, session.userId, reason, at),
      ])));
    } catch (error) {
      if (isRace(error)) throw exists();
      throw error;
    }
    return c.json({ data: { submitted: true } }, 201);
  });

  // ── Customer: cases ───────────────────────────────────────────────────────

  // Says the same whether the payment is known or not. Only a proved buyer learns more, through the order.
  h.get('/account/cases', async (c) => {
    const { session, db } = await open(c);
    const { results } = await db.prepare(
      `SELECT c.reference, c.status, c.opened_at AS openedAt, c.respond_by AS respondBy, c.resolve_by AS resolveBy, c.settled_at AS settledAt,
         CASE WHEN c.user_id = ?1 THEN (SELECT o.id FROM orders o WHERE o.transaction_id = c.transaction_id AND o.user_id = ?1) END AS orderId,
         CASE WHEN EXISTS (SELECT 1 FROM case_claims m WHERE m.case_id = c.id AND m.user_id = ?1) THEN c.transaction_id END AS transactionId
       FROM recovery_cases c WHERE c.user_id = ?1 OR c.id IN (SELECT m.case_id FROM case_claims m WHERE m.user_id = ?1)
       ORDER BY c.opened_at DESC LIMIT 50`,
    ).bind(session.userId).all();
    return c.json({ data: results });
  });

  h.post('/account/cases', async (c) => {
    const { session, db, register } = await open(c);
    await requireWrite(c, session);
    const { transactionId, statement } = await readBody(c, z.strictObject({
      transactionId: z.string().trim().regex(COMMERCE_TARGETS['order.reconcile']), statement: z.string().trim().min(10).max(1000),
    }), () => ({ transactionId: 'Enter the transaction ID of your Tebex receipt and 10 to 1000 characters of text' }));
    const now = new Date();
    const at = now.toISOString();
    const today = await db.prepare('SELECT COUNT(*) AS n FROM case_claims WHERE user_id = ? AND created_at > ?')
      .bind(session.userId, new Date(now.getTime() - 86_400_000).toISOString()).first<number>('n');
    if ((today ?? 0) >= MAX_CLAIMS_PER_DAY) throw new ApiError(429, 'rate_limited', 'Too many reports today. Your open cases stay open.');
    const proofAt = session.proofAt ?? new Date(0).toISOString();
    // Keep the receipt outside the restore boundary. Only the primary database holds the statement.
    const subject = `claim:${session.userId}:${transactionId}`;
    for (let attempt = 0; ; attempt++) {
      const prior = await db.prepare("SELECT id, reference, opened_at FROM recovery_cases WHERE subject = ? AND status = 'open'")
        .bind(subject).first<{ id: string; reference: string; opened_at: string }>();
      const caseId = prior?.id ?? crypto.randomUUID();
      const reference = prior?.reference ?? newReference();
      const id = crypto.randomUUID();
      try {
        const { final } = await registered(db, register, {
          operation: id, action: 'case.claim', actor: session.userId, at,
          refs: { case: caseId, reference, claim: id, user: session.userId, transaction: transactionId, opened: prior?.opened_at ?? at, proof: proofAt },
        }, (receipt) => untilClosed(db.batch([
          receipt,
          ...caseStatements(db, {
            id: caseId, reference, subject, transactionId, source: 'customer', actor: session.userId, hold: false, nextAction: 'Compare the claim with Tebex and the decision register',
            items: [{ code: 'customer_claim', entity: 'payment', entityId: transactionId, detail: `Claim ${id}` }],
          }, at),
          assertStatement(db, "EXISTS (SELECT 1 FROM recovery_cases WHERE id = ? AND reference = ? AND status = 'open')", caseId, reference),
          db.prepare('INSERT INTO case_claims (id, case_id, user_id, statement, proof_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            .bind(id, caseId, session.userId, statement, proofAt, at),
          db.prepare("INSERT INTO case_events (id, case_id, kind, actor, created_at) VALUES (?, ?, 'claim', ?, ?)")
            .bind(crypto.randomUUID(), caseId, session.userId, at),
          ...caseStatements(db, {
            subject: `conflict:${transactionId}`, transactionId, source: 'system', actor: 'system', hold: true, competingOnly: true,
            nextAction: 'Resolve conflicting claims against the registered checkout before releasing this purchase',
            items: [{ code: 'claim_competing', entity: 'payment', entityId: transactionId, detail: `Claim ${id}` }],
          }, at),
        ])));
        if (!final) throw registerDown();
        break;
      } catch (error) {
        if (isRace(error) && attempt === 0) continue;
        throw error;
      }
    }
    const row = await db.prepare(`SELECT reference, respond_by AS respondBy, resolve_by AS resolveBy FROM recovery_cases WHERE subject = ? AND status = 'open'`)
      .bind(subject).first<{ reference: string; respondBy: string; resolveBy: string }>();
    // Without a recent sign-in the order cannot be given to this account yet. Better to say so now.
    return c.json({ data: { ...row, signInAgain: now.getTime() - new Date(proofAt).getTime() > 15 * 60_000 } }, 201);
  });

  // ── Customer: access and delivery (C-8) ───────────────────────────────────

  h.get('/account/products/:slug/access', async (c) => {
    const { session, db } = await open(c);
    const { slug } = c.req.param();

    const product = await db.prepare(
      `SELECT id, title FROM products WHERE slug = ? AND status = 'published'`,
    ).bind(slug).first<{ id: string; title: string }>();
    if (!product) throw notFound();

    const ent = await db.prepare(
      `SELECT e.id, e.granted_at, e.source, (SELECT r.delivery FROM product_rights r WHERE r.product_id = e.product_id) AS delivery
       FROM usable_access e WHERE e.user_id = ? AND e.product_id = ?
       LIMIT 1`,
    ).bind(session.userId, product.id).first<{ id: string; granted_at: string; source: string; delivery: string | null }>();
    if (!ent) throw new ApiError(403, 'forbidden', 'No active entitlement for this product');

    return c.json({
      data: {
        productId: product.id,
        productSlug: slug,
        productName: product.title,
        entitled: true,
        entitlementId: ent.id,
        grantedAt: ent.granted_at,
        source: ent.source,
        delivery: ent.delivery ?? 'tebex',
      },
    });
  });

  // A link for one download by this account. The database refuses the row itself when the access,
  // the rights or the file are not in order (view `deliverable`, migration 0022).
  h.post('/account/products/:slug/download', async (c) => {
    const { session, db } = await open(c);
    await requireWrite(c, session);
    await readBody(c, z.strictObject({}));
    if (!c.env.FILES) throw deliveryDown();
    const allowed = await db.prepare(
      `SELECT d.entitlement_id, d.file_id, f.version, f.file_name FROM deliverable d JOIN products p ON p.id = d.product_id
       JOIN product_files f ON f.id = d.file_id WHERE d.user_id = ? AND p.slug = ? LIMIT 1`,
    ).bind(session.userId, c.req.param('slug')).first<{ entitlement_id: string; file_id: string; version: string; file_name: string }>();
    if (!allowed) throw new ApiError(403, 'forbidden', 'There is no file of this product for your account');
    const now = new Date();
    const recent = await db.prepare('SELECT COUNT(*) AS n FROM downloads WHERE user_id = ? AND issued_at > ?')
      .bind(session.userId, new Date(now.getTime() - 3600_000).toISOString()).first<number>('n');
    if ((recent ?? 0) >= MAX_DOWNLOADS_PER_HOUR) throw new ApiError(429, 'rate_limited', 'Too many downloads. Please wait and try again.');
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
    const expiresAt = new Date(now.getTime() + DOWNLOAD_TTL_MS).toISOString();
    try {
      await db.prepare('INSERT INTO downloads (id, token_hash, user_id, entitlement_id, file_id, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), await sha256Hex(token), session.userId, allowed.entitlement_id, allowed.file_id, now.toISOString(), expiresAt).run();
    } catch (error) {
      if (String(error).includes('download_refused')) throw new ApiError(403, 'forbidden', 'There is no file of this product for your account');
      throw error;
    }
    return c.json({ data: { url: `/api/v2/downloads/${token}`, version: allowed.version, fileName: allowed.file_name, expiresAt } }, 201);
  });

  h.get('/downloads/:token{[0-9a-f]{64}}', async (c) => {
    const { session, db } = await open(c);
    const bucket = c.env.FILES;
    if (!bucket) throw deliveryDown();
    const gone = () => new ApiError(404, 'not_found', 'This download link was used, has expired or is not yours. Request a new one in your library.');
    const now = new Date().toISOString();
    const row = await db.prepare(
      `SELECT d.id, f.object_key, f.file_name, f.sha256 FROM downloads d JOIN product_files f ON f.id = d.file_id
       WHERE d.token_hash = ? AND d.user_id = ? AND d.used_at IS NULL AND d.expires_at > ?`,
    ).bind(await sha256Hex(c.req.param('token')), session.userId, now).first<{ id: string; object_key: string; file_name: string; sha256: string }>();
    if (!row) throw gone();
    const object = await bucket.get(row.object_key);
    if (!object) throw deliveryDown();
    let used: number;
    try {
      // Access is checked again here, so a refund between the two requests stops the download.
      if (object.checksums.toJSON().sha256 !== row.sha256) throw deliveryDown();
      used = (await db.prepare('UPDATE downloads SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now, row.id).run()).meta.changes;
    } catch (error) {
      await object.body.cancel();
      if (String(error).includes('download_refused')) throw gone();
      throw error;
    }
    if (used !== 1) {
      await object.body.cancel();
      throw gone();
    }
    return c.body(object.body, 200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(object.size),
      'Content-Disposition': `attachment; filename="${row.file_name}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
  });

  adminCommerceRoutes(h, sessionResolver);
  return h;
}
