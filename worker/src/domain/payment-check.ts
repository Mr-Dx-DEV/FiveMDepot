/** Checks a Tebex payment against the checkout it claims to settle (pure). Every doubt is an issue. */
import { z } from 'zod';
import { decimalToMinor } from './pricing';

const money = z.object({
  amount: z.union([z.string(), z.number()]),
  currency: z.string().regex(/^[A-Z]{3}$/),
}).transform((value, ctx) => {
  try {
    const minor = decimalToMinor(value.amount);
    if (Number.isSafeInteger(minor)) return { minor, currency: value.currency };
  } catch { /* reported below */ }
  ctx.addIssue({ code: 'custom', message: 'invalid_amount' });
  return z.NEVER;
});

const custom = z.record(z.string(), z.unknown()).nullish().catch(null);

const product = z.object({
  id: z.union([z.string(), z.number()]).transform(String).pipe(z.string().min(1).max(64)),
  name: z.string().nullish(),
  quantity: z.number().int().min(1).max(1000).default(1),
  base_price: money.nullish(),
  paid_price: money.nullish(),
  custom,
});

/** Payment subject fields this site uses (docs.tebex.io/developers/webhooks/overview). Unknown fields are tolerated. */
export const paymentSubject = z.object({
  transaction_id: z.string().min(1).max(100),
  status: z.object({ id: z.number().int() }).nullish(),
  recurring_payment_reference: z.string().nullish(),
  price: money,
  price_paid: money.nullish(),
  fees: z.object({ tax: money.nullish(), gateway: money.nullish() }).nullish(),
  products: z.array(product).max(100).default([]),
  coupons: z.array(z.unknown()).nullish(),
  gift_cards: z.array(z.unknown()).nullish(),
  custom,
});
export type PaymentSubject = z.infer<typeof paymentSubject>;

/** What the buyer paid, the amount an order records. */
export const paidAmount = (subject: PaymentSubject) => subject.price_paid ?? subject.price;

/** https://docs.tebex.io/developers/webhooks/overview, "Useful Status IDs". */
export const PAYMENT_STATUS = { complete: 1, refund: 2, chargeback: 3, declined: 18, pending: 19, refundPending: 21 } as const;

