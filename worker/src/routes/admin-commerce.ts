/**
 * Staff commerce routes, owner only. Mounted by commerceRoutes() under /api/v2.
 *
 * Every write needs the CSRF token of the staff session, and a passkey confirmation of exactly that
 * action and target. The confirmation is used up in the same batch as the change and its
 * activity_log row, so either all three happen or none of them. The decision register (lib/decision-register)
 * gets every decision before it happens and its outcome after it.
 *
 * Staff can pause access, accept an order under review and record what was decided about a request. Only
 * Tebex refunds an order or charges it back, and only a purchase gives access.
 *
 *   GET    /admin/orders, /admin/orders/:id          POST /admin/orders/reconcile
 *   PATCH  /admin/orders/:id/status                  POST /admin/orders/:id/pause
 *   GET    /admin/refund-requests                    PATCH /admin/refund-requests/:id/decide
 *   GET    /admin/entitlements/:userId               DELETE /admin/entitlements/:id
 *   GET    /admin/issues                             POST /admin/issues/:id/resolve
 *   GET    /admin/products, /admin/packages          POST /admin/packages/sync
 *   PUT    /admin/products/:id/package, /admin/products/:id/rights
 *   POST   /admin/products/:id/files                 DELETE /admin/files/:id
 */
import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { isTerminal, isValidTransition, type OrderStatus } from '../domain/orders';
import { formatMoney } from '../domain/pricing';
import { COMMERCE_TARGETS } from '../domain/staff-policy';
import { caseStatements, ID_OF_H } from '../lib/commerce-cases';
import type { CommerceSessionResolver } from '../lib/commerce-auth';
import { syncPackages } from '../lib/commerce-catalogue';
import { reconcilePayment } from '../lib/commerce-reconcile';
import { assertStatement, EVIDENCE_VERSION, isRace, orderNoticeStatement } from '../lib/commerce-store';
import { registerStatus } from '../lib/decision-register';
import { ApiError } from '../lib/errors';
import { createTebexClient } from '../lib/tebex-headless';
import { adminRecoveryRoutes } from './admin-recovery';
import { commit, conflict, confirmed, reason, refused, staffAccess } from './commerce-staff';
import { invalid, notFound, readBody } from './commerce-shared';

const providerDown = () =>
  new ApiError(503, 'service_unavailable', 'Tebex could not be reached or gave an answer this site does not accept. Nothing was changed.');

// Shared by the owner screen, validation and the transaction. Missing or tied dates
// are never proof of a resolution, even when the displayed status is review.
const unresolvedDispute = `(o.status = 'disputed'
  OR EXISTS (SELECT 1 FROM order_evidence e WHERE e.order_id = o.id AND e.undated_open = 1)
  OR EXISTS (SELECT 1 FROM order_disputes d WHERE d.order_id = o.id AND d.opened_at IS NOT NULL
    AND (d.won_at IS NULL OR d.won_at <= d.opened_at)))`;

