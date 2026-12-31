/**
 * The decision register: what this site decided and nobody else can prove (MP32A contract F).
 *
 * It is a second database (binding REGISTER, worker/register), so restoring the main one does not take
 * it back. No transaction covers both, therefore every change has three steps:
 *
 *   1. `reserve`  writes a numbered intent. Without it nothing happens.
 *   2. the change commits in the main database together with its receipt (commerce_receipts).
 *   3. `finish`   adds the outcome. Until then a change that opens access counts as held.
 *
 * Every step may be repeated with the same result. A crash after step 2 is finished by the job. An intent
 * without a receipt is cancelled only with proof: the job takes its receipt number first, so a request
 * that is still running can no longer commit. Time alone proves nothing.
 *
 * Entries hold IDs, outcomes and times. Never a name, address, email, token or free text.
 */
import type { Bindings } from './config';
import type { CommerceConfig } from './commerce-config';
import { ApiError } from './errors';

export interface Register {
  db: D1Database;
  /** Which store and environment this is, so entries of another one never count. */
  store: string;
  epoch: string;
}
export type Phase = 'intent' | 'committed' | 'cancelled';
export interface Entry {
  seq: number; operation: string; phase: Phase; store: string; epoch: string; action: string; refs: string;
  actor: string | null; evidence: string | null; effective_at: string; recorded_at: string;
}
export interface Decision {
  /** The same for every attempt of one decision. */
  operation: string;
  action: string;
  refs: Record<string, unknown>;
  actor: string | null;
  evidence?: string;
  /** When it took effect. The change and its audit row carry the same time. */
  at?: string;
  /** The order whose access this opens. */
  opens?: string;
  /** It only takes something away, so it may go ahead while the register cannot be reached. */
  protective?: boolean;
}

export const registerDown = () =>
  new ApiError(503, 'service_unavailable', 'This cannot be recorded safely right now, so nothing was changed. Please try again in a few minutes.');

export function registerOf(env: Bindings, commerce: CommerceConfig): Register {
  if (!env.REGISTER) throw new ApiError(503, 'commerce_unavailable', 'Commerce is not currently available');
  return { db: env.REGISTER, store: `${String(env.ENVIRONMENT)}:${commerce.useMock ? 'mock' : commerce.storeIdent}`, epoch: commerce.dataEpoch };
}

const COLUMNS = 'seq, operation, phase, store, epoch, action, refs, actor, evidence, effective_at, recorded_at';

/** Adds an entry, or finds the one that the same attempt left before. Returns its number. */
async function append(reg: Register, e: Omit<Entry, 'seq' | 'store' | 'recorded_at'>): Promise<number> {
  const existing = () => reg.db.prepare(`SELECT ${COLUMNS} FROM entries WHERE operation = ? AND (phase = 'intent') = (? = 'intent')`)
    .bind(e.operation, e.phase).first<Entry>();
  const added = await reg.db.prepare(
    `INSERT INTO entries (${COLUMNS}) SELECT (SELECT COALESCE(MAX(seq), 0) + 1 FROM entries), ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10
     WHERE NOT EXISTS (SELECT 1 FROM entries WHERE operation = ?1 AND (phase = 'intent') = (?2 = 'intent')) RETURNING seq`,
  ).bind(e.operation, e.phase, reg.store, e.epoch, e.action, e.refs, e.actor, e.evidence, e.effective_at, new Date().toISOString()).first<number>('seq');
  if (added !== null) return added;
  const old = await existing();
  if (!old || old.phase !== e.phase || old.action !== e.action || old.refs !== e.refs || old.epoch !== e.epoch || old.store !== reg.store) {
    throw new Error('register_conflict');
  }
  return old.seq;
}

const intent = (reg: Register, d: Decision, at: string) => append(reg, {
  operation: d.operation, phase: 'intent', epoch: reg.epoch, action: d.action, refs: JSON.stringify(d.refs), actor: d.actor,
  evidence: d.evidence ?? null, effective_at: at,
});

