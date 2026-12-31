/**
 * The way back after a loss or a restore (MP32A contract C and G, steps in PHASE5_COMMERCE_RUNBOOK.md).
 *
 *   closeForRecovery   stops commerce in this database
 *   takeSnapshot       reads. domain/recovery-check.ts compares, and writes nothing either
 *   applyFindings      opens cases and holds, ends old sessions, stops old mail. Never repairs anything
 *   confirmRun         a second person reached the same result from the same inputs
 *   openStore          the owner's confirmed, registered decision. The only way to open again
 *
 * Nothing here merges histories, gives access back or sends mail.
 */
import { compareRecovery, FOLLOW_UP, type Finding, type RecoveryInput, type RecoveryReport, type Snapshot } from '../domain/recovery-check';
import { caseStatements, LOST_REFUND_CODES } from './commerce-cases';
import { assertStatement, isRace } from './commerce-store';
import { ACCOUNT_STATE, finish, readEntries, registered, registerDown, type Register } from './decision-register';
import type { StaffConfirmation } from './commerce-auth';

// ── Closing ─────────────────────────────────────────────────────────────────

/**
 * Closes commerce in this database. Only after a Worker with the new epoch has refused it, because that is
 * the proof that the new epoch is deployed. The same call closes a restored copy again. Repeating is fine.
 */
export async function closeForRecovery(db: D1Database, epoch: string): Promise<void> {
  const state = await db.prepare('SELECT data_epoch, refused_epoch FROM commerce_state WHERE singleton = 1').first<{ data_epoch: string; refused_epoch: string | null }>();
  if (!state || epoch === 'closed' || state.refused_epoch !== epoch) throw new Error('Set COMMERCE_DATA_EPOCH to the new epoch first. No Worker has refused this database with it yet');
  if (await db.prepare('SELECT 1 FROM commerce_receipts WHERE epoch = ?').bind(epoch).first()) throw new Error('This epoch was used before. Choose a new one');
  await db.prepare(`UPDATE commerce_state SET data_epoch = 'closed' WHERE singleton = 1 AND refused_epoch = ?`).bind(epoch).run();
}

// ── Reading ─────────────────────────────────────────────────────────────────

