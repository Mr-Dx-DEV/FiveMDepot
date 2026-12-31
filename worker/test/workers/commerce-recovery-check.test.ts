/** The read-only comparison: every category in both directions, and everything that has to keep the store closed. */
import { beforeAll, describe, expect, it } from 'vitest';
import { compareRecovery, type RecoveryInput, type Snapshot } from '../../src/domain/recovery-check';
import { runCheck, takeSnapshot } from '../../src/lib/commerce-recovery';
import { db, registerDb } from './support/identity-fixtures';
import { deliver, type Sale } from './support/recovery-fixtures';
import { recoveryLab, type Lab } from './support/recovery-lab';

const EPOCH = 'synthetic-epoch-2';
type Shop = Awaited<ReturnType<Lab['history']>>;
let shop: Shop;
let snapshot: Snapshot;
let input: RecoveryInput;
let before: string;

const everything = async () => JSON.stringify(await Promise.all([db, registerDb].map(async (d) => {
  const names = (await d.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT GLOB '_cf_*' ORDER BY name`).all<{ name: string }>()).results;
  return Promise.all(names.map(async ({ name }) => (await d.prepare(`SELECT * FROM "${name}"`).all()).results));
})));

beforeAll(async () => {
  const lab = await recoveryLab();
  shop = await lab.history();
  await deliver();
  await lab.close(EPOCH);
  input = await lab.outside(EPOCH);
  before = await everything();
  snapshot = await takeSnapshot(db);
});

type Change = (db: Snapshot, input: RecoveryInput) => void;
function check(change: Change = () => undefined) {
  const [d, i] = [structuredClone(snapshot), structuredClone(input)];
  change(d, i);
  const report = compareRecovery(d, i);
  return { report, blockers: [...new Set(report.blockers.map((b) => b.code))].sort(), findings: (s?: Sale) => [...new Set(report.findings.filter((f) => !s || f.tx === s.tx).map((f) => f.code))].sort() };
}
const orderOf = (d: Snapshot, s: Sale) => d.orders.find((o) => o.transaction_id === s.tx)!;
const lineOf = (d: Snapshot, s: Sale) => d.lines.find((l) => l.order_id === orderOf(d, s).id)!;
const accessOf = (d: Snapshot, s: Sale) => d.entitlements.find((e) => e.order_line_id === lineOf(d, s).id)!;
const drop = <T>(list: T[], gone: (row: T) => boolean) => { const at = list.findIndex(gone); expect(at).toBeGreaterThan(-1); list.splice(at, 1); };
const paymentOf = (i: RecoveryInput, s: Sale) => i.provider!.payments.find((p) => (p as { transaction_id: string }).transaction_id === s.tx) as { transaction_id: string; price: { amount: string }; price_paid: { amount: string }; status: { id: number }; products: { id: number; quantity: number }[] };
const entryOf = (i: RecoveryInput, action: string, value: string) => i.register.find((e) => e.phase === 'committed' && e.action === action && e.refs.includes(value))!;
/** Takes a decision out of the register as if it had never been there, numbers included. */
function unregister(i: RecoveryInput, d: Snapshot, operation: string) {
  i.register = i.register.filter((e) => e.operation !== operation).map((e, n) => ({ ...e, seq: n + 1 }));
  i.meta.closure!.lastSeq = i.register.length;
  i.copies.forEach((c) => { c.throughSeq = i.register.length; });
  for (const r of d.receipts) r.seq = i.register.find((e) => e.operation === r.operation)?.seq ?? null;
}

it('finds nothing in an intact store, writes nothing and repeats exactly', async () => {
  const { report, blockers, findings } = check();
  expect([blockers, report.findings.filter((f) => f.tx !== shop.partly.tx)]).toEqual([[], []]);
  // A partial refund that a person accepted: the hold is gone and so is the question.
  expect(findings(shop.partly)).toEqual([]);
  expect(report.counts).toMatchObject({ orders: snapshot.orders.length, payments: input.provider!.payments.length, events: input.provider!.eventTotal, openMail: 0 });
  const [a, b] = [await runCheck(snapshot, input), await runCheck(await takeSnapshot(db), structuredClone(input))];
  expect(b).toEqual(a);
  const other = await runCheck(snapshot, { ...input, meta: { ...input.meta, revision: 'another' } });
  expect(other.fingerprint).not.toBe(a.fingerprint);
  expect(await everything()).toBe(before);
  // It can be shown to the second person: no address, name or free text.
  expect(JSON.stringify([snapshot, a])).not.toMatch(/@|Synthetic refund reason|Synthetic test reason/);
});

describe('one lost or changed record in the database', () => {
  const cases: [string, (s: Shop) => Sale, (s: Sale, shop: Shop) => Change, string[]][] = [
    ['order', (s) => s.paid, (s) => (d) => drop(d.orders, (o) => o.transaction_id === s.tx), ['checkout_paid', 'order_missing']],
    ['amount of the order (MP30B 3)', (s) => s.paid, (s) => (d) => { orderOf(d, s).total_minor = 1; }, ['amount_differs']],
    ['currency of the order', (s) => s.paid, (s) => (d) => { orderOf(d, s).currency = 'EUR'; }, ['amount_differs']],
    ['amount of a line', (s) => s.paid, (s) => (d) => { lineOf(d, s).paid_minor = 1; }, ['amount_differs']],
    ['line', (s) => s.paid, (s) => (d) => { const { id } = lineOf(d, s); drop(d.entitlements, (e) => e.order_line_id === id); drop(d.lines, (l) => l.id === id); }, ['amount_differs', 'lines_differ']],
    ['product of a line', (s) => s.paid, (s, shop) => (d) => { lineOf(d, s).product_id = shop.asked.productId; accessOf(d, s).product_id = shop.asked.productId; }, ['lines_differ']],
    ['access of a paid line (MP30B 4)', (s) => s.paid, (s) => (d) => drop(d.entitlements, (e) => e.order_line_id === lineOf(d, s).id), ['access_missing']],
    ['account of an access record', (s) => s.paid, (s, shop) => (d) => { accessOf(d, s).user_id = shop.asked.userId; }, ['access_differs']],
    ['state of an access record after a refund', (s) => s.refunded, (s) => (d) => { accessOf(d, s).status = 'active'; }, ['access_differs']],
    ['buyer', (s) => s.paid, (s, shop) => (d) => { orderOf(d, s).user_id = shop.asked.userId; }, ['access_differs', 'buyer_differs', 'mail_missing', 'mail_recipient_differs']],
    ['checkout', (s) => s.paid, (s) => (d) => drop(d.checkouts, (c) => c.id === s.checkoutId), ['buyer_differs', 'checkout_missing']],
    ['quote of the checkout', (s) => s.paid, (s) => (d) => { const c = d.checkouts.find((x) => x.id === s.checkoutId)!; c.lines = String(c.lines).replace('999', '1'); }, ['checkout_differs']],
    ['refund request (MP30B 2)', (s) => s.asked, (s) => (d) => drop(d.requests, (r) => r.order_id === orderOf(d, s).id), ['refund_request_missing']],
    ['denied request with its decision', (s) => s.denied, (s) => (d) => drop(d.requests, (r) => r.order_id === orderOf(d, s).id), ['refund_decision_missing', 'refund_request_missing']],
    ['decision of a request', (s) => s.denied, (s) => (d) => { Object.assign(d.requests.find((r) => r.order_id === orderOf(d, s).id)!, { status: 'pending', decided_by: null, decided_at: null }); }, ['refund_decision_missing']],
    ['outcome of a decision', (s) => s.denied, (s) => (d) => { d.requests.find((r) => r.order_id === orderOf(d, s).id)!.status = 'approved'; }, ['refund_approved', 'refund_decision_differs']],
    ['person of a decision', (s) => s.denied, (s) => (d) => { d.requests.find((r) => r.order_id === orderOf(d, s).id)!.decided_by = s.userId; }, ['refund_decision_differs']],
    ['time of a decision by 1 ms (MP30B 7)', (s) => s.denied, (s) => (d) => {
      const r = d.requests.find((x) => x.order_id === orderOf(d, s).id)!; r.decided_at = new Date(Date.parse(String(r.decided_at)) + 1).toISOString();
    }, ['refund_decision_differs']],
    ['revoked access (MP30B 1)', (s) => s.revoked, (s) => (d) => drop(d.entitlements, (e) => e.order_line_id === lineOf(d, s).id), ['access_missing', 'revocation_missing']],
    ['revocation', (s) => s.revoked, (s) => (d) => { Object.assign(accessOf(d, s), { status: 'active', revoked_at: null }); }, ['revocation_missing']],
    ['revocation time (MP30B 5)', (s) => s.revoked, (s) => (d) => { accessOf(d, s).revoked_at = '2026-12-01T00:00:00.000Z'; }, ['revocation_time_differs']],
    ['audit row of a revocation', (s) => s.revoked, (s) => (d) => drop(d.audits, (a) => a.entity_id === accessOf(d, s).id), ['audit_missing']],
    ['revocation and its audit row', (s) => s.revoked, (s) => (d) => { drop(d.audits, (a) => a.entity_id === accessOf(d, s).id); drop(d.entitlements, (e) => e.order_line_id === lineOf(d, s).id); },
      ['access_missing', 'audit_missing', 'revocation_missing']],
    ['receipt of a revocation', (s) => s.revoked, (s) => (d) => drop(d.receipts, (r) => r.action === 'entitlement.revoke' && String(r.refs).includes(s.tx)), ['receipt_missing']],
    ['refund event', (s) => s.refunded, (s) => (d) => drop(d.evidence, (e) => e.transaction_id === s.tx && e.type === 'payment.refunded'), ['event_missing', 'mail_untrue', 'outcome_unproved']],
    ['completion event', (s) => s.paid, (s) => (d) => drop(d.evidence, (e) => e.transaction_id === s.tx), ['completion_missing', 'event_missing']],
    ['amount of a refund event', (s) => s.partly, (s) => (d) => { d.evidence.find((e) => e.transaction_id === s.tx && e.type === 'payment.refunded')!.price_minor = 999; }, ['event_differs', 'refund_unclear']],
    ['dispute that was opened', (s) => s.won, (s) => (d) => drop(d.evidence, (e) => e.transaction_id === s.tx && e.type === 'payment.dispute.opened'), ['event_missing']],
    ['chargeback', (s) => s.lost, (s) => (d) => { orderOf(d, s).status = 'paid'; accessOf(d, s).status = 'active'; accessOf(d, s).revoked_at = null; }, ['mail_failed', 'outcome_differs']],
    ['refund', (s) => s.refunded, (s) => (d) => { orderOf(d, s).status = 'paid'; }, ['mail_failed', 'outcome_differs', 'refund_approved', 'refund_unclear', 'revocation_unproved']],
    ['acceptance', (s) => s.partly, (s) => (d) => { orderOf(d, s).status = 'review'; accessOf(d, s).status = 'suspended'; }, ['acceptance_missing', 'mail_failed']],
    ['pause', (s) => s.paused, (s) => (d) => { d.items = d.items.filter((i) => i.code !== 'paused_by_staff'); d.holds = d.holds.filter((h) => h.transaction_id !== s.tx); accessOf(d, s).status = 'active'; }, ['mail_failed', 'pause_missing']],
    ['recipient of a mail (MP30B 6)', (s) => s.paid, (s, shop) => (d) => { d.mail.find((m) => String(m.dedupe_key).includes(String(orderOf(d, s).id)))!.user_id = shop.asked.userId; }, ['mail_missing', 'mail_recipient_differs']],
    ['delivery record of a mail', (s) => s.paid, (s) => (d) => { d.mail.find((m) => String(m.dedupe_key).includes(String(orderOf(d, s).id)))!.delivery = null; }, ['mail_uncertain']],
  ];
  it.each(cases)('%s', (_name, of, change, expected) => {
    const s = of(shop);
    const { findings, blockers } = check(change(s, shop));
    expect([findings(s), blockers]).toEqual([expected, []]);
    // It names nobody else's payment.
    expect(check(change(s, shop)).report.findings.filter((f) => f.tx !== s.tx && f.tx !== null)).toEqual([]);
  });

  it('keeps access closed for good with the recorded time, also when only the audit row is left', () => {
    const [bar] = check((d) => drop(d.entitlements, (e) => e.order_line_id === lineOf(d, shop.revoked).id)).report.findings.flatMap((f) => f.bar ?? []);
    expect(bar).toEqual({ product: shop.revoked.productId, at: accessOf(snapshot, shop.revoked).revoked_at });
    const left = check((d, i) => {
      unregister(i, d, entryOf(i, 'entitlement.revoke', shop.revoked.tx).operation);
      drop(d.receipts, (r) => r.action === 'entitlement.revoke'); drop(d.entitlements, (e) => e.order_line_id === lineOf(d, shop.revoked).id);
    }).report.findings;
    expect(left.map((f) => f.code)).toEqual(expect.arrayContaining(['audit_unregistered', 'access_missing']));
    expect(left.find((f) => f.bar)?.bar).toEqual(bar);
  });
});

describe('a record that the outside does not know', () => {
  it.each<[string, (s: Shop) => Sale, (s: Sale) => Change, string[]]>([
    ['payment', (s) => s.paid, (s) => (_d, i) => { drop(i.provider!.payments, (p) => p === paymentOf(i, s)); i.provider!.pages = [i.provider!.payments.length]; i.provider!.total -= 1; }, ['payment_unknown']],
    ['event', (s) => s.paid, (s) => (_d, i) => { drop(i.provider!.events, (e) => (e.subject as { transaction_id: string }).transaction_id === s.tx); i.provider!.eventTotal -= 1; }, ['event_unknown']],
    ['amount at Tebex', (s) => s.paid, (s) => (_d, i) => { paymentOf(i, s).price_paid = { ...paymentOf(i, s).price_paid, amount: '5.00' }; }, ['amount_differs', 'completion_differs', 'quote_differs']],
    ['products at Tebex', (s) => s.paid, (s) => (_d, i) => { paymentOf(i, s).products[0]!.id = 7; }, ['completion_differs', 'lines_differ', 'quote_differs']],
    ['refund at Tebex', (s) => s.paid, (s) => (_d, i) => { paymentOf(i, s).status.id = 2; }, ['outcome_differs']],
    ['checkout entry', (s) => s.paid, (s) => (d, i) => unregister(i, d, s.checkoutId), ['checkout_unregistered', 'receipt_unregistered']],
    ['revocation entry', (s) => s.revoked, (s) => (d, i) => unregister(i, d, entryOf(i, 'entitlement.revoke', s.tx).operation), ['audit_unregistered', 'receipt_unregistered', 'revocation_unproved']],
    ['request entry', (s) => s.asked, (s) => (d, i) => unregister(i, d, entryOf(i, 'refund.request', s.tx).operation), ['receipt_unregistered', 'refund_request_unregistered']],
    ['decision entry', (s) => s.denied, (s) => (d, i) => unregister(i, d, entryOf(i, 'refund.decide', s.tx).operation), ['audit_unregistered', 'receipt_unregistered', 'refund_decision_unproved']],
    ['outcome of an entry', (s) => s.denied, (s) => (_d, i) => {
      const e = entryOf(i, 'refund.decide', s.tx); i.register = i.register.filter((x) => x !== e).map((x, n) => ({ ...x, seq: n + 1 })); i.meta.closure!.lastSeq -= 1;
      i.copies.forEach((c) => { c.throughSeq -= 1; });
    }, ['audit_unregistered', 'decision_unfinished', 'refund_decision_unproved']],
  ])('%s', (_name, of, change, expected) => {
    const s = of(shop);
    const { findings, blockers } = check((d, i) => { change(s)(d, i); for (const r of d.receipts) if (r.seq !== null) r.seq = i.register.find((e) => e.operation === r.operation && e.phase === 'intent')?.seq ?? null; });
    expect([findings(s), blockers]).toEqual([expected, []]);
  });

  it('access without a purchase, mail without an order, two payments of one checkout', () => {
    const { report, blockers } = check((d) => {
      d.entitlements.push({ id: crypto.randomUUID(), user_id: shop.paid.userId, product_id: shop.asked.productId, order_line_id: null, source: 'admin', status: 'active', revoked_at: null });
      d.mail.push({ id: crypto.randomUUID(), dedupe_key: `order_confirmation:${crypto.randomUUID()}`, template: 'order_confirmation', user_id: shop.paid.userId, status: 'sent', delivery: 'sent' });
      orderOf(d, shop.asked).checkout_id = shop.paid.checkoutId;
    });
    expect(report.findings.map((f) => f.code)).toEqual(expect.arrayContaining(['access_orphan', 'mail_unassigned', 'checkout_shared', 'buyer_differs']));
    expect(blockers).toEqual(['accounts_mixed']);
  });

  it('accounts that the outside proves blocked or deleted are closed, never opened', () => {
    const { report } = check((d, i) => {
      d.users.find((u) => u.id === shop.blocked)!.status = 'active'; d.users.find((u) => u.id === shop.blocked)!.state = 'active';
      i.accounts!.states.push({ user: shop.asked.userId, state: 'banned' }, { user: 'gone', state: 'deleted' });
    });
    expect(report.findings.filter((f) => f.entity === 'account').map((f) => [f.code, f.entityId, f.block])).toEqual(expect.arrayContaining([
      ['account_open_again', shop.blocked, 'suspended'], ['account_open_again', shop.asked.userId, 'banned'], ['account_missing', 'gone', undefined]]));
    expect(check((_d, i) => { i.accounts!.states.push({ user: shop.blocked, state: 'active' }); }).report.findings.map((f) => [f.code, f.block])).toEqual([['account_closed_unproved', undefined]]);
  });
});

describe('what cannot be isolated keeps the whole store closed', () => {
  it.each<[string, Change, string]>([
    ['commerce still open', (d) => { d.state[0]!.data_epoch = 'initial'; }, 'database_open'],
    ['new epoch not deployed', (d) => { d.state[0]!.refused_epoch = null; }, 'epoch_not_in_use'],
    ['epoch used before', (_d, i) => { i.register[0]!.epoch = EPOCH; }, 'epoch_used_before'],
    // Later migrations such as Agency intake are independent of commerce recovery.
    ['missing recovery cases', (d) => { d.migrations = d.migrations.filter(m => m.name !== '0030_recovery_cases.sql'); }, 'schema'],
    ['missing legal texts', (d) => { d.migrations = d.migrations.filter(m => m.name !== '0031_legal_texts.sql'); }, 'schema'],
    ['no word about the way back', (_d, i) => { i.meta.wayBack = ''; }, 'way_back_unknown'],
    ['no rollback copy', (_d, i) => { i.meta.rollback = ''; }, 'rollback_missing'],
    ['an event after the cutoff', (d) => { d.refused.push({ event_id: 'evt', type: 'payment.completed', received_at: '2999-01-01T00:00:00.000Z' }); }, 'events_after_cutoff'],
    ['a missing number', (_d, i) => { i.register.splice(3, 1); }, 'register_gap'],
    ['entries of another store', (_d, i) => { i.register[0]!.store = 'production:other'; }, 'register_other_store'],
    ['a copy with other entries', (_d, i) => { i.copies[0]!.matches = false; }, 'register_differs_from_copy'],
    ['a copy that reaches further', (_d, i) => { i.copies[0]!.throughSeq += 5; }, 'register_behind_copy'],
    ['one copy only', (_d, i) => { i.copies.pop(); }, 'register_copies'],
    ['two copies of one person', (_d, i) => { i.copies[1]!.holder = ' synthetic person a '; }, 'register_copies'],
    ['nobody noted the last number', (_d, i) => { i.meta.closure = null; }, 'register_end_unproved'],
    ['cutoff before the closing', (_d, i) => { i.meta.closure!.at = '2999-01-01T00:00:00.000Z'; }, 'cutoff_before_closure'],
    ['another decision under one number', (d) => { d.receipts[0]!.refs = '{}'; }, 'register_contradicts'],
    ['no payment list', (_d, i) => { i.provider = null; }, 'provider_missing'],
    ['a missing page', (_d, i) => { i.provider!.pageCount = 2; }, 'provider_incomplete'],
    ['fewer payments than the total', (_d, i) => { i.provider!.payments.pop(); i.provider!.pages[0]! -= 1; }, 'provider_incomplete'],
    ['an unreadable payment', (_d, i) => { i.provider!.payments[0] = { id: 1 }; }, 'provider_unreadable'],
    ['two answers about one payment', (_d, i) => { const p = structuredClone(paymentOf(i, shop.paid)); p.price.amount = '1.00'; i.provider!.payments.push(p); i.provider!.pages[0]! += 1; }, 'provider_changed'],
    ['a missing event', (_d, i) => { i.provider!.events.pop(); }, 'provider_history_incomplete'],
    ['a list that starts too late', (_d, i) => { i.provider!.from = i.meta.cutoff; }, 'provider_range'],
    ['a list that ends too early', (_d, i) => { i.provider!.to = '2021-01-01T00:00:00.000Z'; }, 'provider_range'],
    ['no outside proof of accounts', (_d, i) => { i.accounts = null; }, 'accounts_unproved'],
    ['a proof that ends too early', (_d, i) => { i.accounts!.through = '2021-01-01T00:00:00.000Z'; }, 'accounts_unproved'],
    ['another store owner', (d) => { d.owners.push({ user_id: shop.paid.userId }); }, 'staff_differs'],
    ['another package on a product', (d) => { d.products.find((p) => p.id === shop.paid.productId)!.package_id = '7'; }, 'catalogue_differs'],
    ['a mapping nobody registered', (d, i) => unregister(i, d, entryOf(i, 'package.map', shop.paid.productId).operation), 'catalogue_unregistered'],
  ])('%s', (_name, change, code) => {
    expect(check(change).blockers).toContain(code);
  });

  it('the same end lost on both sides shows only through the number somebody noted outside', () => {
    const cut: Change = (d, i) => {
      const gone = i.register.splice(-4).map((e) => e.operation);
      d.receipts = d.receipts.filter((r) => !gone.includes(String(r.operation)));
      i.copies.forEach((c) => { c.throughSeq = i.register.length; });
    };
    expect(check(cut).blockers).toContain('register_lost_tail');
    expect(check((d, i) => { cut(d, i); i.meta.closure = null; }).blockers).toContain('register_end_unproved');
    expect(check((_d, i) => { i.register.splice(-4); i.copies.forEach((c) => { c.throughSeq -= 4; }); i.meta.closure!.lastSeq -= 4; }).blockers).toContain('register_lost_tail');
  });

  it('overlapping pages with equal payments are fine', () => {
    expect(check((_d, i) => { i.provider!.payments.push(structuredClone(i.provider!.payments[0])); i.provider!.pages.push(1); i.provider!.pageCount = 2; }).blockers).toEqual([]);
  });
});

it('requires the signed source, processing outcome, financial breakdown and accepted partial amount', () => {
  for (const patch of [{ source: 'lookup' }, { result: 'failed' }, { processed_type: 'payment.refunded' }, { occurred_at: null }]) {
    expect(check((d) => Object.assign(d.evidence.find((e) => e.transaction_id === shop.paid.tx)!, patch)).findings(shop.paid)).toContain('event_differs');
  }
  expect(check((d) => { orderOf(d, shop.paid).gateway_fee_minor = 1; }).findings(shop.paid)).toContain('amount_differs');
  expect(check((d) => { d.completions.find((c) => c.order_id === orderOf(d, shop.partly).id)!.accepted_refunds = '[]'; })
    .findings(shop.partly)).toContain('refund_unclear');
});
