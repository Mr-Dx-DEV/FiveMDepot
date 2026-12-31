/**
 * Three promises of the order ledger: what Tebex reports is compared with what this site recorded,
 * the same events end in the same state in whatever order they arrive, and the buyer hears about
 * every outcome once.
 */
import { caseStatements } from '../../src/lib/commerce-cases';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app';
import { sendOrderNotices } from '../../src/identity/notices';
import type { IdentityRuntime } from '../../src/identity/runtime';
import { parseCommerceConfig } from '../../src/lib/commerce-config';
import { reconcileCheckouts, reconcilePayment } from '../../src/lib/commerce-reconcile';
import { createLogger } from '../../src/lib/logger';
import { createCaptureMailer, renderMail } from '../../src/lib/mailer';
import { createTebexClient } from '../../src/lib/tebex-headless';
import { commerceRoutes } from '../../src/routes/store-commerce';
import { webhookTebexRoutes } from '../../src/routes/webhooks-tebex';
import { liveEnv, mockEnv, one, sale, stubTebex, usd } from './support/commerce-data';
import { evidenceOf, customer, ORIGIN, owner, REASON, writeHeaders } from './support/commerce-fixtures';
import { count, db, migrate, testKeys } from './support/identity-fixtures';

beforeAll(async () => { await migrate(); });

type Sale = Awaited<ReturnType<typeof sale>>;
const client = () => createTebexClient(parseCommerceConfig(liveEnv)!);
/** Asks the synthetic Tebex about a payment it describes as `subject`. */
async function lookup(s: Sale, over: object) {
  const tebex = stubTebex({ 'GET /api/payments/': () => s.subject(over) });
  try { return await reconcilePayment(db, client(), s.tx, () => new Date('2026-12-01T12:00:00Z')); } finally { tebex.restore(); }
}
const issues = async (tx: string) => (await db.prepare(`SELECT kind FROM commerce_issues WHERE transaction_id = ? AND status = 'open' ORDER BY kind`)
  .bind(tx).all<{ kind: string }>()).results.map((r) => r.kind);
const line = (s: Sale, over: object) => ({ products: [{ id: Number(s.packageId), name: 'Package', quantity: 1, base_price: usd(s.minor), paid_price: usd(s.minor), ...over }] });

