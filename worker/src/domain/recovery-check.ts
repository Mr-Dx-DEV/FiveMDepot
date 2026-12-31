/**
 * The comparison after a loss or a restore (MP32A contract C and E). Pure: it reads its input and changes
 * nothing. The database is checked against two outside witnesses, Tebex for money and the decision register
 * for what this site decided. Both directions, because a missing record leaves no trace where it was.
 *
 * A difference becomes a finding. It never says which side is right. Whatever affects the store as a whole,
 * or makes the extent of the loss unknown, is a blocker: then the store stays closed.
 */
import { orderRefOf, paidAmount, parseQuote, paymentFacts, paymentIssues, PAYMENT_STATUS, paymentSubject, type PaymentFacts, type PaymentSubject } from './payment-check';

type Row = Record<string, string | number | null>;
/** What lib/commerce-recovery.ts reads from the database. Column names as in the tables. */
export interface Snapshot {
  state: Row[]; orders: Row[]; lines: Row[]; entitlements: Row[]; checkouts: Row[]; requests: Row[]; audits: Row[]; receipts: Row[];
  webhooks: Row[]; evidence: Row[]; completions: Row[]; users: Row[]; mail: Row[]; cases: Row[]; items: Row[]; holds: Row[]; links: Row[]; issues: Row[];
  products: Row[]; refused: Row[]; owners: Row[]; migrations: Row[];
  /** Customer claims without their text: claim, case, account, transaction and times. */
  claims: Row[];
}
export interface RegisterEntry {
  seq: number; operation: string; phase: string; store: string; epoch: string; action: string; refs: string; actor: string | null;
  evidence: string | null; effective_at: string; recorded_at: string;
}
export interface RecoveryInput {
  meta: {
    store: string; environment: string; revision: string;
    /** The new epoch that all traffic already uses. */
    epoch: string;
    /** Nothing after this moment was looked at. */
    cutoff: string;
    /** How the database came back, in one sentence. */
    wayBack: string;
    /** Where the unchanged database from before this recovery is kept, in case the recovery itself fails. */
    rollback: string;
    /** Noted when commerce was closed, before anything was restored: the last register number and who saw it. */
    closure: { at: string; lastSeq: number; witness: string } | null;
  };
  register: RegisterEntry[];
  /** The owner's copies outside this account, read from those copies. `matches`: the same entries, compared one by one. */
  copies: { holder: string; throughSeq: number; matches: boolean }[];
  provider: {
    from: string; to: string; pages: number[]; pageCount: number; total: number; payments: unknown[];
    /** Every signed event of the same time, as Tebex recorded it, each ID once. */
    events: { id: string; type: string; date: string | null; subject: unknown }[]; eventTotal: number;
  } | null;
  /** Proof of every blocked, closing or deleted account and of the store owners up to `through`, from outside the restored database. */
  accounts: { through: string; source: string; states: { user: string; state: string }[]; owners: string[] } | null;
}
export interface Finding {
  subject: string; tx: string | null; userId: string | null; code: string; entity: string; entityId: string; detail: string;
  /** This access ended for good, at this recorded time. */
  bar?: { product: string; at: string | null };
  /** This account was blocked or deleted and is open in the database. */
  block?: string;
  /** What the outside witness said. Stored with the case, so a settlement has to meet it. IDs, dates and amounts only. */
  facts?: Record<string, unknown>;
  /** A customer claim that the register holds and the database lost. The case comes back with these values. */
  recover?: { caseId: string; createdAt: string; reference: string; claim: string; user: string; tx: string; openedAt: string; proofAt: string };
}

/**
 * Reasons that need a tracked follow-up but say nothing against the purchase itself. They open a case
 * without a hold. Everything else keeps the payment closed until a person settles it.
 */
export const FOLLOW_UP = new Set(['mail_followup', 'mail_quarantined', 'mail_missing', 'mail_failed', 'claim_missing', 'claim_unregistered']);
/** Decisions that take something away. One that may have taken effect in what was lost keeps the purchase closed. */
export const RESTRICTIVE = new Set(['entitlement.revoke', 'order.pause', 'refund.decide', 'account.state', 'file.withdraw']);
export interface RecoveryReport {
  format: 1;
  snapshotHash?: string;
  registerHash?: string;
  meta: RecoveryInput['meta'];
  counts: Record<string, number>;
  blockers: { code: string; detail: string }[];
  findings: Finding[];
}

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v as string | number));
function group<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = map.get(k);
    if (list) list.push(row); else map.set(k, [row]);
  }
  return map;
}
/** The last row with a key wins. */
const index = <T>(rows: T[], key: (row: T) => string) => new Map(rows.map((row) => [key(row), row]));
const json = (text: unknown): Record<string, unknown> => {
  try { return (JSON.parse(s(text)) ?? {}) as Record<string, unknown>; } catch { return {}; }
};
const amount = (m: { minor: number; currency: string }) => `${m.minor} ${m.currency}`;
/** A date of Tebex in the form this site records, or null when it has none that can be used. */
export function isoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}
/** Everything of a payment except its current status, which a later refund or dispute changes. */
const withoutStatus = (f: PaymentFacts) => JSON.stringify({ ...f, status: 0 });
/** What an order line records of a reported line (commerce-store.ts lineRows). */
const lineFacts = (lines: PaymentFacts['lines']) => [...new Map(lines.map((l) => [l.id, `${l.id} x${l.quantity} ${(l.paid ?? l.base)?.minor ?? 0}`])).values()].sort();

const FINANCIAL = ['payment.completed', 'payment.refunded', 'payment.dispute.opened', 'payment.dispute.won', 'payment.dispute.lost'];
/** Staff decisions that must have an audit row with the same confirmation. */
const AUDITED = new Set(['order.status', 'order.pause', 'order.reconcile', 'refund.decide', 'entitlement.revoke', 'package.map', 'package.sync', 'rights.verify',
  'product.status', 'file.publish', 'file.withdraw', 'issue.resolve', 'case.link', 'case.settle']);
const TERMINAL = ['refunded', 'charged_back'];
/** The order states that fit what a payment shows at Tebex. */
const FITS: Readonly<Record<number, string[]>> = {
  [PAYMENT_STATUS.complete]: ['paid', 'review'], [PAYMENT_STATUS.refund]: ['refunded'], [PAYMENT_STATUS.chargeback]: ['disputed', 'charged_back'],
  [PAYMENT_STATUS.declined]: ['declined'],
};