export function adminCommerceRoutes(h: Hono<AppEnv>, resolve: CommerceSessionResolver): void {
  const { openStaff, openWrite } = staffAccess(resolve);
  adminRecoveryRoutes(h, resolve);

  /** How far the owner's copies of the decision register reach. */
  h.get('/admin/register', async (c) => {
    const { register } = await openStaff(c);
    return c.json({ data: await registerStatus(register, new Date()) });
  });

  // ── Orders ────────────────────────────────────────────────────────────────

  h.get('/admin/orders', async (c) => {
    const { db } = await openStaff(c);
    const query = c.req.query();
    const limit = Math.min(Math.max(parseInt(query.limit ?? '50', 10) || 50, 1), 200);
    const offset = Math.max(parseInt(query.offset ?? '0', 10) || 0, 0);
    const { results } = await db.prepare(
      `SELECT o.id, o.transaction_id, o.user_id, s.shown AS status, o.currency, o.total_minor, o.created_at
       FROM orders o JOIN order_standing s ON s.order_id = o.id
       WHERE (?1 IS NULL OR s.shown = ?1) AND (?2 IS NULL OR o.transaction_id = ?2 OR o.user_id = ?2)
       ORDER BY o.created_at DESC LIMIT ?3 OFFSET ?4`,
    ).bind(query.status || null, query.q || null, limit, offset).all<{
      id: string; transaction_id: string; user_id: string | null; status: string; currency: string; total_minor: number; created_at: string;
    }>();
    return c.json({
      data: results.map((r) => ({
        id: r.id, transactionId: r.transaction_id, userId: r.user_id, status: r.status,
        total: formatMoney(r.total_minor, r.currency), createdAt: r.created_at,
      })),
      meta: { limit, offset },
    });
  });

  h.get('/admin/orders/:id', async (c) => {
    const { db } = await openStaff(c);
    const id = c.req.param('id');
    const [orders, lines, issues, access, standings, cases] = await db.batch<Record<string, string | number | null>>([
      db.prepare(`SELECT id, transaction_id, checkout_id, user_id, status, currency, total_minor, tax_minor, gateway_fee_minor,
        last_event_at, last_op, created_at, ${unresolvedDispute} AS unresolved, ${EVIDENCE_VERSION} AS evidence FROM orders o WHERE id = ?`).bind(id),
      db.prepare('SELECT package_id, product_id, title_snap, quantity, paid_minor FROM order_lines WHERE order_id = ?').bind(id),
      db.prepare('SELECT id, kind, status, note, created_at FROM commerce_issues WHERE order_id = ? ORDER BY created_at').bind(id),
      db.prepare(`SELECT e.id, e.product_id, e.status, e.granted_at, e.revoked_at FROM entitlements e
        JOIN order_lines l ON l.id = e.order_line_id WHERE l.order_id = ?`).bind(id),
      db.prepare('SELECT shown, held FROM order_standing WHERE order_id = ?').bind(id),
      db.prepare(`SELECT c.id, c.reference, c.status, c.outcome FROM recovery_cases c JOIN orders o ON o.transaction_id = c.transaction_id
        WHERE o.id = ? ORDER BY c.opened_at`).bind(id),
    ]);
    const order = orders!.results[0];
    if (!order) throw notFound();
    const money = (minor: unknown) => formatMoney(Number(minor), String(order.currency));
    return c.json({
      data: {
        id: order.id,
        transactionId: order.transaction_id,
        checkoutId: order.checkout_id,
        disputeOpen: !!order.unresolved,
        evidence: order.evidence,
        userId: order.user_id,
        status: order.status,
        // What the customer sees. A refund or chargeback appears here only when Tebex reported it.
        shown: standings!.results[0]!.shown,
        held: !!standings!.results[0]!.held,
        cases: cases!.results,
        total: money(order.total_minor),
        tax: money(order.tax_minor),
        fee: money(order.gateway_fee_minor),
        lastEventAt: order.last_event_at,
        lastOp: order.last_op,
        createdAt: order.created_at,
        lines: lines!.results.map((l) => ({
          packageId: l.package_id, productId: l.product_id, title: l.title_snap, quantity: l.quantity, paid: money(l.paid_minor),
        })),
        issues: issues!.results.map((i) => ({ id: i.id, kind: i.kind, status: i.status, note: i.note, createdAt: i.created_at })),
        entitlements: access!.results.map((e) => ({
          id: e.id, productId: e.product_id, status: e.status, grantedAt: e.granted_at, revokedAt: e.revoked_at,
        })),
      },
    });
  });

  h.patch('/admin/orders/:id/status', async (c) => {
    const context = await openWrite(c);
    const { db } = context;
    // Tebex evidence decides orders. Staff may only accept an order held for review.
    // `evidence` is what the page showed (GET /admin/orders/:id). The decision covers that and nothing newer,
    // so a request that does not say what was read is out of date like one that read something older.
    const { status, reason: why, evidence } = await readBody(c, z.strictObject({
      status: z.enum(['paid']), reason, evidence: z.string().max(60).optional(),
    }));

    const order = await db.prepare(
      `SELECT o.id, o.transaction_id, o.status, o.user_id, (SELECT completion FROM order_evidence WHERE order_id = o.id) AS completion,
         ${EVIDENCE_VERSION} AS evidence, ${unresolvedDispute} AS unresolved, (u.status = 'active') AS buyer_active,
         (SELECT s.held FROM order_standing s WHERE s.order_id = o.id) AS held,
         (SELECT COUNT(*) FROM order_lines l WHERE l.order_id = o.id) AS lines,
         (SELECT COUNT(*) FROM order_lines l WHERE l.order_id = o.id AND l.product_id IS NULL) AS unmapped,
         (SELECT COUNT(*) FROM entitlements e JOIN order_lines l ON l.id = e.order_line_id WHERE l.order_id = o.id) AS grants
       FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.id = ?`,
    ).bind(c.req.param('id')).first<{
      id: string; transaction_id: string; status: OrderStatus; user_id: string | null; evidence: string; unresolved: number; buyer_active: number | null; held: number;
      lines: number; unmapped: number; grants: number; completion: string | null;
    }>();
    if (!order) throw notFound();
    if (evidence !== order.evidence) throw conflict('This order changed, or was not read. Open it again before deciding');
    if (order.held) throw refused('A case holds this order. Settle the case first');
    if (!isValidTransition(order.status, status) || order.status !== 'review' || order.unresolved) {
      throw refused(`Transition from ${order.status} to ${status} is not allowed`);
    }
    if (!order.buyer_active || order.lines === 0 || order.unmapped > 0) {
      throw refused('This order has no known buyer or product, so access cannot be granted');
    }
    const confirmation = await confirmed(c, context, 'order.status', `${order.id}:${status}`);

    const now = new Date().toISOString();
    // A line whose access ended for good gets none, also when its record was lost (access_bars).
    const access = db.prepare(
      `INSERT INTO entitlements (id, user_id, product_id, order_line_id, source, status, granted_at)
       SELECT ${ID_OF_H},
         user_id, product_id, line_id, 'tebex_purchase', 'active', ?
       FROM (SELECT hex(randomblob(16)) AS h, o.user_id, l.product_id, l.id AS line_id
         FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.id = ?
           AND NOT EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = o.transaction_id AND b.product_id = l.product_id)
           AND NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.order_line_id = l.id AND e.status <> 'suspended'))
       WHERE true ON CONFLICT (order_line_id, product_id) DO UPDATE SET status = 'active' WHERE entitlements.status = 'suspended'`,
    ).bind(now, order.id);
    const final = await commit(context, confirmation, {
      action: 'order.status', evidence: order.evidence, opens: order.id, at: now,
      refs: { order: order.id, transaction: order.transaction_id, user: order.user_id, from: order.status, to: status,
        completion: order.completion && order.completion.length <= 3000 ? JSON.parse(order.completion) as unknown : null },
    }, [
      assertStatement(db, `EXISTS (SELECT 1 FROM orders o WHERE o.id = ?1 AND o.status = ?2 AND o.user_id IS ?3 AND ${EVIDENCE_VERSION} = ?4
        AND NOT ${unresolvedDispute} AND EXISTS (SELECT 1 FROM users u WHERE u.id = o.user_id AND u.status = 'active'))`,
        order.id, order.status, order.user_id, order.evidence),
      // The passkey confirmation was given for the evidence of its moment (0028), not for what came after.
      // One without any recorded evidence, for example from before 0028, confirms nothing either.
      assertStatement(db, `NOT EXISTS (SELECT 1 FROM staff_confirmations s WHERE s.operation = ?1
        AND NOT EXISTS (SELECT 1 FROM decision_evidence d WHERE d.operation = s.operation AND d.version = ?2))`, confirmation.operation, order.evidence),
      db.prepare(`UPDATE orders SET status = ?, last_event_at = ?, last_op = 'admin_status_change' WHERE id = ?`)
        .bind(status, now, order.id),
      db.prepare(`UPDATE order_evidence SET refund_hold = 0, revision = revision + 1, accepted_refunds = counted_refunds WHERE order_id = ?`).bind(order.id),
      access,
      orderNoticeStatement(db, { id: order.id, userId: order.user_id!, status, reopened: order.grants > 0 }, now),
    ], {
      action: 'commerce.order.status_change', entity: 'order', id: order.id,
      details: { from: order.status, to: status, reason: why, evidence: order.evidence, grantedEntitlements: true },
    });
    return c.json({ data: { id: order.id, status, recorded: final } });
  });

  // Pauses access at once, also while the register cannot be reached. It is no refund and says so. The case
  // it opens is the way back.
  h.post('/admin/orders/:id/pause', async (c) => {
    const context = await openWrite(c);
    const { db, session } = context;
    const { reason: why } = await readBody(c, z.strictObject({ reason }));
    const order = await db.prepare(`SELECT o.id, o.transaction_id, o.user_id, o.status, s.held FROM orders o JOIN order_standing s ON s.order_id = o.id WHERE o.id = ?`)
      .bind(c.req.param('id')).first<{ id: string; transaction_id: string; user_id: string | null; status: OrderStatus; held: number }>();
    if (!order) throw notFound();
    if (order.held || isTerminal(order.status)) throw conflict('This order gives no access already');
    const confirmation = await confirmed(c, context, 'order.pause', order.id);
    const now = new Date().toISOString();
    const final = await commit(context, confirmation, {
      action: 'order.pause', protective: true, at: now, refs: { order: order.id, transaction: order.transaction_id, user: order.user_id },
    }, caseStatements(db, {
      subject: `payment:${order.transaction_id}`, transactionId: order.transaction_id, userId: order.user_id, source: 'staff', actor: session.userId, hold: true,
      nextAction: 'Check this order and tell the customer', items: [{ code: 'paused_by_staff', entity: 'order', entityId: order.id, detail: `Operation ${confirmation.operation}` }],
    }, now), { action: 'commerce.order.pause', entity: 'order', id: order.id, details: { reason: why } });
    return c.json({ data: { id: order.id, held: true, recorded: final } });
  });

  // Reads one payment from Tebex and applies it exactly like its webhook.
  h.post('/admin/orders/reconcile', async (c) => {
    const context = await openWrite(c);
    const { commerce, db } = context;
    const { transactionId, reason: why } = await readBody(c, z.strictObject({
      transactionId: z.string().regex(COMMERCE_TARGETS['order.reconcile']), reason,
    }));
    if (!commerce.useMock && !commerce.projectId) {
      throw new ApiError(503, 'service_unavailable', 'Payment lookup is not configured (TEBEX_PROJECT_ID)');
    }
    const confirmation = await confirmed(c, context, 'order.reconcile', transactionId);
    // Recorded first: whatever the answer leads to is then already attributed to this decision.
    await commit(context, confirmation, { action: 'order.reconcile', refs: { transaction: transactionId } }, [], {
      action: 'commerce.order.reconcile', entity: 'transaction', id: transactionId, details: { reason: why },
    });
    let result: Awaited<ReturnType<typeof reconcilePayment>>;
    try {
      result = await reconcilePayment(db, createTebexClient(commerce), transactionId);
    } catch {
      throw providerDown();
    }
    const order = await db.prepare('SELECT id, status FROM orders WHERE transaction_id = ?').bind(transactionId).first<{ id: string; status: string }>();
    return c.json({ data: { result, order: order ?? null } });
  });

  // ── Refund requests ───────────────────────────────────────────────────────

  h.get('/admin/refund-requests', async (c) => {
    const { db } = await openStaff(c);
    const { results } = await db.prepare(
      `SELECT rr.id, rr.order_id, rr.user_id, rr.reason, rr.status, rr.created_at, o.transaction_id, o.total_minor, o.currency, o.status AS order_status
       FROM refund_requests rr JOIN orders o ON o.id = rr.order_id
       WHERE ?1 IS NULL OR rr.status = ?1 ORDER BY rr.created_at DESC LIMIT 100`,
    ).bind(c.req.query('status') || null).all<{
      id: string; order_id: string; user_id: string; reason: string; status: string; created_at: string;
      transaction_id: string; total_minor: number; currency: string; order_status: string;
    }>();
    return c.json({
      data: results.map((r) => ({
        id: r.id, orderId: r.order_id, userId: r.user_id, reason: r.reason, status: r.status, orderStatus: r.order_status,
        transactionId: r.transaction_id, total: formatMoney(r.total_minor, r.currency), createdAt: r.created_at,
      })),
    });
  });

  h.patch('/admin/refund-requests/:id/decide', async (c) => {
    const context = await openWrite(c);
    const { session, db } = context;
    const { decision, reason: why } = await readBody(c, z.strictObject({ decision: z.enum(['approved', 'denied']), reason }));
    const request = await db.prepare(`SELECT r.id, r.status, r.order_id, r.user_id, o.transaction_id FROM refund_requests r JOIN orders o ON o.id = r.order_id WHERE r.id = ?`)
      .bind(c.req.param('id')).first<{ id: string; status: string; order_id: string; user_id: string; transaction_id: string }>();
    if (!request) throw notFound();
    if (request.status !== 'pending') throw conflict('Refund request is already decided');
    const confirmation = await confirmed(c, context, 'refund.decide', `${request.id}:${decision}`);
    // Records the decision only. The refund is made in Tebex and its webhook changes the order.
    // The request, its audit row and its register entry carry one time: the recovery check compares them.
    const now = new Date().toISOString();
    const final = await commit(context, confirmation, {
      action: 'refund.decide', at: now, refs: { request: request.id, order: request.order_id, transaction: request.transaction_id, user: request.user_id, decision },
    }, [
      assertStatement(db, `EXISTS (SELECT 1 FROM refund_requests WHERE id = ? AND status = 'pending')`, request.id),
      db.prepare('UPDATE refund_requests SET status = ?, decided_by = ?, decided_at = ? WHERE id = ?')
        .bind(decision, session.userId, now, request.id),
    ], { action: 'commerce.refund.decision', entity: 'refund_request', id: request.id, at: now, details: { decision, reason: why } });
    return c.json({ data: { id: request.id, status: decision, recorded: final } });
  });

  // ── Entitlements ──────────────────────────────────────────────────────────

  h.get('/admin/entitlements/:userId', async (c) => {
    const { db } = await openStaff(c);
    const { results } = await db.prepare(
      `SELECT e.id, e.product_id, e.source, e.status, e.granted_at, e.revoked_at, p.slug, p.title AS product_name
       FROM entitlements e JOIN products p ON p.id = e.product_id WHERE e.user_id = ? ORDER BY e.granted_at DESC LIMIT 200`,
    ).bind(c.req.param('userId')).all();
    return c.json({ data: results });
  });

  h.delete('/admin/entitlements/:id', async (c) => {
    const context = await openWrite(c);
    const { db } = context;
    const { reason: why } = await readBody(c, z.strictObject({ reason }));
    const entitlement = await db.prepare(`SELECT e.id, e.status, e.user_id, e.product_id, e.order_line_id, o.id AS order_id, o.transaction_id FROM entitlements e
      LEFT JOIN order_lines l ON l.id = e.order_line_id LEFT JOIN orders o ON o.id = l.order_id WHERE e.id = ?`).bind(c.req.param('id'))
      .first<{ id: string; status: string; user_id: string; product_id: string; order_line_id: string | null; order_id: string | null; transaction_id: string | null }>();
    if (!entitlement) throw notFound();
    if (entitlement.status === 'revoked') throw refused('Entitlement is already inactive');
    const confirmation = await confirmed(c, context, 'entitlement.revoke', entitlement.id);
    const now = new Date().toISOString();
    const final = await commit(context, confirmation, {
      action: 'entitlement.revoke', protective: true, at: now,
      refs: { entitlement: entitlement.id, order: entitlement.order_id, transaction: entitlement.transaction_id, line: entitlement.order_line_id, product: entitlement.product_id, user: entitlement.user_id },
    }, [
      assertStatement(db, `EXISTS (SELECT 1 FROM entitlements WHERE id = ? AND status <> 'revoked')`, entitlement.id),
      db.prepare(`UPDATE entitlements SET status = 'revoked', revoked_at = ? WHERE id = ?`).bind(now, entitlement.id),
    ], {
      action: 'commerce.entitlement.revoke', entity: 'entitlement', id: entitlement.id, at: now,
      details: { targetUserId: entitlement.user_id, productId: entitlement.product_id, reason: why },
    });
    return c.json({ data: { id: entitlement.id, status: 'revoked', recorded: final } });
  });

  // ── Issues ────────────────────────────────────────────────────────────────

  h.get('/admin/issues', async (c) => {
    const { db } = await openStaff(c);
    const status = c.req.query('status') === 'resolved' ? 'resolved' : 'open';
    const { results } = await db.prepare(
      `SELECT id, kind, order_id AS orderId, transaction_id AS transactionId, status, note, resolution, resolved_at AS resolvedAt, created_at AS createdAt
       FROM commerce_issues WHERE status = ? ORDER BY created_at DESC LIMIT 100`,
    ).bind(status).all();
    return c.json({ data: results });
  });

  h.post('/admin/issues/:id/resolve', async (c) => {
    const context = await openWrite(c);
    const { session, db } = context;
    const { reason: why } = await readBody(c, z.strictObject({ reason }));
    const issue = await db.prepare('SELECT id, status, kind, order_id, transaction_id FROM commerce_issues WHERE id = ?').bind(c.req.param('id'))
      .first<{ id: string; status: string; kind: string; order_id: string | null; transaction_id: string | null }>();
    if (!issue) throw notFound();
    if (issue.status !== 'open') throw conflict('This issue is already resolved');
    const confirmation = await confirmed(c, context, 'issue.resolve', issue.id);
    await commit(context, confirmation, {
      action: 'issue.resolve', refs: { issue: issue.id, kind: issue.kind, order: issue.order_id, transaction: issue.transaction_id },
    }, [
      assertStatement(db, `EXISTS (SELECT 1 FROM commerce_issues WHERE id = ? AND status = 'open')`, issue.id),
      db.prepare(`UPDATE commerce_issues SET status = 'resolved', resolved_by = ?, resolved_at = ?, resolution = ? WHERE id = ?`)
        .bind(session.userId, new Date().toISOString(), why, issue.id),
    ], { action: 'commerce.issue.resolve', entity: 'commerce_issue', id: issue.id, details: { kind: issue.kind, reason: why } });
    return c.json({ data: { id: issue.id, status: 'resolved' } });
  });

  // ── Products, packages, rights and files ──────────────────────────────────

  h.get('/admin/products', async (c) => {
    const { db } = await openStaff(c);
    const { results } = await db.prepare(
      `SELECT p.id, p.slug, p.title, p.status, p.rights_status AS rightsStatus, m.package_id AS packageId, t.name AS packageName,
         t.active AS packageActive, t.base_minor AS baseMinor, t.currency, r.basis, r.reference, r.delivery,
         f.id AS fileId, f.version AS fileVersion, f.file_name AS fileName
       FROM products p LEFT JOIN product_packages m ON m.product_id = p.id LEFT JOIN tebex_packages t ON t.package_id = m.package_id
       LEFT JOIN product_rights r ON r.product_id = p.id LEFT JOIN product_files f ON f.product_id = p.id AND f.status = 'active'
       WHERE p.status <> 'archived' ORDER BY p.title LIMIT 200`,
    ).all<{ baseMinor: number | null; currency: string | null }>();
    return c.json({
      data: results.map(({ baseMinor, currency, ...row }) => ({ ...row, price: baseMinor === null || !currency ? null : formatMoney(baseMinor, currency) })),
    });
  });

  h.get('/admin/packages', async (c) => {
    const { db } = await openStaff(c);
    const { results } = await db.prepare(
      `SELECT t.package_id AS packageId, t.name, t.base_minor AS baseMinor, t.currency, t.active, t.synced_at AS syncedAt, m.product_id AS productId
       FROM tebex_packages t LEFT JOIN product_packages m ON m.package_id = t.package_id ORDER BY t.active DESC, t.name LIMIT 500`,
    ).all<{ baseMinor: number; currency: string }>();
    return c.json({ data: results.map(({ baseMinor, ...row }) => ({ ...row, price: formatMoney(baseMinor, row.currency) })) });
  });

  h.post('/admin/packages/sync', async (c) => {
    const context = await openWrite(c);
    const { commerce, db } = context;
    await readBody(c, z.strictObject({}));
    const confirmation = await confirmed(c, context, 'package.sync', 'all');
    await commit(context, confirmation, { action: 'package.sync', refs: {} }, [], { action: 'commerce.package.sync', entity: 'tebex_package', id: 'all', details: {} });
    try {
      return c.json({ data: await syncPackages(db, createTebexClient(commerce), new Date()) });
    } catch (error) {
      if (isRace(error)) throw conflict('Another copy finished first. Reload the list.');
      throw providerDown();
    }
  });

  /** Puts a product on sale under one Tebex package, or takes it off sale. */
  h.put('/admin/products/:id/package', async (c) => {
    const context = await openWrite(c);
    const { db } = context;
    const { packageId, reason: why } = await readBody(c, z.strictObject({ packageId: z.string().min(1).max(64).nullable(), reason }));
    const productId = c.req.param('id');
    const product = await db.prepare(
      `SELECT p.rights_status AS rights, m.package_id AS mapped, EXISTS (SELECT 1 FROM product_rights r WHERE r.product_id = p.id) AS recorded
       FROM products p LEFT JOIN product_packages m ON m.product_id = p.id WHERE p.id = ?`,
    ).bind(productId).first<{ rights: string; mapped: string | null; recorded: number }>();
    if (!product) throw notFound();
    if (product.mapped === packageId) throw conflict('This mapping is already in place');
    const onSale = `EXISTS (SELECT 1 FROM products p JOIN product_rights r ON r.product_id = p.id WHERE p.id = ?1 AND p.rights_status = 'verified')
      AND EXISTS (SELECT 1 FROM tebex_packages WHERE package_id = ?2 AND active = 1)
      AND NOT EXISTS (SELECT 1 FROM product_packages WHERE package_id = ?2)`;
    if (packageId !== null) {
      if (product.rights !== 'verified' || !product.recorded) throw invalid({ productId: 'Record the rights of this product first' });
      if (!await db.prepare(`SELECT 1 WHERE ${onSale}`).bind(productId, packageId).first()) {
        throw invalid({ packageId: 'This package is unknown, inactive or already used by another product' });
      }
    }
    const confirmation = await confirmed(c, context, 'package.map', `${productId}:${packageId ?? ''}`);
    await commit(context, confirmation, {
      action: 'package.map', protective: packageId === null, refs: { product: productId, from: product.mapped, package: packageId },
    }, [
      assertStatement(db, '(SELECT package_id FROM product_packages WHERE product_id = ?) IS ?', productId, product.mapped),
      ...(packageId === null ? [] : [assertStatement(db, onSale, productId, packageId)]),
      db.prepare('DELETE FROM product_packages WHERE product_id = ?').bind(productId),
      ...(packageId === null ? [] : [
        db.prepare('INSERT INTO product_packages (product_id, package_id) VALUES (?, ?)').bind(productId, packageId),
        db.prepare(`UPDATE products SET price_cents = t.base_minor, currency = t.currency, sale_price_cents = NULL, updated_at = ?
          FROM tebex_packages t WHERE t.package_id = ? AND products.id = ?`).bind(new Date().toISOString(), packageId, productId),
      ]),
    ], {
      action: 'commerce.package.map', entity: 'product', id: productId, details: { from: product.mapped, to: packageId, reason: why },
    });
    return c.json({ data: { productId, packageId } });
  });

  /** Records the licence of a product. Nothing can be sold or handed out without it. */
  h.put('/admin/products/:id/rights', async (c) => {
    const context = await openWrite(c);
    const { session, db } = context;
    const { basis, reference, delivery } = await readBody(c, z.strictObject({
      basis: z.enum(['own_work', 'commissioned', 'licensed']),
      reference: z.string().trim().min(5).max(500),
      delivery: z.enum(['tebex', 'site_file']),
    }));
    const productId = c.req.param('id');
    const product = await db.prepare('SELECT rights_status AS rights FROM products WHERE id = ?').bind(productId).first<{ rights: string }>();
    if (!product) throw notFound();
    if (product.rights === 'synthetic') throw refused('A synthetic product can never be put on sale');
    const confirmation = await confirmed(c, context, 'rights.verify', `${productId}:${basis}:${delivery}`);
    const now = new Date().toISOString();
    await commit(context, confirmation, { action: 'rights.verify', at: now, refs: { product: productId, basis, delivery } }, [
      assertStatement(db, `EXISTS (SELECT 1 FROM products WHERE id = ? AND rights_status <> 'synthetic')`, productId),
      db.prepare(`INSERT INTO product_rights (product_id, basis, reference, delivery, verified_by, verified_at) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (product_id) DO UPDATE SET basis = excluded.basis, reference = excluded.reference, delivery = excluded.delivery,
          verified_by = excluded.verified_by, verified_at = excluded.verified_at`).bind(productId, basis, reference, delivery, session.userId, now),
      db.prepare(`UPDATE products SET rights_status = 'verified', updated_at = ? WHERE id = ?`).bind(now, productId),
    ], { action: 'commerce.rights.verify', entity: 'product', id: productId, details: { basis, reference, delivery } });
    return c.json({ data: { productId, rightsStatus: 'verified', delivery } });
  });

  /** Shows the page of a product in the store, or hides it. Customers who own it keep their access. */
  h.put('/admin/products/:id/status', async (c) => {
    const context = await openWrite(c);
    const { db } = context;
    const { status, reason: why } = await readBody(c, z.strictObject({ status: z.enum(['published', 'draft']), reason }));
    const productId = c.req.param('id');
    const product = await db.prepare('SELECT status FROM products WHERE id = ?').bind(productId).first<{ status: string }>();
    if (!product) throw notFound();
    if (product.status === status || product.status === 'archived') throw conflict('This product cannot change that way');
    const cleared = `EXISTS (SELECT 1 FROM products p JOIN product_rights r ON r.product_id = p.id WHERE p.id = ? AND p.rights_status = 'verified')`;
    if (status === 'published' && !await db.prepare(`SELECT 1 WHERE ${cleared}`).bind(productId).first()) {
      throw invalid({ productId: 'Record the rights of this product first' });
    }
    const confirmation = await confirmed(c, context, 'product.status', `${productId}:${status}`);
    const now = new Date().toISOString();
    await commit(context, confirmation, {
      action: 'product.status', protective: status === 'draft', at: now, refs: { product: productId, from: product.status, to: status },
    }, [
      assertStatement(db, '(SELECT status FROM products WHERE id = ?) = ?', productId, product.status),
      ...(status === 'published' ? [assertStatement(db, cleared, productId)] : []),
      db.prepare('UPDATE products SET status = ?1, published_at = CASE ?1 WHEN \'published\' THEN coalesce(published_at, ?2) ELSE published_at END, updated_at = ?2 WHERE id = ?3')
        .bind(status, now, productId),
    ], { action: 'commerce.product.status', entity: 'product', id: productId, details: { from: product.status, to: status, reason: why } });
    return c.json({ data: { productId, status } });
  });

  /** Offers an object that is already in the private bucket. Its checksum must match. */
  h.post('/admin/products/:id/files', async (c) => {
    const context = await openWrite(c);
    const { session, db } = context;
    const file = await readBody(c, z.strictObject({
      version: z.string().trim().min(1).max(50),
      fileName: z.string().regex(/^[A-Za-z0-9_-][A-Za-z0-9._-]{0,119}$/),
      objectKey: z.string().min(1).max(300),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      reason,
    }));
    const bucket = c.env.FILES;
    if (!bucket) throw new ApiError(503, 'delivery_unavailable', 'File delivery is not available');
    const productId = c.req.param('id');
    const allowed = `EXISTS (SELECT 1 FROM products p JOIN product_rights r ON r.product_id = p.id
      WHERE p.id = ? AND p.rights_status = 'verified' AND r.delivery = 'site_file')`;
    if (!await db.prepare(`SELECT 1 WHERE ${allowed}`).bind(productId).first()) {
      throw invalid({ productId: 'Record the rights of this product, with delivery by this site, first' });
    }
    const object = await bucket.head(file.objectKey);
    if (!object || object.checksums.toJSON().sha256 !== file.sha256) {
      throw invalid({ objectKey: 'No private object with this key and SHA-256 checksum was found' });
    }
    const confirmation = await confirmed(c, context, 'file.publish', `${productId}:${file.sha256}`);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await commit(context, confirmation, { action: 'file.publish', at: now, refs: { product: productId, sha256: file.sha256 } }, [
      assertStatement(db, allowed, productId),
      db.prepare(`UPDATE product_files SET status = 'withdrawn', withdrawn_at = ? WHERE product_id = ? AND status = 'active'`).bind(now, productId),
      db.prepare(`INSERT INTO product_files (id, product_id, version, file_name, object_key, size_bytes, sha256, status, published_by, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`)
        .bind(id, productId, file.version, file.fileName, file.objectKey, object.size, file.sha256, session.userId, now),
    ], {
      action: 'commerce.file.publish', entity: 'product_file', id,
      details: { productId, version: file.version, sha256: file.sha256, reason: file.reason },
    });
    return c.json({ data: { id, version: file.version } }, 201);
  });

  h.delete('/admin/files/:id', async (c) => {
    const context = await openWrite(c);
    const { db } = context;
    const { reason: why } = await readBody(c, z.strictObject({ reason }));
    const file = await db.prepare('SELECT id, product_id AS productId, status FROM product_files WHERE id = ?').bind(c.req.param('id'))
      .first<{ id: string; productId: string; status: string }>();
    if (!file) throw notFound();
    if (file.status !== 'active') throw conflict('This file is already withdrawn');
    const confirmation = await confirmed(c, context, 'file.withdraw', file.id);
    await commit(context, confirmation, { action: 'file.withdraw', protective: true, refs: { file: file.id, product: file.productId } }, [
      assertStatement(db, `EXISTS (SELECT 1 FROM product_files WHERE id = ? AND status = 'active')`, file.id),
      db.prepare(`UPDATE product_files SET status = 'withdrawn', withdrawn_at = ? WHERE id = ?`).bind(new Date().toISOString(), file.id),
    ], { action: 'commerce.file.withdraw', entity: 'product_file', id: file.id, details: { productId: file.productId, reason: why } });
    return c.json({ data: { id: file.id, status: 'withdrawn' } });
  });
}