describe('Payment data is compared with the recorded order', () => {
  it.each<[string, (s: Sale) => object]>([
    ['amount', () => ({ price: usd(500), price_paid: usd(500) })],
    ['currency', () => ({ price: { amount: '9.99', currency: 'EUR' }, price_paid: { amount: '9.99', currency: 'EUR' } })],
    ['package', (s) => line(s, { id: 42 })],
    ['quantity', (s) => line(s, { quantity: 2 })],
  ])('a lookup that reports another %s asks a person and changes nothing', async (_name, over) => {
    const s = await sale();
    await s.event('payment.completed');
    expect(await lookup(s, {})).toBe('unchanged');
    expect(await issues(s.tx)).toEqual([]);
    expect(await lookup(s, over(s))).toBe('needs_review');
    expect(await lookup(s, over(s))).toBe('needs_review');
    expect(await issues(s.tx)).toEqual(['payment_changed']);
    expect((await s.order())!.status).toBe('paid');
    expect(await one('SELECT currency, total_minor FROM orders WHERE transaction_id = ?', s.tx)).toEqual({ currency: 'USD', total_minor: s.minor });
    expect(await s.access()).toEqual(['active']);
  });

  it.each<[string, (s: Sale) => object]>([
    ['price alone', () => ({ price: usd(400) })],
    ['checkout reference', () => ({ custom: { order_ref: crypto.randomUUID() } })],
    ['conflicting line reference', (s) => line(s, { custom: { order_ref: crypto.randomUUID() } })],
    ['duplicate line', (s) => ({ products: [...s.subject().products, ...s.subject().products] })],
    ['line paid amount', (s) => line(s, { paid_price: usd(1) })],
    ['line base amount', (s) => line(s, { base_price: usd(400) })],
    ['line currency', (s) => line(s, { paid_price: { ...usd(999), currency: 'EUR' } })],
    ['recurring reference', () => ({ recurring_payment_reference: 'recurring' })],
  ])('isolates %s on first receipt, repeat and lookup after an unchanged lookup', async (_label, change) => {
    const first = await sale();
    const invalid = change(first);
    await first.event('payment.completed', invalid);
    await first.event('payment.completed', invalid);
    expect((await first.order())!.status).toBe('review');
    expect(await first.access()).toEqual([]);
    expect(await issues(first.tx)).toHaveLength(1);
    for (const byLookup of [true, false]) {
      const s = await sale();
      await s.event('payment.completed');
      expect(await lookup(s, {})).toBe('unchanged');
      const over = change(s);
      for (let i = 0; i < 2; i++) {
        if (byLookup) expect(await lookup(s, over)).toBe('needs_review');
        else await s.event('payment.completed', over);
      }
      expect(await issues(s.tx)).toEqual(['payment_changed']);
      expect(await s.access()).toEqual(['active']);
      expect(await one('SELECT total_minor, checkout_id FROM orders WHERE transaction_id = ?', s.tx))
        .toEqual({ total_minor: s.minor, checkout_id: s.checkoutId });
    }
  });

  it('flags a conflicting completion status once and retains the original, even without lines', async () => {
    for (const products of [undefined, []]) {
      const s = await sale();
      await s.event('payment.completed', products ? { products } : {});
      for (let i = 0; i < 2; i++) await s.event('payment.completed', { status: { id: 19 } });
      expect((await issues(s.tx)).filter((x) => x === 'payment_changed')).toHaveLength(1);
      expect(await s.access()).toEqual(products ? [] : ['active']);
      expect(await lookup(s, { status: { id: 19 } })).toBe('needs_review');
    }
  });

  it('accepts coherent taxed, discounted and sparse reports and their identical retries', async () => {
    for (const mode of ['tax', 'tax included', 'coupon', 'gift card', 'sparse']) {
      const s = await sale();
      const over = mode === 'sparse' ? { price_paid: null, products: [{ id: s.packageId }] }
        : mode.startsWith('tax') ? { fees: { tax: usd(200) }, price: usd(1199), price_paid: usd(1199),
          ...line(s, { paid_price: usd(mode === 'tax' ? 999 : 1199) }) }
        : { [mode === 'coupon' ? 'coupons' : 'gift_cards']: [{ id: 1 }], price_paid: usd(500), ...line(s, { paid_price: usd(500) }) };
      await s.event('payment.completed', over);
      await s.event('payment.completed', over);
      expect(await lookup(s, over), mode).toBe('unchanged');
      expect(await s.access(), mode).toEqual(['active']);
      expect(await issues(s.tx)).toEqual([]);
    }
  });

  it('accepts an omitted optional breakdown without erasing the original line amounts', async () => {
    const s = await sale();
    await s.event('payment.completed');
    expect(await lookup(s, { price_paid: null, products: [{ id: s.packageId }] })).toBe('unchanged');
    expect(await lookup(s, line(s, { paid_price: usd(1) }))).toBe('needs_review');
    expect(await issues(s.tx)).toEqual(['payment_changed']);
  });

  it('a paid order that Tebex calls declined asks a person', async () => {
    const s = await sale();
    await s.event('payment.completed');
    expect(await lookup(s, { status: { id: 18 } })).toBe('needs_review');
    expect(await issues(s.tx)).toEqual(['reconcile_mismatch']);
  });

  it('a chargeback still shown after a won dispute goes to a person, a new signed dispute applies', async () => {
    const s = await sale();
    await s.event('payment.completed');
    expect(await lookup(s, { status: { id: 3 } })).toBe('updated');
    expect(await s.access()).toEqual(['suspended']);
    await s.event('payment.dispute.won', {}, '2026-12-02T00:00:00Z');
    for (let i = 0; i < 2; i += 1) {
      expect(await lookup(s, { status: { id: 3 } })).toBe('needs_review');
      expect([(await s.order())!.status, await s.access()]).toEqual(['paid', ['active']]);
    }
    // One note per finding, however often it is looked up: the first chargeback, and the one after the win.
    expect(await issues(s.tx)).toEqual(['reconcile_mismatch', 'reconcile_mismatch']);
    await s.event('payment.dispute.opened');
    expect(await s.access()).toEqual(['suspended']);
  });

  it.each<[string, object, string]>([
    ['the status of a refund', { status: { id: 2, description: 'Refund' } }, 'status_mismatch:2'],
    ['the status of a pending checkout', { status: { id: 19 } }, 'status_mismatch:19'],
    ['a recurring payment', { recurring_payment_reference: 'tbx-r-synthetic' }, 'recurring_payment'],
  ])('a completion that carries %s waits for a person', async (_name, over, note) => {
    const s = await sale();
    await s.event('payment.completed', over);
    expect((await s.order())!.status).toBe('review');
    expect(await s.access()).toEqual([]);
    expect((await one<{ note: string }>('SELECT note FROM commerce_issues WHERE transaction_id = ?', s.tx))!.note).toContain(note);
  });

  it('a payment that changes its checkout waits for a person', async () => {
    const [s, other] = [await sale(), await sale()];
    await s.event('payment.declined');
    expect(await s.event('payment.completed', { ...line(other, {}), custom: { order_ref: other.orderRef } })).toBe('processed');
    expect(await s.order()).toMatchObject({ status: 'review', user_id: s.userId });
    expect([await s.access(), await other.access()]).toEqual([[], []]);
  });

  it('a refund of another amount pauses access until a person decides, whatever they decide', async () => {
    const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(async () => owner(crypto.randomUUID()))) });
    for (const [status, access] of [['paid', 'active'], ['refunded', 'suspended']] as const) {
      const s = await sale();
      await s.event('payment.completed');
      await s.event('payment.refunded', { price: usd(300), price_paid: usd(300) });
      const { id, status: held } = (await s.order())!;
      expect(held).toBe('review');
      expect(await s.access()).toEqual(['suspended']);
      expect(await issues(s.tx)).toEqual(['refund_unclear']);
      expect(await one('SELECT total_minor FROM orders WHERE id = ?', id)).toEqual({ total_minor: s.minor });
      const res = await app.fetch(new Request(`${ORIGIN}/api/v2/admin/orders/${id}/status`, {
        method: 'PATCH', headers: await writeHeaders(), body: JSON.stringify({ status, reason: REASON, evidence: await evidenceOf(id) }),
      }), mockEnv);
      expect(res.status).toBe(status === 'paid' ? 200 : 422);
      expect(await s.access()).toEqual([access]);
      // The same refund seen again by lookup does not undo an acceptance. Undecided, only Tebex ends the order.
      await lookup(s, { status: { id: 2 } });
      expect([(await s.order())!.status, await s.access()]).toEqual(status === 'paid' ? ['paid', ['active']] : ['refunded', ['revoked']]);
    }
  });

  it('a dispute won meanwhile does not decide an unclear refund', async () => {
    const s = await sale();
    await s.event('payment.completed');
    await s.event('payment.refunded', { price: usd(300), price_paid: usd(300) });
    await s.event('payment.dispute.opened', {}, '2026-12-01T00:00:00Z');
    await s.event('payment.dispute.won', {}, '2026-12-02T00:00:00Z');
    expect((await s.order())!.status).toBe('review');
    expect(await s.access()).toEqual(['suspended']);
  });

  it('a refund that arrives first with another amount also waits for review', async () => {
    const s = await sale();
    await s.event('payment.refunded', { price: usd(300), price_paid: usd(300) });
    await s.event('payment.completed');
    expect((await s.order())!.status).toBe('review');
    expect(await s.access()).toEqual([]);
    expect(await issues(s.tx)).toContain('refund_unclear');
  });

  it('a declined attempt does not hide a paid basket whose event was lost', async () => {
    await db.prepare(`UPDATE checkouts SET status = 'expired' WHERE status IN ('open', 'redirected')`).run();
    const s = await sale();
    await s.event('payment.declined');
    await db.prepare(`UPDATE checkouts SET expires_at = '2026-12-01T00:00:00.000Z' WHERE id = ?`).bind(s.checkoutId).run();
    const tebex = stubTebex({ 'GET /api/accounts/public-token/baskets/': () => ({ data: { ident: 'b', complete: true, currency: 'USD', custom: null, packages: [], links: [] } }) });
    try {
      expect(await reconcileCheckouts(db, client(), new Date('2026-12-02T00:00:00.000Z'), 10)).toMatchObject({ checkouts: 1, failed: 0 });
    } finally { tebex.restore(); }
    expect(await count('commerce_issues', `kind = 'payment_missing' AND note LIKE ?`, `%${s.orderRef}%`)).toBe(1);
  });
});