/** No email address, name, reason or token is read, so a report can be shown to the second person. */
const READS: Record<Exclude<keyof Snapshot, 'migrations'>, string> = {
  state: 'SELECT data_epoch, refused_epoch FROM commerce_state',
  orders: 'SELECT id, transaction_id, checkout_id, user_id, status, currency, total_minor, tax_minor, gateway_fee_minor, created_at FROM orders ORDER BY id',
  lines: 'SELECT id, order_id, package_id, product_id, quantity, paid_minor FROM order_lines ORDER BY id',
  entitlements: 'SELECT id, user_id, product_id, order_line_id, source, status, revoked_at FROM entitlements ORDER BY id',
  checkouts: 'SELECT id, order_ref, user_id, lines, status FROM checkouts ORDER BY id',
  requests: 'SELECT id, order_id, user_id, status, decided_by, decided_at FROM refund_requests ORDER BY id',
  audits: `SELECT id, user_id, action, entity_type, entity_id, created_at,
    json_object('confirmation', details ->> 'confirmation', 'productId', details ->> 'productId') AS details FROM activity_log WHERE action GLOB 'commerce.*' ORDER BY id`,
  receipts: 'SELECT operation, seq, epoch, action, refs, state FROM commerce_receipts ORDER BY operation',
  evidence: `SELECT p.*, w.status AS result, w.event_type AS processed_type FROM payment_evidence p
    LEFT JOIN webhook_events w ON w.provider = 'tebex' AND w.event_id = p.event_id ORDER BY p.event_id`,
  webhooks: "SELECT event_id, event_type, status FROM webhook_events WHERE provider = 'tebex' ORDER BY event_id",
  completions: 'SELECT order_id, completion, pending_refunds, counted_refunds, accepted_refunds, refund_hold, undated_open FROM order_evidence ORDER BY order_id',
  users: `SELECT u.id, u.status, COALESCE(${ACCOUNT_STATE}, 'active') AS state FROM users u ORDER BY u.id`,
  mail: `SELECT e.id, e.dedupe_key, e.template, e.user_id, e.status, d.state AS delivery FROM email_outbox e LEFT JOIN mail_deliveries d ON d.id = e.id
    WHERE e.template GLOB 'order_*' ORDER BY e.id`,
  cases: 'SELECT id, reference, subject, transaction_id, user_id, status, outcome FROM recovery_cases ORDER BY id',
  items: 'SELECT case_id, code, entity, entity_id, detail, facts FROM case_items ORDER BY id',
  holds: 'SELECT case_id, transaction_id, released_at FROM commerce_holds ORDER BY case_id, transaction_id',
  links: 'SELECT order_id, case_id, user_id, checkout_id, operation FROM case_links ORDER BY order_id',
  issues: 'SELECT id, kind, order_id, transaction_id, status FROM commerce_issues ORDER BY id',
  products: `SELECT p.id, p.status, p.rights_status, m.package_id, r.basis, r.delivery FROM products p LEFT JOIN product_packages m ON m.product_id = p.id
    LEFT JOIN product_rights r ON r.product_id = p.id ORDER BY p.id`,
  owners: 'SELECT user_id FROM staff_owners ORDER BY user_id',
  refused: 'SELECT event_id, type, received_at, facts FROM refused_events ORDER BY event_id',
  // Never the statement: a report may be shown to the second person.
  claims: `SELECT m.id, m.case_id, m.user_id, m.proof_at, m.created_at, c.reference, c.transaction_id, c.status, c.opened_at
    FROM case_claims m JOIN recovery_cases c ON c.id = m.case_id ORDER BY m.id`,
};

/** One consistent read of everything the comparison needs. */
export async function takeSnapshot(db: D1Database): Promise<Snapshot> {
  const names = Object.keys(READS) as (keyof typeof READS)[];
  const results = await db.batch<Record<string, string | number | null>>([...names.map((n) => db.prepare(READS[n])), db.prepare('SELECT name FROM d1_migrations ORDER BY id')]);
  return Object.fromEntries([...names, 'migrations'].map((name, i) => [name, results[i]!.results])) as unknown as Snapshot;
}

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The report and one value for it together with its exact inputs. The same inputs always give the same value. */
export async function runCheck(snapshot: Snapshot, input: RecoveryInput): Promise<{ report: RecoveryReport; fingerprint: string }> {
  const report = compareRecovery(snapshot, input);
  report.snapshotHash = await sha256(JSON.stringify(snapshot));
  report.registerHash = await sha256(JSON.stringify(input.register));
  return { report, fingerprint: await sha256(JSON.stringify([report, report.snapshotHash, await sha256(JSON.stringify(input))])) };
}

// ── Writing cases and holds ─────────────────────────────────────────────────

const NEXT: Readonly<Record<string, string>> = {
  order_missing: 'Read this payment from Tebex, then find out who made it',
  buyer_unknown: 'Wait for a claim of the buyer and compare it with the register',
  refund_request_missing: 'Ask the customer for the text of the request again and keep its first date',
  claim_missing: 'Ask the customer for the text of the claim again. Its reference and first date stay',
  claim_competing: 'Settle the competing claims first. Nobody gets this purchase until then',
  mail_quarantined: 'Tell the buyer what the order shows now, or settle the case with a note',
  mail_missing: 'Tell the buyer what the order shows now, or settle the case with a note',
  mail_failed: 'Tell the buyer what the order shows now, or settle the case with a note',
};
/** The text a recovered claim gets in place of the one that was lost. The customer is asked for it again. */
const LOST_STATEMENT = 'The text of this report was lost in a technical fault. We ask the customer for it again.';