/** What the customer was quoted, stored in checkouts.lines. */
const quotedLine = z.object({
  packageId: z.string().min(1).max(64),
  productId: z.string().min(1),
  quantity: z.number().int().min(1),
  baseMinor: z.number().int().min(0),
  unitMinor: z.number().int().min(0),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export type QuotedLine = z.infer<typeof quotedLine>;

/** The stored quote, or null when it is empty, unreadable, incomplete or ambiguous. */
export function parseQuote(stored: string): QuotedLine[] | null {
  let value: unknown;
  try { value = JSON.parse(stored); } catch { return null; }
  const lines = z.array(quotedLine).min(1).max(100).safeParse(value);
  if (!lines.success) return null;
  if (new Set(lines.data.map((l) => l.packageId)).size !== lines.data.length) return null;
  return lines.data;
}

/** The order reference this site put on the basket, from the payment or its lines. Conflicts give null. */
export function orderRefOf(subject: PaymentSubject): string | null {
  const refs = [subject.custom, ...subject.products.map((p) => p.custom)]
    .map((c) => c?.order_ref)
    .filter((r) => r != null);
  if (refs.some((r) => typeof r !== 'string' || r.length !== 36)) return null;
  return new Set(refs).size === 1 ? String(refs[0]) : null;
}

// The same projection identifies lookup events and compares completions. Ignore display names,
// unrelated custom data and product order. Sorting keeps duplicates, unlike a set.
export function paymentFacts(s: PaymentSubject) {
  return {
    price: s.price, paid: paidAmount(s), ref: orderRefOf(s), status: s.status?.id ?? PAYMENT_STATUS.complete,
    recurring: !!s.recurring_payment_reference, coupons: s.coupons?.length ?? 0, cards: s.gift_cards?.length ?? 0,
    tax: s.fees?.tax ?? null, gateway: s.fees?.gateway ?? null,
    lines: s.products.map((p) => ({
      id: p.id, quantity: p.quantity, base: p.base_price ?? null, paid: p.paid_price ?? null,
    })).sort((a, b) => JSON.stringify(a) < JSON.stringify(b) ? -1 : JSON.stringify(a) > JSON.stringify(b) ? 1 : 0),
  };
}

export type PaymentFacts = ReturnType<typeof paymentFacts>;

// An omitted optional breakdown does not contradict a recorded value. Never substitute
// a base price for a paid line. New amounts without a recorded counterpart need review.
export function samePayment(original: PaymentFacts, reported: PaymentFacts): boolean {
  const { lines, tax, gateway, ...core } = reported;
  const { lines: previous, tax: oldTax, gateway: oldGateway, ...oldCore } = original;
  const agrees = (a: PaymentFacts['tax'], b: PaymentFacts['tax']) =>
    !b || (!!a && a.currency === b.currency && a.minor === b.minor);
  return JSON.stringify(core) === JSON.stringify(oldCore) && agrees(oldTax, tax) && agrees(oldGateway, gateway)
    && lines.length === previous.length && lines.every((p, i) => {
      const old = previous[i]!;
      return p.id === old.id && p.quantity === old.quantity && agrees(old.base, p.base) && agrees(old.paid, p.paid);
    });
}

const near = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

/**
 * Issues that stop access, empty when the payment matches its quote. Tebex decides discounts and
 * tax, so a lower total is accepted only with a listed coupon or gift card and unchanged list prices.
 */
export function paymentIssues(subject: PaymentSubject, quote: QuotedLine[] | null): string[] {
  const issues: string[] = [];
  if (subject.status && subject.status.id !== PAYMENT_STATUS.complete) issues.push(`status_mismatch:${subject.status.id}`);
  // This site sells single purchases only. A subscription would need an end date that nothing here keeps.
  if (subject.recurring_payment_reference) issues.push('recurring_payment');
  if (!quote) return [...issues, 'checkout_lines_unreadable'];
  const currency = quote[0]!.currency;
  const currencies = [
    ...quote.map((l) => l.currency), subject.price.currency, subject.price_paid?.currency,
    ...subject.products.flatMap((p) => [p.base_price?.currency, p.paid_price?.currency]),
  ].filter((c): c is string => c !== undefined);
  for (const other of new Set(currencies)) if (other !== currency) issues.push(`currency_mismatch:${other}`);

  const quoted = new Map(quote.map((l) => [l.packageId, l]));
  const seen = new Set<string>();
  let listPricesMatch = true;
  for (const line of subject.products) {
    const expected = quoted.get(line.id);
    if (seen.has(line.id)) issues.push(`duplicate_package:${line.id}`);
    seen.add(line.id);
    if (!expected) { issues.push(`unexpected_package:${line.id}`); continue; }
    if (line.quantity !== expected.quantity) issues.push(`quantity_mismatch:${line.id}`);
    const base = line.base_price?.minor;
    if (base === undefined) listPricesMatch = false;
    else if (![expected.baseMinor, expected.unitMinor].some((unit) => near(base, unit, 1) || near(base, unit * expected.quantity, 1))) {
      listPricesMatch = false;
      issues.push(`list_price_mismatch:${line.id}`);
    }
  }
  for (const id of quoted.keys()) if (!seen.has(id)) issues.push(`expected_package_missing:${id}`);

  const tolerance = quote.length;
  const total = subject.price.minor;
  const paid = subject.price_paid?.minor ?? total;
  const tax = subject.fees?.tax?.currency === currency ? subject.fees.tax.minor : 0;
  const sums = [
    quote.reduce((sum, l) => sum + l.unitMinor * l.quantity, 0),
    quote.reduce((sum, l) => sum + l.baseMinor * l.quantity, 0) + tax,
    quote.reduce((sum, l) => sum + l.unitMinor * l.quantity, 0) + tax,
  ];
  const full = (amount: number) => sums.some((sum) => near(amount, sum, tolerance));
  const discounted = listPricesMatch && ((subject.coupons?.length ?? 0) > 0 || (subject.gift_cards?.length ?? 0) > 0);
  for (const amount of new Set([total, paid])) {
    if (!full(amount) && !(discounted && amount < Math.max(...sums))) issues.push(`amount_mismatch:${amount}`);
  }
  // No assumption about whether Tebex includes tax in a line, or allocates a discount
  // across lines. Check the reported values against both possible totals and the quote.
  let lineSum = 0;
  let complete = true;
  for (const p of subject.products) {
    const q = quoted.get(p.id);
    if (!q || !p.paid_price) { complete = false; continue; }
    const value = p.paid_price.minor;
    lineSum += value;
    const prices = [q.baseMinor * q.quantity, q.unitMinor * q.quantity];
    const maximum = Math.max(...prices) + tax;
    if (value > maximum + 1 || (!discounted && !prices.some((n) => value >= n - 1 && value <= n + tax + 1))) {
      issues.push(`paid_price_mismatch:${p.id}`);
    }
  }
  if (complete && ![paid, total, ...(discounted ? sums : [])].some((n) =>
    near(lineSum, n, tolerance) || near(lineSum + tax, n, tolerance))) issues.push('line_total_mismatch');
  return issues;
}