describe('The same events end in the same state, in every order of arrival', () => {
  const permutations = <T>(items: T[]): T[][] => (items.length < 2 ? [items]
    : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest])));
  const paid = ['payment.completed', '2026-12-01T10:00:00+00:00'] as const;
  const opened = ['payment.dispute.opened', '2026-12-02T10:00:00+00:00'] as const;
  const won = ['payment.dispute.won', '2026-12-03T10:00:00+00:00'] as const;
  const again = ['payment.dispute.opened', '2026-12-04T10:00:00+00:00'] as const;
  const lost = ['payment.dispute.lost', '2026-12-05T10:00:00+00:00'] as const;
  const refunded = ['payment.refunded', '2026-12-05T11:00:00+00:00'] as const;

  it.each([
    ['a dispute', [paid, opened], 'disputed', 'suspended'],
    ['a won dispute', [paid, opened, won], 'paid', 'active'],
    ['a second dispute after a won one', [paid, opened, won, again], 'disputed', 'suspended'],
    ['a lost dispute', [paid, opened, lost], 'charged_back', 'none'],
    ['a refund during a dispute', [paid, opened, refunded], 'refunded', 'none'],
    ['a refund after a won dispute', [paid, opened, won, refunded], 'refunded', 'none'],
  ] as const)('%s', async (_name, events, status, access) => {
    for (const order of permutations([...events])) {
      const s = await sale();
      for (const [type, date] of order) await s.event(type, {}, date);
      const open = (await s.access()).filter((a) => a !== 'revoked');
      expect([(await s.order())!.status, open], order.map(([type]) => type).join(', ')).toEqual([status, access === 'none' ? [] : [access]]);
    }
  });

  const partial = ['payment.refunded', paid[1]] as const;
  it.each([
    ['partial alone', [paid, partial], 'review'],
    ['partial and win', [paid, partial, won], 'review'],
    ['partial and open dispute', [paid, partial, opened], 'disputed'],
    ['partial and resolved dispute', [paid, partial, opened, won], 'review'],
  ] as const)('%s in every order and at once', async (_name, events, expected) => {
    for (const sequence of [...permutations([...events]), null]) {
      const s = await sale();
      const apply = ([type, date]: readonly [string, string]) =>
        s.event(type, type === 'payment.refunded' ? { price: usd(300), price_paid: usd(300) } : {}, date);
      if (sequence) for (const e of sequence) await apply(e);
      else await Promise.all(events.map(apply));
      expect((await s.order())!.status, JSON.stringify(sequence)).toBe(expected);
      expect(await s.access()).not.toContain('active');
      expect((await issues(s.tx)).filter((x) => x === 'refund_unclear')).toHaveLength(1);
      await apply(paid);
      expect((await s.order())!.status).toBe(expected);
    }
  });

  it.each([undefined, '', 'bad-date', '2026-02-30T10:00:00Z', '2099-01-01T00:00:00Z', opened[1]])(
    'never resolves a dispute by arrival order with date %s', async (date) => {
      for (const sequence of permutations([paid[0], opened[0], won[0]])) {
        const s = await sale();
        for (const type of sequence) await s.event(type, {}, type === opened[0] ? opened[1] : date);
        expect([(await s.order())!.status, await s.access()]).toEqual(['disputed', ['suspended']]);
      }
    });

  it('keeps an undated opening closed even with a dated win', async () => {
    for (const reverse of [true, false]) {
      const s = await sale();
      await s.event(paid[0]);
      if (reverse) await s.event(won[0], {}, won[1]);
      await s.event(opened[0]);
      if (!reverse) await s.event(won[0], {}, won[1]);
      await s.event(won[0], {}, won[1]);
      expect([(await s.order())!.status, await s.access()]).toEqual(['disputed', ['suspended']]);
    }
  });

  it('keeps a refund that arrived before its payment as a question for staff', async () => {
    const s = await sale();
    await s.event('payment.refunded', { price: usd(300), price_paid: usd(300) });
    await s.event('payment.completed');
    expect((await s.order())!.status).toBe('review');
    expect(await s.access()).not.toContain('active');
    expect(await issues(s.tx)).toContain('refund_unclear');
  });

  it('also when they arrive at the same moment', async () => {
    for (let i = 0; i < 5; i += 1) {
      const s = await sale();
      await Promise.all([won, opened, paid].map(([type, date]) => s.event(type, {}, date)));
      expect([(await s.order())!.status, await s.access()]).toEqual(['paid', ['active']]);
      const r = await sale();
      await Promise.all([again, refunded, paid].map(([type, date]) => r.event(type, {}, date)));
      expect((await r.order())!.status).toBe('refunded');
      expect(await r.access()).not.toContain('active');
    }
  });

  it('the webhook route passes the date of the event on', async () => {
    const app = createApp({ register: (a) => a.route('/api/v2/webhooks', webhookTebexRoutes()) });
    const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
    const text = new TextEncoder();
    const s = await sale();
    for (const [type, date] of [paid, won, opened, [opened[0], undefined], [won[0], undefined]] as const) {
      if (date === undefined && type === opened[0]) expect(await s.access()).toEqual(['active']);
      const body = JSON.stringify({ id: crypto.randomUUID(), type, date, subject: s.subject() });
      const key = await crypto.subtle.importKey('raw', text.encode(mockEnv.TEBEX_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const signature = hex(await crypto.subtle.sign('HMAC', key, text.encode(hex(await crypto.subtle.digest('SHA-256', text.encode(body))))));
      expect((await app.fetch(new Request(`${ORIGIN}/api/v2/webhooks/tebex`, {
        method: 'POST', headers: { 'cf-connecting-ip': '18.209.80.3', 'x-signature': signature }, body,
      }), mockEnv)).status).toBe(200);
    }
    expect(await s.access()).toEqual(['suspended']);
  });

  it('a win reported after a lost dispute opens nothing and asks a person', async () => {
    const s = await sale();
    for (const type of ['payment.completed', 'payment.dispute.lost', 'payment.dispute.won']) await s.event(type);
    expect((await s.order())!.status).toBe('charged_back');
    expect(await s.access()).toEqual(['revoked']);
    expect(await issues(s.tx)).toEqual(['dispute_conflict']);
  });

  it('the checkout page shows the payment that succeeded, not the attempt that failed', async () => {
    const s = await sale();
    await s.event('payment.completed');
    for (const id of ['a', 'b']) await s.event('payment.declined', { transaction_id: `${s.tx}-${id}` });
    await db.prepare(`UPDATE orders SET created_at = '2026-12-01T00:00:00.000Z' WHERE transaction_id = ?`).bind(s.tx).run();
    const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(async () => customer(s.userId))) });
    const res = await app.fetch(new Request(`${ORIGIN}/api/v2/store/checkout/status/${s.orderRef}`), mockEnv);
    expect((await res.json<{ data: { order: object } }>()).data.order).toEqual({ id: (await s.order())!.id, status: 'paid' });
  });
});