/**
 * Puts every finding into a case and closes the payment it concerns. Repeating the same report changes
 * nothing. Then it looks whether everything is in place and only then records the run.
 */
export async function applyFindings(db: D1Database, checked: { report: RecoveryReport; fingerprint: string }, by: string, now: Date): Promise<{ runId: string; cases: number }> {
  const { report, fingerprint } = checked;
  const at = now.toISOString();
  const state = await db.prepare('SELECT data_epoch, refused_epoch FROM commerce_state WHERE singleton = 1').first<{ data_epoch: string; refused_epoch: string | null }>();
  if (state?.data_epoch !== 'closed' || state.refused_epoch !== report.meta.epoch) throw new Error('This database is not closed for this epoch');
  const existing = await db.prepare(`SELECT id, fingerprint FROM recovery_runs WHERE epoch = ? AND state <> 'stale'`).bind(report.meta.epoch).first<{ id: string; fingerprint: string }>();

  if (existing?.fingerprint === fingerprint) return { runId: existing.id, cases: new Set(report.findings.map((f) => f.subject)).size };
  if (!report.registerHash || report.snapshotHash !== await sha256(JSON.stringify(await takeSnapshot(db)))) {
    throw new Error('The database changed after comparison. Export and check again');
  }

  // First what must not go out or go on any more: old mail, old sessions and old proofs.
  await db.batch([
    db.prepare(`UPDATE email_outbox SET status = 'failed' WHERE status = 'pending' AND template GLOB 'order_*'`),
    db.prepare(`UPDATE sessions SET revoked_at = max(?1, last_seen_at), revoke_reason = 'admin_revoked' WHERE revoked_at IS NULL`).bind(at),
    db.prepare(`UPDATE auth_tokens SET superseded_at = max(?1, created_at) WHERE consumed_at IS NULL AND superseded_at IS NULL`).bind(at),
  ]);

  const bySubject = new Map<string, Finding[]>();
  for (const f of report.findings) bySubject.set(f.subject, [...(bySubject.get(f.subject) ?? []), f]);
  for (const [subject, findings] of bySubject) {
    const { tx, userId } = findings[0]!;
    const next = findings.map((f) => NEXT[f.code]).find(Boolean) ?? (findings.some((f) => LOST_REFUND_CODES.includes(f.code)) ? 'Compare the refund decision with the register' : 'Compare this record with Tebex and the register');
    // A claim that the register holds comes back as it was acknowledged: reference, date, account. Never its text.
    const recovered = findings.flatMap((f) => f.recover ? [f.recover] : []);
    const recover = recovered[0];
    const hold = tx !== null && !subject.startsWith('claim:') && findings.some((f) => !FOLLOW_UP.has(f.code));
    await db.batch([
      ...caseStatements(db, {
        subject, transactionId: tx, userId, source: 'check', actor: 'operator', hold, nextAction: next,
        items: findings.map((f) => ({ code: f.code, entity: f.entity, entityId: f.entityId, detail: f.detail, facts: f.facts ?? null })),
        ...(recover ? { id: recover.caseId, reference: recover.reference, openedAt: recover.openedAt } : {}),
      }, at),
      ...recovered.map((recover) => db.prepare(`INSERT INTO case_claims (id, case_id, user_id, statement, proof_at, created_at)
        SELECT ?, c.id, ?, ?, ?, ? FROM recovery_cases c WHERE c.subject = ? AND c.status = 'open' AND EXISTS (SELECT 1 FROM users u WHERE u.id = ?2)
        ON CONFLICT (id) DO NOTHING`).bind(recover.claim, recover.user, LOST_STATEMENT, recover.proofAt, recover.createdAt, subject)),
      ...(tx === null ? [] : findings.flatMap((f) => f.bar ? [db.prepare(
        `INSERT INTO access_bars (transaction_id, product_id, revoked_at, case_id, created_at) SELECT ?, ?, ?, c.id, ? FROM recovery_cases c WHERE c.subject = ? AND c.status = 'open' ON CONFLICT DO NOTHING`,
      ).bind(tx, f.bar.product, f.bar.at, at, subject)] : [])),
      ...findings.flatMap((f) => f.block ? [db.prepare(`UPDATE users SET status = ?, updated_at = max(?, updated_at) WHERE id = ? AND status = 'active'`)
        .bind(f.block === 'banned' ? 'banned' : 'suspended', at, f.entityId)] : []),
    ]);
  }

  // Nothing counts as done because it was sent to the database. Look.
  const missing: string[] = [];
  const open = new Set((await db.prepare('SELECT DISTINCT transaction_id AS tx FROM commerce_holds WHERE released_at IS NULL').all<{ tx: string }>()).results.map((r) => r.tx));
  const subjects = new Set((await db.prepare('SELECT DISTINCT subject FROM recovery_cases').all<{ subject: string }>()).results.map((r) => r.subject));
  for (const [subject, list] of bySubject) {
    const first = list[0]!;
    const holds = first.tx !== null && !subject.startsWith('claim:') && list.some((f) => !FOLLOW_UP.has(f.code));
    if (!subjects.has(subject) || (holds && !open.has(first.tx!))) missing.push(subject);
  }
  const storedItems = (await db.prepare(`SELECT c.subject, i.code, i.entity, i.entity_id, i.detail, i.facts
    FROM case_items i JOIN recovery_cases c ON c.id = i.case_id WHERE c.status = 'open' OR c.outcome = 'closed'`)
    .all<{ subject: string; code: string; entity: string; entity_id: string; detail: string; facts: string | null }>()).results;
  const recorded = new Set(storedItems.map((i) => JSON.stringify([i.subject, i.code, i.entity, i.entity_id, i.detail, i.facts])));
  for (const f of report.findings) {
    if (!recorded.has(JSON.stringify([f.subject, f.code, f.entity, f.entityId, f.detail.slice(0, 2000), f.facts ? JSON.stringify(f.facts) : null]))) missing.push(f.subject);
  }
  const claims = new Set((await db.prepare('SELECT id FROM case_claims').all<{ id: string }>()).results.map((r) => r.id));
  for (const f of report.findings) {
    // An account that no longer exists cannot claim anything again. Its case comes back without the claim.
    if (f.recover && !claims.has(f.recover.claim) && await db.prepare('SELECT 1 FROM users WHERE id = ?').bind(f.recover.user).first()) missing.push(f.subject);
  }
  const left = await db.prepare(
    `SELECT (SELECT COUNT(*) FROM usable_access a JOIN order_lines l ON l.id = a.order_line_id JOIN orders o ON o.id = l.order_id JOIN commerce_holds h ON h.transaction_id = o.transaction_id AND h.released_at IS NULL)
       + (SELECT COUNT(*) FROM sessions WHERE revoked_at IS NULL)
       + (SELECT COUNT(*) FROM email_outbox WHERE status = 'pending' AND template GLOB 'order_*' AND template <> 'order_case') AS n`,
  ).first<number>('n');
  const blocked = report.findings.filter((f) => f.block);
  for (const f of blocked) if (await db.prepare(`SELECT 1 FROM users WHERE id = ? AND status = 'active'`).bind(f.entityId).first()) missing.push(f.subject);
  if (missing.length || left) throw new Error(`Not everything is in place: ${missing.join(', ') || `${left} open records`}`);

  const snapshotHash = await currentHash(db);
  const runId = crypto.randomUUID();
  await db.batch([
    db.prepare(`UPDATE recovery_runs SET state = 'stale' WHERE epoch = ? AND state IN ('checked', 'confirmed', 'approved')`).bind(report.meta.epoch),
    db.prepare(`INSERT INTO recovery_runs (id, epoch, fingerprint, cutoff, blockers, findings, applied_by, created_at, boundary, snapshot_hash, register_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT value FROM recovery_boundary), ?, ?)`)
      .bind(runId, report.meta.epoch, fingerprint, report.meta.cutoff, report.blockers.length, report.findings.length, by, at, snapshotHash, report.registerHash),
  ]);
  return { runId, cases: bySubject.size };
}