export function compareRecovery(db: Snapshot, input: RecoveryInput): RecoveryReport {
  const { meta, register, provider } = input;
  const blockers: RecoveryReport['blockers'] = [];
  const findings: Finding[] = [];
  const block = (code: string, detail = '') => { blockers.push({ code, detail }); };

  const orders = index(db.orders, (o) => s(o.transaction_id));
  const orderById = index(db.orders, (o) => s(o.id));
  const linesOf = group(db.lines, (l) => s(l.order_id));
  const lineById = index(db.lines, (l) => s(l.id));
  const accessOf = group(db.entitlements, (e) => s(e.order_line_id));
  const accessById = index(db.entitlements, (e) => s(e.id));
  const checkoutById = index(db.checkouts, (c) => s(c.id));
  const requestById = index(db.requests, (r) => s(r.id));
  const requestOf = index(db.requests, (r) => s(r.order_id));
  const receipts = index(db.receipts, (r) => s(r.operation));
  const completionOf = index(db.completions, (c) => s(c.order_id));
  const evidenceOf = group(db.evidence, (e) => s(e.transaction_id));
  const caseById = index(db.cases, (c) => s(c.id));
  const issueById = index(db.issues, (i) => s(i.id));
  const userById = index(db.users, (u) => s(u.id));
  const productById = index(db.products, (p) => s(p.id));
  const auditOf = group(db.audits, (a) => s(json(a.details).confirmation));
  const held = new Set(db.holds.filter((h) => h.released_at === null).map((h) => s(h.transaction_id)));

  const txOfOrder = (id: unknown) => (orderById.get(s(id))?.transaction_id as string | undefined) ?? null;
  const txOfAccess = (id: unknown) => txOfOrder(lineById.get(s(accessById.get(s(id))?.order_line_id))?.order_id);
  function add(tx: string | null, code: string, entity: string, entityId: unknown, detail = '', extra: Omit<Partial<Finding>, 'tx' | 'code' | 'entity' | 'entityId' | 'detail' | 'userId'> = {}): void {
    const owner = tx ? orders.get(tx)?.user_id : null;
    const { subject, ...rest } = extra;
    findings.push({
      subject: subject ?? (tx ? `payment:${tx}` : `${entity}:${s(entityId) || '-'}`), tx, userId: subject?.startsWith('claim:') ? null : typeof owner === 'string' ? owner : null,
      code, entity, entityId: s(entityId) || '-', detail, ...rest,
    });
  }

  // ── The boundary of what was looked at ──────────────────────────────────────

  if (!isoDate(meta.cutoff) || !meta.store.trim() || !meta.environment.trim() || !meta.revision.trim()
    || !isoDate(meta.closure?.at) || !Number.isSafeInteger(meta.closure?.lastSeq) || (meta.closure?.lastSeq ?? -1) < 0) block('boundary_unknown');
  const state = db.state[0];
  if (state?.data_epoch !== 'closed') block('database_open', 'Commerce is not closed in this database');
  if (state?.refused_epoch !== meta.epoch) block('epoch_not_in_use', 'No Worker with the new epoch has refused this database yet');
  // An epoch is used once. After a restore the main database may have forgotten it, the register has not.
  const sameEpoch = register.filter((e) => e.epoch === meta.epoch);
  if (sameEpoch.some((e) => e.action !== 'recovery.open')) block('epoch_used_before', `${meta.epoch} was opened or used before. Choose a new epoch`);
  else if (sameEpoch.length) block('epoch_opening_unfinished', `An opening with ${meta.epoch} was approved and may have taken effect. Finish it on the same database, or choose a new epoch`);
  for (const number of ['0030', '0031']) if (!db.migrations.some((m) => s(m.name).startsWith(number + '_'))) block('schema', `Migration ${number} is not applied`);
  if (meta.wayBack.trim().length < 10) block('way_back_unknown');
  if (meta.rollback.trim().length < 10) block('rollback_missing', 'Nothing says where the unchanged database is kept');
  const late = db.refused.filter((e) => s(e.received_at) > meta.cutoff).length;
  if (late) block('events_after_cutoff', `${late} signed events arrived after the cutoff`);

  // ── The register itself ────────────────────────────────────────────────────

  const last = register.at(-1)?.seq ?? 0;
  if (register.some((e) => !isoDate(e.recorded_at) || e.recorded_at > meta.cutoff)) block('register_after_cutoff');
  if (register.some((e, i) => e.seq !== i + 1)) block('register_gap', 'A number is missing');
  if (register.some((e) => e.store !== meta.store)) block('register_other_store');
  for (const copy of input.copies) {
    if (!copy.matches) block('register_differs_from_copy', copy.holder);
    if (copy.throughSeq > last) block('register_behind_copy', `${copy.holder} holds ${copy.throughSeq}, the register ends at ${last}`);
  }
  // A gap in the numbers shows a lost entry, but not a lost end. Only someone outside can vouch for that.
  const full = new Set(input.copies.filter((c) => c.matches && c.throughSeq === last).map((c) => c.holder.trim().toLowerCase()));
  if (last > 0 && full.size < 2) block('register_copies', 'Two people have to hold a copy that reaches the last entry');
  if (!meta.closure || meta.closure.witness.trim().length < 3) block('register_end_unproved', 'Nobody noted the last register number when commerce was closed');
  else {
    if (meta.closure.lastSeq > last) block('register_lost_tail', `Entry ${meta.closure.lastSeq} was seen, the register ends at ${last}`);
    if (meta.closure.at > meta.cutoff) block('cutoff_before_closure');
  }
  for (const entries of group(register, (e) => e.operation).values()) {
    const [first, end] = entries;
    if (first?.phase !== 'intent' || entries.length > 2 || (end && (!['committed', 'cancelled'].includes(end.phase)
      || first.action !== end.action || first.epoch !== end.epoch || first.actor !== end.actor || first.refs !== end.refs || first.evidence !== end.evidence
      || (end.phase === 'committed' && first.effective_at !== end.effective_at)))) block('register_contradicts', first?.operation);
  }
  const bySeq = index(register, (e) => String(e.seq));
  for (const r of db.receipts) {
    if (r.seq === null) continue;
    const e = bySeq.get(s(r.seq));
    if (Number(r.seq) > last) block('register_lost_tail', `The database knows entry ${r.seq}, the register ends at ${last}`);
    else if (e && (e.operation !== r.operation || e.action !== r.action || e.refs !== r.refs)) block('register_contradicts', `Entry ${r.seq}`);
  }

  // ── The list of Tebex ──────────────────────────────────────────────────────

  const payments = new Map<string, PaymentSubject>();
  if (!provider) block('provider_missing', 'There is no complete payment list of Tebex');
  else {
    if (!isoDate(provider.from) || !isoDate(provider.to) || provider.from > meta.cutoff || provider.pageCount < 1
      || provider.pages.some((n) => !Number.isSafeInteger(n) || n < 0)) block('provider_range');
    const conflicts = new Set<string>();
    let unreadable = 0;
    for (const raw of provider.payments) {
      const parsed = paymentSubject.safeParse(raw);
      if (!parsed.success) { unreadable += 1; continue; }
      const known = payments.get(parsed.data.transaction_id);
      // Pages may overlap. The same payment twice is fine, two answers about it are not.
      if (known && JSON.stringify(paymentFacts(known)) !== JSON.stringify(paymentFacts(parsed.data))) conflicts.add(parsed.data.transaction_id);
      payments.set(parsed.data.transaction_id, parsed.data);
    }
    if (unreadable) block('provider_unreadable', `${unreadable} payments`);
    if (conflicts.size) block('provider_changed', `The list contradicts itself for ${[...conflicts].sort().join(', ')}. Read it again`);
    if (provider.pages.length !== provider.pageCount || provider.pages.reduce((a, b) => a + b, 0) !== provider.payments.length || payments.size + unreadable !== provider.total) {
      block('provider_incomplete', `${provider.pages.length} of ${provider.pageCount} pages, ${payments.size} of ${provider.total} payments`);
    }
    const eventIds = provider.events.map((e) => e.id);
    const unique = new Set(eventIds);
    if (unique.size !== eventIds.length) block('provider_duplicate_event', `${eventIds.length - unique.size} event IDs are listed more than once. Read the history again`);
    if (unique.size !== provider.eventTotal || provider.events.length !== provider.eventTotal) block('provider_history_incomplete', `${unique.size} of ${provider.eventTotal} events`);
    // An event that a closed Worker refused is part of the history, whenever it arrived.
    const outsideEvents = index(provider.events, (event) => event.id);
    const refusedOut = db.refused.filter((e) => {
      const outside = outsideEvents.get(s(e.event_id));
      if (!outside || outside.type !== e.type || !FINANCIAL.includes(outside.type)) return true;
      const p = paymentSubject.safeParse(outside.subject);
      return !p.success || e.facts !== JSON.stringify([p.data.transaction_id, isoDate(outside.date), paymentFacts(p.data)]);
    });
    if (refusedOut.length) block('refused_event_unaccounted', `${refusedOut.length} refused events are not in the history of Tebex: ${refusedOut.map((e) => s(e.event_id)).sort().join(', ').slice(0, 500)}`);
    if (eventIds.some((id) => typeof id !== 'string' || !id.trim() || id.length > 200)) block('provider_unreadable');
    const first = [...register.slice(0, 1).map((e) => e.recorded_at), ...db.orders.map((o) => s(o.created_at))].sort()[0];
    if (first && provider.from > first) block('provider_range', `Starts at ${provider.from}, the first record is from ${first}`);
    if (provider.to < meta.cutoff) block('provider_range', `Ends at ${provider.to}, before the cutoff`);
  }

  // ── Register to database ───────────────────────────────────────────────────

  const outcomes = index(register.filter((e) => e.phase !== 'intent'), (e) => e.operation);
  const done = register.filter((e) => e.phase === 'committed');
  const doneBy = group(done, (e) => e.action);
  const committed = (action: string) => doneBy.get(action) ?? [];
  type Refs = Record<string, string | null | undefined>;
  const refsOf = (e: RegisterEntry) => json(e.refs) as Refs;
  const txByRef = new Map<string, string>();
  for (const p of payments.values()) { const ref = orderRefOf(p); if (ref) txByRef.set(ref, p.transaction_id); }
  for (const e of db.evidence) if (e.order_ref) txByRef.set(s(e.order_ref), s(e.transaction_id));
  const txOf = (refs: Refs) => refs.transaction ?? (refs.ref ? txByRef.get(refs.ref) ?? null : null);

  for (const e of register) {
    if (e.phase !== 'intent' || ['recovery.open', 'recovery.opened'].includes(e.action)) continue;
    const outcome = outcomes.get(e.operation);
    const receipt = receipts.get(e.operation);
    const tx = txOf(refsOf(e));
    const what = `${e.action}, entry ${e.seq}`;
    // Not called off just because it looks unfinished: it may have taken effect in what was lost.
    const releasedPause = e.action === 'order.pause' && outcome?.phase === 'committed' && committed('case.settle').some((later) => {
      const refs = json(later.refs);
      return later.seq > outcome.seq && later.evidence && refs.transaction === tx && refs.order === refsOf(e).order
        && refs.outcome === 'released' && Array.isArray(refs.pauses) && refs.pauses.includes(e.operation);
    });
    const facts = { facts: { action: e.action, releasedPause } };
    if (e.action === 'notice.attempt' || e.action === 'notice.result') {
      const refs = refsOf(e);
      const mail = db.mail.find((m) => m.id === refs.notice);
      if (!outcome || (outcome.phase === 'committed' && (!receipt || !mail || mail.status !== 'sent'
        || mail.user_id !== refs.user || mail.dedupe_key !== refs.key || (refs.state && mail.delivery !== refs.state)))) {
        add(tx, 'mail_followup', 'mail', refs.notice, `Entry ${e.seq}, ${e.action}. Check the delivery record before contacting the buyer`);
      }
      continue;
    }
    if (e.action === 'case.claim' && outcome?.phase === 'committed' && !receipt) {
      add(tx, 'receipt_missing', 'decision', e.operation, what, { ...facts, subject: `claim:${refsOf(e).user}:${tx}` });
      continue;
    }
    if (!outcome) add(tx, 'decision_unfinished', 'decision', e.operation, what, facts);
    else if (outcome.phase === 'committed' && !receipt) add(tx, 'receipt_missing', 'decision', e.operation, what, facts);
    else if (receipt && (outcome.phase === 'committed') === (receipt.state === 'barred')) add(tx, 'receipt_contradicts', 'decision', e.operation, what, facts);
  }
  const known = new Set(register.map((e) => e.operation));
  for (const r of db.receipts) if (!known.has(s(r.operation))) add(txOf(json(r.refs) as Refs), 'receipt_unregistered', 'decision', r.operation, s(r.action), { facts: { action: s(r.action) } });

  const quotes = new Map<string, { seq: number; user: string; lines: string }>();
  for (const e of committed('checkout')) {
    const refs = json(e.refs) as { checkout: string; ref: string; user: string; lines: unknown };
    const lines = JSON.stringify(parseQuote(JSON.stringify(refs.lines)));
    quotes.set(refs.checkout, { seq: e.seq, user: refs.user, lines });
    const local = checkoutById.get(refs.checkout);
    const tx = txByRef.get(refs.ref) ?? null;
    if (!local) add(tx, 'checkout_missing', 'checkout', refs.checkout, `Entry ${e.seq}`, {
      facts: { user: refs.user, ref: refs.ref, products: parseQuote(lines)?.map((line) => line.productId) ?? [] },
    });
    else if (local.user_id !== refs.user || local.order_ref !== refs.ref || JSON.stringify(parseQuote(s(local.lines))) !== lines) {
      add(tx, 'checkout_differs', 'checkout', refs.checkout, `Entry ${e.seq}`);
    }
  }
  for (const e of committed('refund.request')) {
    const refs = refsOf(e);
    const row = requestById.get(s(refs.request));
    if (!row) add(txOf(refs), 'refund_request_missing', 'refund_request', refs.request, `Requested at ${e.effective_at}, entry ${e.seq}`);
    else if (row.order_id !== refs.order || row.user_id !== refs.user) add(txOf(refs), 'refund_request_differs', 'refund_request', refs.request, `Entry ${e.seq}`);
  }
  for (const e of committed('refund.decide')) {
    const refs = refsOf(e);
    const row = requestById.get(s(refs.request));
    const said = `${refs.decision} at ${e.effective_at}, entry ${e.seq}`;
    if (!row || row.status === 'pending') add(txOf(refs), 'refund_decision_missing', 'refund_request', refs.request, said);
    else if (row.status !== refs.decision || row.decided_at !== e.effective_at || row.decided_by !== e.actor) {
      add(txOf(refs), 'refund_decision_differs', 'refund_request', refs.request, `${said}. Here: ${row.status} at ${row.decided_at}`);
    }
  }
  const registeredRevocations = new Set<string>();
  for (const e of committed('entitlement.revoke')) {
    const refs = refsOf(e);
    registeredRevocations.add(s(refs.entitlement));
    const row = accessById.get(s(refs.entitlement));
    const bar = refs.product ? { bar: { product: refs.product, at: e.effective_at } } : {};
    if (row?.status !== 'revoked') add(txOf(refs), 'revocation_missing', 'entitlement', refs.entitlement, `Revoked at ${e.effective_at}, entry ${e.seq}`, bar);
    else if (row.revoked_at !== e.effective_at) add(txOf(refs), 'revocation_time_differs', 'entitlement', refs.entitlement, `Entry ${e.seq}: ${e.effective_at}. Here: ${row.revoked_at}`, bar);
  }
  for (const e of committed('order.pause')) {
    if (!db.items.some((i) => i.code === 'paused_by_staff' && s(i.detail).includes(e.operation))) add(txOf(refsOf(e)), 'pause_missing', 'order', refsOf(e).order, `Entry ${e.seq}`);
  }
  for (const e of committed('order.status')) {
    const order = orderById.get(s(refsOf(e).order));
    if (!order || order.status === 'review' || order.status === 'declined') add(txOf(refsOf(e)), 'acceptance_missing', 'order', refsOf(e).order, `Accepted at ${e.effective_at}, entry ${e.seq}`);
  }
  for (const e of committed('case.link')) {
    if (!db.links.some((l) => l.operation === e.operation)) add(txOf(refsOf(e)), 'link_missing', 'order', refsOf(e).order, `Entry ${e.seq}`);
  }
  for (const e of committed('case.settle')) {
    const refs = refsOf(e);
    if (caseById.get(s(refs.case))?.outcome !== refs.outcome) add(txOf(refs), 'settlement_missing', 'case', refs.case, `${refs.outcome}, entry ${e.seq}`);
  }
  for (const e of committed('issue.resolve')) {
    const refs = refsOf(e);
    if (issueById.get(s(refs.issue))?.status !== 'resolved') add(txOf(refs), 'issue_decision_missing', 'issue', refs.issue, `${refs.kind}, entry ${e.seq}`);
  }

  // ── What is on sale, under which licence. A wrong answer affects every buyer ─

  const newest = (action: string) => index(committed(action), (e) => s(refsOf(e).product));
  const mapped = newest('package.map');
  const licensed = newest('rights.verify');
  for (const [id, e] of newest('product.status')) if (productById.get(id)?.status !== refsOf(e).to) block('catalogue_differs', `Product ${id}: the register says ${refsOf(e).to}`);
  for (const [id, e] of mapped) if ((productById.get(id)?.package_id ?? null) !== (refsOf(e).package ?? null)) block('catalogue_differs', `Product ${id}: another Tebex package`);
  for (const [id, e] of licensed) {
    const p = productById.get(id);
    if (p?.basis !== refsOf(e).basis || p?.delivery !== refsOf(e).delivery || p?.rights_status !== 'verified') block('catalogue_differs', `Product ${id}: another licence record`);
  }
  for (const p of db.products) {
    if (p.package_id !== null && !mapped.has(s(p.id))) block('catalogue_unregistered', `Product ${p.id}: Tebex package`);
    if (p.rights_status === 'verified' && p.basis !== null && !licensed.has(s(p.id))) block('catalogue_unregistered', `Product ${p.id}: licence`);
  }

  // ── Audit, both ways ───────────────────────────────────────────────────────

  const registered = new Set(done.map((e) => e.operation));
  for (const e of done) {
    if (!AUDITED.has(e.action)) continue;
    const rows = auditOf.get(e.operation) ?? [];
    if (rows.length !== 1) add(txOf(refsOf(e)), 'audit_missing', 'decision', e.operation, `${e.action}, entry ${e.seq}`);
    else if (rows[0]!.user_id !== e.actor || (['refund.decide', 'entitlement.revoke'].includes(e.action) && rows[0]!.created_at !== e.effective_at)) {
      add(txOf(refsOf(e)), 'audit_differs', 'decision', e.operation, `Entry ${e.seq}: ${e.effective_at}. Audit: ${rows[0]!.created_at}`);
    }
  }
  function txOfEntity(type: string, id: string): string | null {
    switch (type) {
      case 'order': return txOfOrder(id);
      case 'entitlement': return txOfAccess(id);
      case 'transaction': return id;
      case 'refund_request': return txOfOrder(requestById.get(id)?.order_id);
      case 'recovery_case': return (caseById.get(id)?.transaction_id as string | null | undefined) ?? null;
      case 'commerce_issue': return (issueById.get(id)?.transaction_id as string | null | undefined) ?? null;
      default: return null;
    }
  }
  for (const a of db.audits) {
    const details = json(a.details);
    if (registered.has(s(details.confirmation))) continue;
    const product = s(details.productId);
    add(txOfEntity(s(a.entity_type), s(a.entity_id)), 'audit_unregistered', 'audit', a.id, `${a.action} of ${a.entity_id} at ${a.created_at}`,
      a.action === 'commerce.entitlement.revoke' && product ? { bar: { product, at: s(a.created_at) } } : {});
  }

  // ── Tebex and the orders ───────────────────────────────────────────────────

  /** The payment as Tebex listed it, kept with the case. Too large to keep counts as unknown. */
  const reviewed = (p: PaymentSubject) => {
    const payment = paymentFacts(p);
    return { facts: JSON.stringify(payment).length <= 3500 ? { payment } : { payment: null, oversized: true } };
  };
  for (const [tx, p] of payments) {
    const order = orders.get(tx);
    const status = p.status?.id ?? PAYMENT_STATUS.complete;
    const facts = reviewed(p);
    if (!order) {
      if (status !== PAYMENT_STATUS.declined && status !== PAYMENT_STATUS.pending) {
        add(tx, 'order_missing', 'payment', tx, `Tebex reports ${amount(paidAmount(p))}, status ${status}`, facts);
        // The checkout of that payment must not lead anyone to a payment page again (lib/commerce-checkout.ts).
        const ref = orderRefOf(p);
        if (ref) add(tx, 'checkout_paid', 'checkout', ref, 'Tebex reports a payment for this checkout', facts);
      }
      continue;
    }
    const paid = paidAmount(p);
    if (paid.minor !== order.total_minor || paid.currency !== order.currency) add(tx, 'amount_differs', 'order', order.id, `Tebex: ${amount(paid)}. Here: ${order.total_minor} ${order.currency}`, facts);
    for (const [name, value, here] of [['tax', p.fees?.tax, order.tax_minor], ['fee', p.fees?.gateway, order.gateway_fee_minor]] as const) {
      if ((value?.currency === order.currency ? value?.minor : 0) !== here) add(tx, 'amount_differs', 'order', order.id, `Tebex ${name}: ${value ? amount(value) : 'absent'}. Here: ${here}`, facts);
    }
    const lines = linesOf.get(s(order.id)) ?? [];
    const quote = quotes.get(s(order.checkout_id));
    const issues = quote ? paymentIssues({ ...p, status: { id: PAYMENT_STATUS.complete } }, parseQuote(quote.lines)) : [];
    // An explicit pre-loss price decision covers only the exact payment it reviewed.
    const accepted = committed('order.status').some((entry) => refsOf(entry).order === order.id && refsOf(entry).transaction === tx
      && refsOf(entry).user === order.user_id && JSON.stringify(json(entry.refs).completion) === completionOf.get(s(order.id))?.completion
      && auditOf.get(entry.operation)?.length === 1 && receipts.get(entry.operation)?.state === 'final');
    if (quote && (issues.some((issue) => !accepted || !/^(amount_mismatch:|paid_price_mismatch:|line_total_mismatch$)/.test(issue))
      || p.products.some((line) => line.quantity !== 1 || !line.paid_price))) {
      add(tx, 'quote_differs', 'order', order.id, 'Paid products or amounts do not match the registered quote', facts);
    }
    const sold = p.products.map((l) => `${l.id} x${l.quantity}`).sort().join(', ');
    const here = lines.map((l) => `${l.package_id} x${l.quantity}`).sort().join(', ');
    if (sold !== here) add(tx, 'lines_differ', 'order', order.id, `Tebex: ${sold || 'nothing'}. Here: ${here || 'nothing'}`, facts);
    for (const l of p.products) {
      const line = lines.find((x) => x.package_id === l.id);
      const reported = (l.paid_price ?? l.base_price)?.minor ?? 0;
      if (line && reported !== line.paid_minor) add(tx, 'amount_differs', 'order_line', line.id, `Tebex: ${reported}. Here: ${line.paid_minor}`, facts);
    }
    if (!(FITS[status] ?? []).includes(s(order.status))) add(tx, 'outcome_differs', 'order', order.id, `Tebex status ${status}. Here: ${order.status}`, facts);
    if (order.checkout_id !== null && orderRefOf(p) !== (checkoutById.get(s(order.checkout_id))?.order_ref ?? null)) add(tx, 'buyer_differs', 'order', order.id, 'Tebex names another checkout', facts);
    // The recorded completion, line by line, against the list. A line sum alone proves nothing.
    const completion = completionOf.get(s(order.id))?.completion;
    if (completion) {
      let recorded: PaymentFacts | null = null;
      try { recorded = JSON.parse(s(completion)) as PaymentFacts; } catch { /* below */ }
      if (!recorded || !Array.isArray(recorded.lines) || withoutStatus(recorded) !== withoutStatus(paymentFacts(p))) {
        add(tx, 'completion_differs', 'order', order.id, 'The recorded completion is not the payment that Tebex lists', facts);
      }
    }
  }
  const disputes = new Map<string, { opened: (string | null)[]; results: { id: string; type: string; date: string | null }[] }>();
  for (const e of provider?.events ?? []) {
    const parsed = paymentSubject.safeParse(e.subject);
    if (!parsed.success) { block('provider_unreadable', `Event ${e.id}`); continue; }
    if (!FINANCIAL.includes(e.type)) { block('provider_unknown_type', e.id); continue; }
    const tx = parsed.data.transaction_id;
    const date = isoDate(e.date);
    if (!date || date > meta.cutoff || date < provider!.from) add(tx, 'event_chronology', 'event', e.id, 'Event outside the verified time range');
    const listed = payments.get(tx);
    const eventFacts = paymentFacts(parsed.data);
    if (e.type === 'payment.completed' && listed && withoutStatus(eventFacts) !== withoutStatus(paymentFacts(listed))) {
      add(tx, 'completion_differs', 'event', e.id, 'The completion differs from the listed payment', reviewed(listed));
    }
    const record = (evidenceOf.get(tx) ?? []).find((x) => x.event_id === e.id);
    const said = `${e.type} of ${amount(parsed.data.price)}, dated ${date ?? 'never'}`;
    const event = { id: e.id, type: e.type, date, price: parsed.data.price, paid: paidAmount(parsed.data) };
    if (!record) add(tx, 'event_missing', 'event', e.id, said, { facts: { event, ...reviewed(parsed.data).facts } });
    else if (record.type !== e.type || record.price_minor !== parsed.data.price.minor || record.price_currency !== parsed.data.price.currency
      || record.paid_minor !== paidAmount(parsed.data).minor || record.paid_currency !== paidAmount(parsed.data).currency
      || (record.occurred_at ?? null) !== date || record.source !== 'event' || record.result !== 'processed' || record.processed_type !== e.type
      || record.order_ref !== eventFacts.ref || record.facts !== JSON.stringify(eventFacts)) {
      add(tx, 'event_differs', 'event', e.id, `${said}. Here: ${record.type}, ${record.paid_minor} ${record.paid_currency}, dated ${record.occurred_at ?? 'never'}, ${record.source}`, { facts: { event } });
    }
    if (e.type === 'payment.completed' && !listed && !orders.has(tx)) {
      add(tx, 'payment_unknown', 'event', e.id, 'Completion without a payment in the inventory');
      if (eventFacts.ref) add(tx, 'checkout_paid', 'checkout', eventFacts.ref, 'Completion without a listed payment', reviewed(parsed.data));
    }
    if (e.type === 'payment.refunded' && listed && record && orders.get(tx)?.status === 'paid') {
      const part = JSON.stringify([eventFacts.price, eventFacts.paid]);
      const original = paymentFacts(listed);
      const completion = completionOf.get(s(orders.get(tx)?.id));
      if (part !== JSON.stringify([original.price, original.paid]) && (!JSON.parse(s(completion?.counted_refunds) || '[]').includes(part)
        || !JSON.parse(s(completion?.accepted_refunds) || '[]').includes(part)
        || !committed('order.status').some((decision) => refsOf(decision).transaction === tx))) {
        add(tx, 'refund_unclear', 'event', e.id, 'Partial refund without its accepted amount');
      }
      if (part === JSON.stringify([original.price, original.paid]) && listed.status?.id !== PAYMENT_STATUS.refund) {
        add(tx, 'refund_unclear', 'event', e.id, 'Full refund conflicts with listed status');
      }
    }
    const d = disputes.get(tx) ?? { opened: [], results: [] };
    if (e.type === 'payment.dispute.opened') d.opened.push(date);
    if (e.type === 'payment.dispute.won' || e.type === 'payment.dispute.lost') d.results.push({ id: e.id, type: e.type, date });
    disputes.set(tx, d);
  }
  // A result of a dispute needs an opening before it, with dates on both. Tebex promises no order of delivery.
  for (const [tx, d] of disputes) {
    const opens = d.opened.filter((x): x is string => x !== null).sort();
    const results = d.results.sort((a, b) => s(a.date).localeCompare(s(b.date)));
    for (const [i, r] of results.entries()) {
      const start = opens[i];
      if (!r.date || !start || d.opened.includes(null) || r.date <= start || (opens[i + 1] && opens[i + 1]! <= r.date)
        || (r.type === 'payment.dispute.lost' && opens[i + 1])) {
        add(tx, 'event_chronology', 'event', r.id, `${r.type} dated ${r.date ?? 'never'}, the dispute opened ${start ?? 'never'}`, { facts: { event: r } });
      }
    }
    if ((opens.length > results.length || results.some((r) => r.type === 'payment.dispute.lost'))
      && payments.get(tx)?.status?.id === PAYMENT_STATUS.complete) add(tx, 'event_chronology', 'payment', tx, 'Unresolved or lost dispute on a listed paid order');
  }
  if (provider) {
    const history = new Set(provider.events.map((e) => e.id));
    const recorded = new Set(db.evidence.map((e) => e.event_id));
    for (const w of db.webhooks) {
      if (FINANCIAL.includes(s(w.event_type)) && !history.has(s(w.event_id)) && !recorded.has(w.event_id)) block('event_unaccounted', s(w.event_id));
    }
    for (const e of db.evidence) {
      if (e.source === 'event' && FINANCIAL.includes(s(e.type)) && !history.has(s(e.event_id))) add(s(e.transaction_id), 'event_unknown', 'event', e.event_id, `${e.type}. Tebex does not list it`);
    }
  }

  // ── Every order in itself ──────────────────────────────────────────────────

  for (const [id, shared] of group(db.orders.filter((o) => o.checkout_id !== null && o.status !== 'declined'), (o) => s(o.checkout_id))) {
    if (shared.length < 2) continue;
    for (const o of shared) add(s(o.transaction_id), 'checkout_shared', 'checkout', id, `${shared.length} payments of one checkout`);
    if (new Set(shared.map((o) => o.user_id)).size > 1) block('accounts_mixed', `Checkout ${id} belongs to orders of two accounts`);
  }
  for (const order of db.orders) {
    const tx = s(order.transaction_id);
    const id = s(order.id);
    const status = s(order.status);
    const ended = TERMINAL.includes(status);
    const lines = linesOf.get(id) ?? [];
    const reports = evidenceOf.get(tx) ?? [];
    const ledger = completionOf.get(id);
    if (ledger && status === 'paid') {
      const accepted: unknown = JSON.parse(s(ledger.accepted_refunds) || '[]');
      const counted: unknown = JSON.parse(s(ledger.counted_refunds) || '[]');
      const amounts = reports.filter((r) => r.type === 'payment.refunded').map((r) => JSON.stringify([
        { minor: r.price_minor, currency: r.price_currency }, { minor: r.paid_minor, currency: r.paid_currency },
      ]));
      if (!Array.isArray(accepted) || !Array.isArray(counted) || accepted.some((r) => !counted.includes(r) || !amounts.includes(r))
        || counted.some((r) => !accepted.includes(r))) add(tx, 'refund_unclear', 'order', id, 'Accepted refund history differs');
    }
    if (provider && !payments.has(tx)) add(tx, 'payment_unknown', 'order', id, 'Tebex does not list this payment');
    if (status === 'declined') continue;
    const quote = quotes.get(s(order.checkout_id));
    if (order.user_id === null) add(tx, 'buyer_unknown', 'order', id);
    else {
      if (checkoutById.get(s(order.checkout_id))?.user_id !== order.user_id) add(tx, 'buyer_differs', 'order', id, 'The checkout names another account, or none');
      if (!quote) add(tx, 'checkout_unregistered', 'order', id, 'The register does not hold the checkout of this order');
      else if (quote.user !== order.user_id) add(tx, 'buyer_differs', 'order', id, `The register names another account, entry ${quote.seq}`);
    }
    const sold = quote ? parseQuote(quote.lines) : null;
    for (const line of lines) {
      if (line.product_id === null || (sold && sold.find((q) => q.packageId === line.package_id)?.productId !== line.product_id)) add(tx, 'lines_differ', 'order_line', line.id, 'Not the product that was sold');
    }
    const completion = completionOf.get(id);
    const completions = reports.filter((e) => e.type === 'payment.completed');
    if (!completion?.completion || !completions.some((e) => e.source !== 'record')) {
      if (!ended || lines.length) add(tx, 'completion_missing', 'order', id, 'The payment report of Tebex is not recorded');
    } else {
      const recorded = json(completion.completion) as PaymentFacts;
      if (!recorded.paid || !recorded.price || !Array.isArray(recorded.lines)) { add(tx, 'completion_missing', 'order', id); continue; }
      const { paid, price } = recorded;
      if (paid.minor !== order.total_minor || paid.currency !== order.currency || completions.some((e) => e.paid_minor !== order.total_minor || e.paid_currency !== order.currency
        || e.price_minor !== price.minor || e.price_currency !== price.currency)) {
        add(tx, 'amount_differs', 'order', id, `Reported: ${amount(paid)}. Here: ${order.total_minor} ${order.currency}`);
      }
      // Each line as the completion recorded it: package, quantity and amount.
      const want = lineFacts(Array.isArray(recorded.lines) ? recorded.lines : []);
      const have = lines.map((l) => `${l.package_id} x${l.quantity} ${l.paid_minor}`).sort();
      if (JSON.stringify(want) !== JSON.stringify(have)) add(tx, 'amount_differs', 'order', id, `Completion lines: ${want.join(', ') || 'none'}. Here: ${have.join(', ') || 'none'}`);
    }
    if (status === 'paid' && (completion?.refund_hold || completion?.undated_open || s(completion?.pending_refunds ?? '[]') !== '[]')) add(tx, 'refund_unclear', 'order', id);
    if (ended && !reports.some((e) => e.type === (status === 'refunded' ? 'payment.refunded' : 'payment.dispute.lost'))) {
      add(tx, 'outcome_unproved', 'order', id, `Here: ${status}. No report of Tebex is recorded`);
    }
    for (const line of lines) {
      const access = accessOf.get(s(line.id)) ?? [];
      if (status === 'paid' && access.length === 0) add(tx, 'access_missing', 'order_line', line.id, 'Paid, but there is no access record');
      for (const e of access) {
        const misplaced = access.length > 1 || e.user_id !== order.user_id || e.product_id !== line.product_id;
        const wrongState = (ended && e.status !== 'revoked') || (!ended && status !== 'paid' && e.status === 'active') || (status === 'paid' && e.status === 'suspended' && !held.has(tx));
        if (misplaced) add(tx, 'access_differs', 'entitlement', e.id, 'Not the one access record of this line');
        else if (wrongState) add(tx, 'access_differs', 'entitlement', e.id, `${e.status}, but the order is ${status}`);
        else if (e.status === 'revoked' && !ended && !registeredRevocations.has(s(e.id))) {
          add(tx, 'revocation_unproved', 'entitlement', e.id, `Revoked at ${e.revoked_at}. The register does not hold that`, { bar: { product: s(e.product_id), at: e.revoked_at === null ? null : s(e.revoked_at) } });
        }
      }
    }
    const request = requestOf.get(id);
    if (request) {
      if (!committed('refund.request').some((e) => refsOf(e).request === request.id)) add(tx, 'refund_request_unregistered', 'refund_request', request.id);
      if (request.status !== 'pending' && !committed('refund.decide').some((e) => refsOf(e).request === request.id)) add(tx, 'refund_decision_unproved', 'refund_request', request.id, `${request.status} at ${request.decided_at}`);
      if (request.status === 'approved' && !ended) add(tx, 'refund_approved', 'refund_request', request.id, 'Approved, and Tebex has not reported the refund');
    }
  }
  for (const e of db.entitlements) if (!lineById.has(s(e.order_line_id))) add(null, 'access_orphan', 'entitlement', e.id, `${e.source}, ${e.status}. It belongs to no purchase`);
  for (const h of db.holds) {
    if (h.released_at !== null && !committed('case.settle').some((e) => refsOf(e).case === h.case_id && refsOf(e).outcome === 'released')) add(s(h.transaction_id), 'release_unregistered', 'case', h.case_id);
  }
  for (const c of db.cases) {
    const owner = orders.get(s(c.transaction_id))?.user_id;
    if (c.status === 'open' && c.user_id !== null && owner && owner !== c.user_id) block('accounts_mixed', `Case ${c.reference} and its order belong to two accounts`);
  }

  // ── Customer claims, both ways ─────────────────────────────────────────────

  const settledCases = new Set(committed('case.settle').map((e) => s(refsOf(e).case)));
  const claimById = index(db.claims, (m) => s(m.id));
  const registeredClaims = new Set<string>();
  /** Accounts with an open claim to a payment, whichever store still knows it. */
  const claimants = new Map<string, Set<string>>();
  const claimant = (tx: string, user: string) => claimants.set(tx, (claimants.get(tx) ?? new Set()).add(user));
  for (const e of committed('case.claim')) {
    const r = refsOf(e);
    const [claim, user, tx] = [s(r.claim), s(r.user), s(r.transaction)];
    registeredClaims.add(claim);
    const row = claimById.get(claim);
    if (e.actor !== user || e.operation !== claim) block('claim_contradicts', claim);
    if (row && (row.user_id !== user || row.case_id !== r.case || row.reference !== r.reference || row.transaction_id !== tx
      || row.proof_at !== r.proof || row.created_at !== e.effective_at || row.opened_at !== r.opened)) block('claim_contradicts', claim);
    if (!row) {
      add(tx, 'claim_missing', 'claim', claim, `Reported at ${e.effective_at}, entry ${e.seq}. Its text was not kept and is asked for again`, {
        subject: `claim:${user}:${tx}`,
        recover: { caseId: s(r.case), createdAt: e.effective_at, reference: s(r.reference), claim, user, tx, openedAt: s(r.opened) || e.effective_at, proofAt: s(r.proof) || e.effective_at },
      });
      if (!settledCases.has(s(r.case))) claimant(tx, user);
    }
  }
  for (const m of db.claims) {
    if (!registeredClaims.has(s(m.id))) add(s(m.transaction_id), 'claim_unregistered', 'claim', m.id, `Case ${m.reference}. The register does not hold this claim`, { subject: `claim:${s(m.user_id)}:${s(m.transaction_id)}` });
    if (m.status === 'open') claimant(s(m.transaction_id), s(m.user_id));
  }
  // Two accounts for one payment, or a claim against a proved buyer: the purchase waits for a person.
  for (const [tx, users] of claimants) {
    const owner = orders.get(tx)?.user_id;
    if (users.size > 1 || (typeof owner === 'string' && [...users].some((u) => u !== owner))) {
      add(tx, 'claim_competing', 'payment', tx, `${users.size} accounts claim this payment${typeof owner === 'string' ? ', which has a buyer' : ''}`, { subject: `conflict:${tx}`, facts: { claimants: users.size } });
    }
  }

  // ── Accounts ───────────────────────────────────────────────────────────────

  if (!input.accounts || input.accounts.source.trim().length < 5) block('accounts_unproved', 'There is no outside proof of blocked and deleted accounts');
  else if (!isoDate(input.accounts.through) || input.accounts.through < meta.cutoff) block('accounts_unproved', `The proof ends at ${input.accounts.through}`);
  const ids = (list: string[]) => [...list].sort().join();
  if (input.accounts && ids(input.accounts.owners) !== ids(db.owners.map((o) => s(o.user_id)))) block('staff_differs', 'Other people are store owners here than the outside proof says');
  const states = new Map<string, string>();
  for (const e of committed('account.state')) states.set(s(refsOf(e).user), s(refsOf(e).state));
  for (const a of input.accounts?.states ?? []) states.set(a.user, a.state);
  for (const [user, expected] of states) {
    const here = userById.get(user);
    if (expected === 'active') {
      if (here && here.state !== 'active') add(null, 'account_closed_unproved', 'account', user, `Here: ${here.state}. Outside: active`);
    } else if (!here) add(null, 'account_missing', 'account', user, expected);
    else if (here.state !== expected && here.state !== 'deleted' && !(here.state === 'banned' && expected === 'suspended')) {
      add(null, 'account_open_again', 'account', user, `${expected}. Here: ${here.state}`, here.status === 'active' ? { block: expected } : {});
    }
  }

  // ── Mail ───────────────────────────────────────────────────────────────────

  const told = new Map<string, Set<string>>();
  for (const m of db.mail) {
    const template = s(m.template);
    const order = orderById.get(s(m.dedupe_key).slice(template.length + 1, template.length + 37));
    if (!order) { add(null, 'mail_unassigned', 'mail', m.id, template); continue; }
    const tx = s(order.transaction_id);
    if (order.user_id !== m.user_id) add(tx, 'mail_recipient_differs', 'mail', m.id, template);
    const expected: Record<string, string[]> = {
      paid: ['order_confirmation', 'order_restored'], refunded: ['order_refunded'], charged_back: ['order_charged_back'],
      disputed: ['order_disputed'], review: ['order_review'],
    };
    if (expected[s(order.status)]?.includes(template) && order.user_id === m.user_id) {
      told.set(s(order.id), (told.get(s(order.id)) ?? new Set()).add(s(m.status)));
    }
    // Stopped by the recovery, never sent later as it was. The case is the follow-up.
    if (m.status === 'pending') add(tx, 'mail_quarantined', 'mail', m.id, `${template} was waiting and is not sent`);
    if (m.status === 'failed' && template === 'order_case') add(tx, 'mail_followup', 'mail', m.id, 'Case notice was not delivered');
    if (m.status !== 'sent') continue;
    // A mail is claimed before it is sent, so the claim proves nothing. Nobody sends it again blindly.
    if (m.delivery !== 'accepted') add(tx, 'mail_uncertain', 'mail', m.id, `${template}, ${m.delivery ?? 'no record of the attempt'}`);
    const claim = template === 'order_refunded' ? 'payment.refunded' : template === 'order_charged_back' ? 'payment.dispute.lost' : null;
    if (claim && !(evidenceOf.get(tx) ?? []).some((e) => e.type === claim)) add(tx, 'mail_untrue', 'mail', m.id, `${template} was sent. Tebex has not reported that`);
  }
  // An order whose buyer was never told. Missing and failed are followed up, never sent again blindly.
  for (const order of db.orders) {
    if (order.status === 'declined' || order.user_id === null || held.has(s(order.transaction_id))) continue;
    const states = told.get(s(order.id)) ?? new Set();
    if (!states.size && db.mail.some((m) => s(m.dedupe_key).includes(s(order.id)) && m.status === 'failed')) states.add('failed');
    if (states.has('sent') || states.has('pending')) continue;
    add(s(order.transaction_id), states.has('failed') ? 'mail_failed' : 'mail_missing', 'order', order.id, 'The buyer has no notice of this order');
  }

  const sorted = <T>(list: T[], key: (item: T) => string) => [...index(list, key)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, item]) => item);
  return {
    format: 1, meta,
    counts: {
      orders: db.orders.length, checkouts: db.checkouts.length, access: db.entitlements.length, requests: db.requests.length, audits: db.audits.length,
      accounts: db.users.length, mail: db.mail.length, openMail: db.mail.filter((m) => m.status === 'pending').length, registerEntries: register.length,
      // People who may still pay at Tebex. Their payments arrive as events after the opening.
      openCheckouts: db.checkouts.filter((c) => c.status === 'open' || c.status === 'redirected').length,
      payments: payments.size, events: provider?.events.length ?? 0,
    },
    blockers: sorted(blockers, (b) => JSON.stringify([b.code, b.detail])),
    findings: sorted(findings, (f) => JSON.stringify([f.subject, f.code, f.entity, f.entityId, f.detail])),
  };
}