describe('The buyer hears about every outcome once', () => {
  const log = createLogger({ level: 'error', base: {} });
  async function deliver(perAddress = 100) {
    const rule = { windowSeconds: 86_400, cap: 100 };
    const mailer = createCaptureMailer({ origin: ORIGIN });
    const rt = { db, keys: await testKeys(), environment: 'development', clock: () => new Date(), mailer, limits: { mail: [rule], emailTarget: [{ ...rule, cap: perAddress }] } } as unknown as IdentityRuntime;
    while (await sendOrderNotices(rt, log)) { /* until nothing is left to send */ }
    return mailer.drain();
  }
  const clear = () => db.prepare(`UPDATE email_outbox SET status = 'failed' WHERE status = 'pending'`).run();

  it.each<[string, Array<[string, object?]>, string[]]>([
    ['payment', [['payment.completed']], ['order-confirmation']],
    ['a payment that is held', [['payment.completed', { price: usd(1) }]], ['order-review']],
    ['refund', [['payment.completed'], ['payment.refunded']], ['order-confirmation', 'order-refunded']],
    ['a refund that arrives first', [['payment.refunded'], ['payment.completed']], ['order-refunded']],
    ['a refund that arrives first and names no buyer', [['payment.refunded', { custom: null }], ['payment.completed']], ['order-refunded']],
    ['a dispute that is won', [['payment.completed'], ['payment.dispute.opened'], ['payment.dispute.won']], ['order-confirmation', 'order-disputed', 'order-restored']],
    ['a dispute that is lost', [['payment.completed'], ['payment.dispute.opened'], ['payment.dispute.lost']], ['order-confirmation', 'order-disputed', 'order-charged-back']],
    ['a dispute that arrives first and names no buyer', [['payment.dispute.opened', { custom: null }], ['payment.completed']], ['order-disputed']],
    ['a declined payment', [['payment.declined']], []],
  ])('%s', async (_name, events, templates) => {
    await clear();
    const s = await sale();
    const heard: string[] = [];
    for (const [type, over] of events) {
      const date = type === 'payment.dispute.won' ? '2026-12-02T00:00:00Z' : '2026-12-01T00:00:00Z';
      await s.event(type, over, date);
      await s.event(type, over, date); // Tebex may say it twice
      const mail = await deliver();
      for (const m of mail) {
        expect(m.notice!.order).toBe((await s.order())!.id);
        expect(renderMail(m).text).toContain(m.notice!.order);
      }
      heard.push(...mail.map((m) => m.template));
    }
    expect(heard).toEqual(templates);
  });

  it('delivers the first actionable review once even when a win already named the buyer', async () => {
    for (const reverse of [true, false]) {
      await clear();
      const s = await sale();
      const win = () => s.event('payment.dispute.won', {}, '2026-12-03T00:00:00Z');
      const wrong = () => s.event('payment.completed', line(s, { paid_price: usd(1) }));
      if (reverse) {
        await win();
        expect(await deliver()).toEqual([]);
      }
      await wrong();
      await win();
      await wrong();
      expect(await count('email_outbox', 'user_id = ?', s.userId)).toBe(1);
      const mail = await deliver();
      expect(mail.map((m) => m.template)).toEqual(['order-review']);
      const body = renderMail(mail[0]!).text;
      expect(body).toContain((await s.order())!.id);
      expect(body).toContain('on hold');
      expect(body).toContain('do not pay');
      expect(await deliver()).toEqual([]);
    }
  });

  it('sends only the current outcome after multiple cycles between scheduled runs', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed');
    for (const day of [1, 3]) {
      await s.event('payment.dispute.opened', {}, `2026-12-0${day}T00:00:00Z`);
      await s.event('payment.dispute.won', {}, `2026-12-0${day + 1}T00:00:00Z`);
    }
    expect(await count('email_outbox', "user_id = ? AND status = 'pending'", s.userId)).toBe(1);
    const sent = await deliver();
    expect(sent.map((m) => m.template)).toEqual(['order-restored']);
    expect(renderMail(sent[0]!).text).toContain('current access');
    expect(await deliver()).toEqual([]);
  });

  it('nobody is told of an order whose buyer is not known', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed', { custom: null });
    expect(await deliver()).toEqual([]);
    expect(await count('commerce_holds', 'transaction_id = ? AND released_at IS NULL', s.tx)).toBe(1);
  });

  it('an accepted order is told, and no decision of staff is ever told as a refund or chargeback', async () => {
    const app = createApp({ register: (a) => a.route('/api/v2', commerceRoutes(async () => owner(crypto.randomUUID()))) });
    for (const [status, templates] of [['paid', ['order-confirmation']], ['refunded', []], ['charged_back', []]] as const) {
      const s = await sale();
      await s.event('payment.completed', { price: usd(1) });
      await clear();
      const res = await app.fetch(new Request(`${ORIGIN}/api/v2/admin/orders/${(await s.order())!.id}/status`, {
        method: 'PATCH', headers: await writeHeaders(), body: JSON.stringify({ status, reason: REASON, evidence: await evidenceOf((await s.order())!.id) }),
      }), mockEnv);
      expect(res.status).toBe(templates.length ? 200 : 422);
      expect((await deliver()).map((m) => m.template)).toEqual(templates);
    }
  });

  it('a notice of an end that Tebex did not report is never sent, and the true one names Tebex (MP31)', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed');
    await clear();
    const { id } = (await s.order())!;
    for (const template of ['order_refunded', 'order_charged_back']) {
      await db.prepare('INSERT INTO email_outbox (id, dedupe_key, template, user_id) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), `${template}:${id}`, template, s.userId).run();
    }
    expect(await deliver()).toEqual([]);
    await clear();
    const r = await sale();
    for (const type of ['payment.completed', 'payment.refunded']) await r.event(type);
    const mail = await deliver();
    expect(mail.map((m) => m.template)).toEqual(['order-refunded']);
    expect(renderMail(mail[0]!)).toMatchObject({ subject: 'Tebex reported your refund', text: expect.stringContaining('Tebex, who processed the payment, reported') });
  });

  it('a held order is told as a case, to its buyer only, and not as open or refunded', async () => {
    await clear();
    const s = await sale();
    await s.event('payment.completed');
    const report = { subject: `payment:${s.tx}`, transactionId: s.tx, userId: s.userId, nextAction: 'Synthetic case', source: 'check' as const, actor: 'operator', hold: true,
      items: [{ code: 'outcome_differs', entity: 'order', entityId: s.tx, detail: '' }] };
    for (let i = 0; i < 2; i += 1) await db.batch(caseStatements(db, report, new Date().toISOString()));
    const mail = await deliver();
    expect(mail.map((m) => m.template)).toEqual(['order-case']);
    expect(renderMail(mail[0]!).text).toContain('This is not a refund');
    expect(await one<{ user_id: string }>(`SELECT user_id FROM email_outbox WHERE template = 'order_case' AND dedupe_key LIKE ?`, `%${(await s.order())!.id}%`)).toEqual({ user_id: s.userId });
    expect(await deliver()).toEqual([]);
  });

  it('a busy address with more waiting emails than one page does not hold up the others', async () => {
    await clear();
    const busy = await sale();
    await busy.event('payment.completed');
    for (let i = 0; i < 11; i += 1) await (await sale({ userId: busy.userId })).event('payment.completed');
    await db.prepare(`UPDATE email_outbox SET created_at = '2026-12-01T00:00:00.000Z' WHERE user_id = ?`).bind(busy.userId).run();
    const other = await sale();
    await other.event('payment.completed');
    await deliver(1);
    expect(await one('SELECT status FROM email_outbox WHERE user_id = ?', other.userId)).toEqual({ status: 'sent' });
  });

  it('no subject is marked as a development message', () => {
    for (const template of ['order-confirmation', 'order-review', 'order-disputed', 'order-restored', 'order-refunded', 'order-charged-back', 'order-case', 'new-sign-in',
      'deletion-scheduled', 'deletion-cancelled', 'signup-verify', 'magic-link', 'reauth-confirm'] as const) {
      const { subject } = renderMail({ to: 'a@example.invalid', template, idempotencyKey: 'x' });
      expect(subject).toMatch(/^[A-Z]/);
    }
  });
});