/** The result of the second person, who ran the check on the same files. */
export async function confirmRun(db: D1Database, runId: string, fingerprint: string, by: string, now: Date): Promise<void> {
  const run = await db.prepare('SELECT fingerprint, blockers, applied_by, state FROM recovery_runs WHERE id = ?').bind(runId)
    .first<{ fingerprint: string; blockers: number; applied_by: string; state: string }>();
  if (!run || run.state !== 'checked') throw new Error('This run does not wait for a second result');
  if (run.blockers > 0) throw new Error('This run has reasons to stay closed. Remove them and check again');
  if (run.fingerprint !== fingerprint) throw new Error('The second result is another one. Find out why and check again');
  if (run.applied_by.trim().toLowerCase() === by.trim().toLowerCase()) throw new Error('The second result has to come from another person');
  await db.prepare(`UPDATE recovery_runs SET state = 'confirmed', second_fingerprint = ?, second_by = ?, second_at = ? WHERE id = ?`).bind(fingerprint, by, now.toISOString(), runId).run();
}

// ── Opening ─────────────────────────────────────────────────────────────────

async function currentHash(db: D1Database) {
  const snapshot = await takeSnapshot(db);
  snapshot.receipts = snapshot.receipts.filter((r) => r.action !== 'recovery.open');
  return sha256(JSON.stringify(snapshot));
}