/** The receipt belongs in the transaction of the change. Its number can be used once. */
function receiptStatement(db: D1Database, reg: Register, d: Decision, seq: number | null, at: string): D1PreparedStatement {
  return db.prepare(`INSERT INTO commerce_receipts (operation, seq, epoch, action, refs, actor, evidence, opens, state, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
    .bind(d.operation, seq, reg.epoch, d.action, JSON.stringify(d.refs), d.actor, d.evidence ?? null, d.opens ?? null, at);
}

interface Receipt {
  operation: string; seq: number | null; epoch: string; action: string; refs: string; actor: string | null; evidence: string | null;
  state: 'pending' | 'final' | 'barred'; created_at: string;
}

/** Step 3. True when the register holds the outcome. */
export async function finish(db: D1Database, reg: Register, operation: string): Promise<boolean> {
  const r = await db.prepare('SELECT operation, seq, epoch, action, refs, actor, evidence, state, created_at FROM commerce_receipts WHERE operation = ?')
    .bind(operation).first<Receipt>();
  if (!r || r.state === 'barred') return false;
  if (r.state === 'final') return true;
  const entry = { operation, epoch: r.epoch, action: r.action, refs: r.refs, actor: r.actor, evidence: r.evidence, effective_at: r.created_at };
  const seq = await append(reg, { ...entry, phase: 'intent' });
  await append(reg, { ...entry, phase: 'committed' });
  await db.prepare(`UPDATE commerce_receipts SET state = 'final', seq = ? WHERE operation = ? AND state = 'pending'`).bind(seq, operation).run();
  return true;
}

/**
 * Runs a change with its entry in the register. `change` gets the receipt, which must be part of its
 * transaction. `final`: the register confirmed the outcome. If not, the job does it later.
 */
export async function registered<T>(
  db: D1Database, reg: Register, d: Decision, change: (receipt: D1PreparedStatement, seq: number | null, at: string) => Promise<T>,
): Promise<{ result: T; final: boolean }> {
  const at = d.at ?? new Date().toISOString();
  let seq: number | null = null;
  try {
    seq = await intent(reg, d, at);
  } catch {
    if (!d.protective) throw registerDown();
  }
  const result = await change(receiptStatement(db, reg, d, seq, at), seq, at);
  const final = await finish(db, reg, d.operation).catch(() => false);
  return { result, final };
}

/** An intent this old has no request behind it any more. That is only when to look, not the proof. */
const SETTLE_AFTER_MS = 10 * 60_000;

/**
 * The job: gives every receipt its outcome and settles intents without one. Only for the epoch in use.
 * What another epoch left open is a question for the recovery check.
 */
export async function settleRegister(db: D1Database, reg: Register, now: Date, limit = 50): Promise<{ finished: number; cancelled: number }> {
  let finished = 0;
  let cancelled = 0;
  const pending = await db.prepare(`SELECT operation FROM commerce_receipts WHERE state = 'pending' ORDER BY created_at LIMIT ?`).bind(limit).all<{ operation: string }>();
  for (const { operation } of pending.results) if (await finish(db, reg, operation)) finished += 1;
  const open = await reg.db.prepare(
    `SELECT ${COLUMNS} FROM entries i WHERE phase = 'intent' AND epoch = ? AND store = ? AND recorded_at < ?
       AND NOT EXISTS (SELECT 1 FROM entries o WHERE o.operation = i.operation AND o.phase <> 'intent') ORDER BY seq LIMIT ?`,
  ).bind(reg.epoch, reg.store, new Date(now.getTime() - SETTLE_AFTER_MS).toISOString(), limit).all<Entry>();
  for (const e of open.results) {
    await db.prepare(`INSERT INTO commerce_receipts (operation, seq, epoch, action, refs, actor, evidence, state, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'barred', ?) ON CONFLICT (operation) DO NOTHING`)
      .bind(e.operation, e.seq, e.epoch, e.action, e.refs, e.actor, e.evidence, now.toISOString()).run();
    if (await finish(db, reg, e.operation)) { finished += 1; continue; } // it had committed after all
    await append(reg, { ...e, phase: 'cancelled', effective_at: now.toISOString() });
    cancelled += 1;
  }
  return { finished, cancelled };
}

/** What the register has to know of an account. Null: nothing restricts it. */
export const ACCOUNT_STATE = `CASE WHEN u.status IN ('suspended', 'banned', 'deleted') THEN u.status
  WHEN EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.purged_at IS NOT NULL) THEN 'deleted'
  WHEN EXISTS (SELECT 1 FROM deletion_requests d WHERE d.user_id = u.id AND d.cancelled_at IS NULL) THEN 'closing' END`;

/**
 * The job: copies blocked, closing and deleted accounts to the register. The accepted sign-in code stays
 * untouched, so up to one interval can be missing. That is why sign-in stays closed after a restore until
 * the account history is proved another way (runbook).
 */
export async function registerAccounts(db: D1Database, reg: Register, limit = 50): Promise<number> {
  const { results } = await db.prepare(
    `SELECT u.id, COALESCE(${ACCOUNT_STATE}, 'active') AS state FROM users u LEFT JOIN account_receipts r ON r.user_id = u.id
     WHERE COALESCE(${ACCOUNT_STATE}, 'active') <> COALESCE(r.state, 'active') LIMIT ?`,
  ).bind(limit).all<{ id: string; state: string }>();
  for (const { id, state } of results) {
    const operation = crypto.randomUUID();
    await registered(db, reg, { operation, action: 'account.state', refs: { user: id, state }, actor: null }, (receipt) => db.batch([
      receipt,
      db.prepare(`INSERT INTO account_receipts (user_id, state, operation) VALUES (?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET state = excluded.state, operation = excluded.operation`).bind(id, state, operation),
    ]));
  }
  return results.length;
}

// ── Reading it ──────────────────────────────────────────────────────────────

export async function readEntries(db: D1Database, after = 0): Promise<Entry[]> {
  const entries: Entry[] = [];
  for (;;) {
    const { results } = await db.prepare(`SELECT ${COLUMNS} FROM entries WHERE seq > ? ORDER BY seq LIMIT 1000`)
      .bind(entries.at(-1)?.seq ?? after).all<Entry>();
    entries.push(...results);
    if (results.length < 1000) return entries;
  }
}

/** One value for exactly these entries, the same wherever they are stored. */
export async function fingerprintOf(entries: Entry[]): Promise<string> {
  const text = entries.map((e) => JSON.stringify([e.seq, e.operation, e.phase, e.store, e.epoch, e.action, e.refs, e.actor, e.evidence, e.effective_at, e.recorded_at])).join('\n');
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface RegisterStatus { lastSeq: number; copiedSeq: number; copyDue: boolean }
const COPY_EVERY_MS = 7 * 86_400_000;

/** How far both copies of the owner reach, and whether new ones are due. A reminder, never a proof. */
export async function registerStatus(reg: Register, now: Date): Promise<RegisterStatus> {
  const row = await reg.db.prepare(
    `SELECT COALESCE((SELECT MAX(seq) FROM entries), 0) AS last,
       COALESCE((SELECT MAX(through_seq) FROM (SELECT through_seq FROM copies GROUP BY through_seq HAVING COUNT(DISTINCT lower(trim(holder))) >= 2)), 0) AS copied`,
  ).first<{ last: number; copied: number }>();
  const oldest = await reg.db.prepare('SELECT MIN(recorded_at) AS at FROM entries WHERE seq > ?').bind(row!.copied).first<string | null>('at');
  return { lastSeq: row!.last, copiedSeq: row!.copied, copyDue: !!oldest && oldest < new Date(now.getTime() - COPY_EVERY_MS).toISOString() };
}

/** Decisions of this store that took effect, by one value they name. Newest last. */
export async function committedBy(reg: Register, action: string, key: 'ref' | 'transaction' | 'case', value: string): Promise<Entry[]> {
  const { results } = await reg.db.prepare(
    `SELECT ${COLUMNS} FROM entries WHERE action = ? AND phase = 'committed' AND store = ? AND json_extract(refs, ?) = ? ORDER BY seq`,
  ).bind(action, reg.store, `$.${key}`, value).all<Entry>();
  return results;
}
