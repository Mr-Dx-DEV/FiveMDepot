/**
 * Staff routes for cases and for opening the store again. Owner only, mounted by adminCommerceRoutes.
 *
 *   GET    /admin/cases, /admin/cases/:id
 *   POST   /admin/cases/:id/link                     gives an order its buyer, only with proof
 *   POST   /admin/cases/:id/settle                   ends a case: released or closed
 *   GET    /admin/recovery                           works while commerce is closed
 *   POST   /admin/recovery/open                      works while commerce is closed
 */
import type { Context, Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import { formatMoney } from '../domain/pricing';
import { caseEvent } from '../lib/commerce-cases';
import type { CommerceSessionResolver } from '../lib/commerce-auth';
import { getCommerceConfig } from '../lib/commerce-config';
import { openStore, recoveryStatus } from '../lib/commerce-recovery';
import { linkPlan, releasePlan } from '../lib/commerce-settlement';
import { assertStatement } from '../lib/commerce-store';
import { registerOf } from '../lib/decision-register';
import { ApiError } from '../lib/errors';
import { commit, conflict, confirmed, reason, refused, requireOwner, staffAccess } from './commerce-staff';
import { notFound, readBody, requireWrite } from './commerce-shared';

const version = z.string().min(1).max(80);

export function adminRecoveryRoutes(h: Hono<AppEnv>, resolve: CommerceSessionResolver): void {
  const { openStaff, openWrite } = staffAccess(resolve);

  // ── Cases ─────────────────────────────────────────────────────────────────

  h.get('/admin/cases', async (c) => {
    const { db } = await openStaff(c);
    const { results } = await db.prepare(
      `SELECT c.id, c.reference, c.status, c.outcome, c.transaction_id AS transactionId, c.next_action AS nextAction, c.opened_at AS openedAt,
         c.respond_by AS respondBy, c.resolve_by AS resolveBy, (c.status = 'open' AND c.respond_by < ?2) AS overdue,
         EXISTS (SELECT 1 FROM case_claims m WHERE m.case_id = c.id) AS claimed,
         (SELECT group_concat(code, ', ') FROM (SELECT DISTINCT i.code FROM case_items i WHERE i.case_id = c.id)) AS reasons
       FROM recovery_cases c WHERE c.status = ?1 ORDER BY c.respond_by LIMIT 200`,
    ).bind(c.req.query('status') === 'settled' ? 'settled' : 'open', new Date().toISOString()).all<Record<string, unknown>>();
    return c.json({ data: results.map((r) => ({ ...r, overdue: !!r.overdue, claimed: !!r.claimed })) });
  });

  const readCase = (db: D1Database, id: string) => db.prepare(
    `SELECT c.id, c.reference, c.subject, c.transaction_id, c.user_id, c.status, c.outcome, c.next_action, c.respond_by, c.resolve_by, c.opened_at,
       c.settled_at, c.resolution, v.version FROM recovery_cases c JOIN case_version v ON v.case_id = c.id WHERE c.id = ?`,
  ).bind(id).first<{
    id: string; reference: string; subject: string; transaction_id: string | null; user_id: string | null; status: string; outcome: string | null;
    next_action: string; respond_by: string; resolve_by: string; opened_at: string; settled_at: string | null; resolution: string | null; version: string;
  }>();

  h.get('/admin/cases/:id', async (c) => {
    const { db } = await openStaff(c);
    const row = await readCase(db, c.req.param('id'));
    if (!row) throw notFound();
    const [items, events, claims, order, evidence, related] = await db.batch<Record<string, unknown>>([
      db.prepare('SELECT code, entity, entity_id AS entityId, detail, source, created_at AS createdAt FROM case_items WHERE case_id = ? ORDER BY created_at, code').bind(row.id),
      db.prepare('SELECT kind, actor, note, created_at AS createdAt FROM case_events WHERE case_id = ? ORDER BY created_at, rowid').bind(row.id),
      db.prepare(`SELECT user_id AS userId, statement, proof_at AS proofAt, created_at AS createdAt FROM case_claims WHERE case_id = ? ORDER BY created_at DESC LIMIT 20`).bind(row.id),
      db.prepare(`SELECT o.id, o.status, s.shown, s.held, o.user_id AS userId FROM orders o JOIN order_standing s ON s.order_id = o.id WHERE o.transaction_id = ?`).bind(row.transaction_id),
      db.prepare(`SELECT type, source, paid_minor AS paidMinor, paid_currency AS currency, occurred_at AS occurredAt, created_at AS createdAt
        FROM payment_evidence WHERE transaction_id = ? ORDER BY created_at LIMIT 50`).bind(row.transaction_id),
      db.prepare(`SELECT id, reference, status FROM recovery_cases WHERE transaction_id = ? AND id <> ? ORDER BY opened_at`).bind(row.transaction_id, row.id),
    ]);
    return c.json({
      data: {
        id: row.id, reference: row.reference, subject: row.subject, transactionId: row.transaction_id, userId: row.user_id, status: row.status, outcome: row.outcome,
        nextAction: row.next_action, respondBy: row.respond_by, resolveBy: row.resolve_by, openedAt: row.opened_at, settledAt: row.settled_at, resolution: row.resolution,
        // Sent back with a decision, so nothing is decided on facts this page did not show.
        version: row.version, items: items!.results, events: events!.results, claims: claims!.results, order: order!.results[0] ?? null,
        evidence: evidence!.results.map(({ paidMinor, currency, ...e }) => ({ ...e, paid: paidMinor === null || !currency ? null : formatMoney(Number(paidMinor), String(currency)) })), related: related!.results,
      },
    });
  });

  /** A decision is worth only what was on the page and in the passkey confirmation. */
  const unchanged = (db: D1Database, caseId: string, seen: string, operation: string) => [
    assertStatement(db, `EXISTS (SELECT 1 FROM recovery_cases c JOIN case_version v ON v.case_id = c.id WHERE c.id = ? AND c.status = 'open' AND v.version = ?)`, caseId, seen),
    assertStatement(db, `NOT EXISTS (SELECT 1 FROM staff_confirmations s WHERE s.operation = ?1
      AND NOT EXISTS (SELECT 1 FROM decision_evidence d WHERE d.operation = s.operation AND d.version = ?2))`, operation, seen),
  ];
  async function openCase(c: Context<AppEnv>, db: D1Database, seen: string) {
    const row = await readCase(db, c.req.param('id') ?? '');
    if (!row) throw notFound();
    if (row.status !== 'open') throw conflict('This case is already settled');
    if (row.version !== seen) throw conflict('New facts arrived for this case. Reload it and decide again.');
    return row;
  }

  h.post('/admin/cases/:id/link', async (c) => {
    const context = await openWrite(c);
    const { db, register } = context;
    const { userId, evidence, reason: why } = await readBody(c, z.strictObject({ userId: z.uuid(), evidence: version, reason }));
    const row = await openCase(c, db, evidence);
    const at = new Date().toISOString();
    const plan = await linkPlan(db, register, { caseId: row.id, transactionId: row.transaction_id, userId }, at);
    if (!plan.ok) throw refused(plan.problem);
    const confirmation = await confirmed(c, context, 'case.link', `${row.id}:${userId}`);
    const final = await commit(context, confirmation, {
      action: 'case.link', evidence, at,
      refs: { case: row.id, order: plan.orderId, transaction: row.transaction_id, user: userId, checkout: plan.checkoutId, receipt: plan.registerSeq },
    }, [
      ...unchanged(db, row.id, evidence, confirmation.operation),
      ...plan.statements(confirmation.operation),
      caseEvent(db, row.id, 'linked', context.session.userId, 'The order has its buyer', at),
    ], { action: 'commerce.case.link', entity: 'recovery_case', id: row.id, details: { orderId: plan.orderId, targetUserId: userId, reason: why } });
    return c.json({ data: { id: row.id, orderId: plan.orderId, recorded: final } });
  });

  h.post('/admin/cases/:id/settle', async (c) => {
    const context = await openWrite(c);
    const { db, register, session } = context;
    const { outcome, evidence, reason: why } = await readBody(c, z.strictObject({ outcome: z.enum(['released', 'closed']), evidence: version, reason }));
    const row = await openCase(c, db, evidence);
    const at = new Date().toISOString();
    const plan = outcome === 'released' ? await releasePlan(db, register, { caseId: row.id, transactionId: row.transaction_id }, at)
      : { ok: true as const, orderId: null, opens: false, statements: () => [] };
    if (!plan.ok) throw refused(plan.problem);
    const pauses = (await db.prepare(`SELECT substr(detail, 11) AS operation FROM case_items
      WHERE case_id = ? AND code = 'paused_by_staff' AND source = 'staff' AND detail LIKE 'Operation %'`)
      .bind(row.id).all<{ operation: string }>()).results.map((r) => r.operation);
    const confirmation = await confirmed(c, context, 'case.settle', `${row.id}:${outcome}`);
    const final = await commit(context, confirmation, {
      action: 'case.settle', evidence, at, refs: { case: row.id, transaction: row.transaction_id, order: plan.orderId, outcome, pauses },
      ...(plan.opens && plan.orderId ? { opens: plan.orderId } : {}),
    }, [
      ...unchanged(db, row.id, evidence, confirmation.operation),
      db.prepare(`UPDATE recovery_cases SET status = 'settled', outcome = ?, settled_at = ?, settled_by = ?, resolution = ? WHERE id = ?`)
        .bind(outcome, at, session.userId, why, row.id),
      ...plan.statements(),
      caseEvent(db, row.id, 'settled', session.userId, outcome, at),
      // Tells the buyer that there is news. What it is stands in the account.
      db.prepare(`INSERT INTO email_outbox (id, dedupe_key, template, user_id, status)
        SELECT ?, 'order_case:' || o.id || ':' || ? || ':settled', 'order_case', o.user_id, 'pending' FROM recovery_cases c
        JOIN orders o ON o.transaction_id = c.transaction_id AND o.user_id = c.user_id WHERE c.id = ? ON CONFLICT (dedupe_key) DO NOTHING`)
        .bind(crypto.randomUUID(), row.reference, row.id),
    ], { action: 'commerce.case.settle', entity: 'recovery_case', id: row.id, details: { outcome, reason: why } });
    return c.json({ data: { id: row.id, status: 'settled', outcome, recorded: final } });
  });

  // ── Opening the store again ───────────────────────────────────────────────

  // Not behind requireReconciledData: an ordinary route could never open a closed store.
  async function openRecovery(c: Context<AppEnv>) {
    const commerce = getCommerceConfig(c.env);
    const db = c.env.DB;
    if (!commerce || !db) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not currently available');
    c.header('Cache-Control', 'no-store');
    const session = await resolve(c);
    if (!session) throw new ApiError(401, 'unauthenticated', 'Authentication required');
    requireOwner(session);
    return { db, register: registerOf(c.env, commerce), session };
  }

  h.get('/admin/recovery', async (c) => {
    const { db, register } = await openRecovery(c);
    return c.json({ data: await recoveryStatus(db, register) });
  });

  h.post('/admin/recovery/open', async (c) => {
    const context = await openRecovery(c);
    await requireWrite(c, context.session);
    const { runId, reason: why } = await readBody(c, z.strictObject({ runId: z.uuid(), reason }));
    const result = await openStore(context.db, context.register, runId, context.session.userId, why,
      (target) => confirmed(c, context, 'recovery.open', target));
    if (!result.ok) throw conflict(result.problem);
    return c.json({ data: { epoch: context.register.epoch, open: true } });
  });
}