interface Run { snapshot_hash: string; register_hash: string; boundary: string; id: string; epoch: string; fingerprint: string; cutoff: string; blockers: number; findings: number; state: string; operation: string | null; created_at: string; second_by: string | null }
const runOf = (db: D1Database, where: string, value: string) => db.prepare(
  `SELECT snapshot_hash, register_hash, boundary, id, epoch, fingerprint, cutoff, blockers, findings, state, operation, created_at, second_by FROM recovery_runs WHERE ${where} = ? AND state <> 'stale'`,
).bind(value).first<Run>();

/** Why this run may not open the store now. Null: it may. */
async function staleReason(db: D1Database, register: Register, run: Run): Promise<string | null> {
  if (run.blockers > 0) return 'The comparison has reasons to stay closed';
  if (await db.prepare('SELECT 1 FROM refused_events WHERE received_at > ?').bind(run.cutoff).first()) return 'Tebex sent new events after the comparison. Check again';
  if (run.boundary !== await db.prepare('SELECT value FROM recovery_boundary').first('value') || run.snapshot_hash !== await currentHash(db)) {
    return 'The cases or records changed after the comparison. Check again';
  }
  try {
    const entries = await readEntries(register.db);
    const previous = entries.filter((e) => e.operation !== run.operation || e.action !== 'recovery.open');
    if (await sha256(JSON.stringify(previous)) !== run.register_hash) return 'The register changed after the comparison. Check again';
    if (entries.some((e) => e.operation === run.operation && (e.epoch !== run.epoch || JSON.parse(e.refs).run !== run.id))) return 'The opening receipt does not match';
  } catch {
    throw registerDown();
  }
  return null;
}

/** What the recovery page shows. Counts and times only. */
export async function recoveryStatus(db: D1Database, register: Register) {
  const state = await db.prepare('SELECT data_epoch FROM commerce_state WHERE singleton = 1').first<string>('data_epoch');
  const run = await runOf(db, 'epoch', register.epoch);
  const open = state === register.epoch;
  return {
    open, epoch: register.epoch, openCases: await db.prepare(`SELECT COUNT(*) AS n FROM recovery_cases WHERE status = 'open'`).first<number>('n'),
    run: run && { id: run.id, fingerprint: run.fingerprint, cutoff: run.cutoff, blockers: run.blockers, findings: run.findings, state: run.state, secondBy: run.second_by },
    problem: open ? null : !run ? 'No comparison has been applied for this epoch' : run.state === 'checked' ? (run.blockers ? 'The comparison has reasons to stay closed' : 'A second person has to repeat the comparison')
      : await staleReason(db, register, run),
  };
}

/**
 * Opens the store: registered, approved with the owner's passkey for exactly this report, and final in the
 * register before the first request is let in. Interrupted after the approval, the same call goes on.
 */
export async function openStore(
  db: D1Database, register: Register, runId: string, actor: string, why: string, confirm: (target: string) => Promise<StaffConfirmation>,
): Promise<{ ok: true } | { ok: false; problem: string }> {
  const no = (problem: string) => ({ ok: false as const, problem });
  const run = await runOf(db, 'id', runId);
  if (!run || run.epoch !== register.epoch) return no('This comparison does not belong to the epoch in use');
  if (run.state === 'opened') return { ok: true };
  if (run.state === 'checked') return no('A second person has to repeat the comparison first');
  const stale = await staleReason(db, register, run);
  if (stale) {
    await db.prepare(`UPDATE recovery_runs SET state = 'stale' WHERE id = ?`).bind(run.id).run();
    return no(stale);
  }
  let operation = run.operation;
  try {
    if (run.state === 'confirmed') {
      const confirmation = await confirm(`${run.id}:${run.fingerprint}`);
      operation = confirmation.operation;
      await registered(db, register, { operation, action: 'recovery.open', actor, refs: { run: run.id, fingerprint: run.fingerprint, epoch: run.epoch } }, (receipt, seq, at) => db.batch([
        receipt, ...confirmation.statements,
        assertStatement(db, `EXISTS (SELECT 1 FROM commerce_state WHERE data_epoch = 'closed' AND refused_epoch = ?)`, run.epoch),
        db.prepare(`UPDATE recovery_runs SET state = 'approved', operation = ? WHERE id = ?`).bind(operation, run.id),
        db.prepare(`INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at) VALUES (?, ?, 'admin', 'recovery.open', 'recovery_run', ?, ?, ?)`)
          .bind(crypto.randomUUID(), actor, run.id, JSON.stringify({ reason: why, fingerprint: run.fingerprint, confirmation: operation, receipt: seq }), at),
      ]));
    }
    if (!await finish(db, register, operation!).catch(() => false)) throw registerDown();
    if (await staleReason(db, register, { ...run, operation })) return no('Something changed while opening. The store stays closed. Reload and check again');
    // An event that came in meanwhile stops this in the database itself (0030 commerce_state_opening).
    await db.batch([
      db.prepare('UPDATE commerce_state SET data_epoch = ?, refused_epoch = NULL WHERE singleton = 1').bind(run.epoch),
      db.prepare(`UPDATE recovery_runs SET state = 'opened' WHERE id = ?`).bind(run.id),
    ]);
  } catch (error) {
    if (isRace(error) || /commerce_opening|recovery_run/.test(String(error))) return no('Something changed while opening. The store stays closed. Reload and check again');
    throw error;
  }
  await markOpened(db, register, run);
  return { ok: true };
}

/**
 * The register learns that this epoch is now in use, so no restored copy can be opened with it again. If the
 * register cannot be reached the approval it already holds blocks the epoch as well (recovery-check.ts).
 */
async function markOpened(db: D1Database, register: Register, run: Run): Promise<void> {
  const operation = crypto.randomUUID();
  await registered(db, register, { operation, action: 'recovery.opened', actor: null, protective: true, refs: { run: run.id, epoch: run.epoch } },
    (receipt) => db.batch([receipt])).catch(() => undefined);
}
