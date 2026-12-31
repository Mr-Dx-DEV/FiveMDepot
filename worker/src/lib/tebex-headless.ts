/**
 * Tebex client: baskets and packages (Headless API) and payment lookup (Checkout API). Read and
 * basket calls only. This site never refunds, charges or edits anything in Tebex.
 *
 *   Authentication   https://docs.tebex.io/developers/headless-api/authorization
 *   Baskets          https://docs.tebex.io/developers/headless-api/endpoints
 *   Payment lookup   https://docs.tebex.io/developers/checkout-api/endpoints
 *
 * The mock answers without any network call (development and tests). The real client accepts only
 * what it can read completely, and only web addresses on tebex.io.
 */
import { z } from 'zod';
import { decimalToMinor } from '../domain/pricing';
import type { QuotedLine } from '../domain/payment-check';
import type { CommerceConfig } from './commerce-config';

/** A package as cached in tebex_packages. */
export interface TebexPackage {
  packageId: string;
  name: string;
  baseMinor: number;
  taxMinor: number;
  totalMinor: number;
  currency: string;
  /** False for subscriptions: this site sells single purchases only. */
  active: boolean;
}

export interface TebexBasket {
  basketIdent: string;
  /** Null once the basket is paid. */
  checkoutUrl: string | null;
  complete: boolean;
  /** The buyer has signed in at Tebex. FiveM packages cannot be added before that. */
  signedIn: boolean;
  currency: string;
  orderRef: string | null;
  packages: Array<{ packageId: string; quantity: number; unitMinor: number }>;
}

export interface SignInLink { name: string; url: string }

export interface TebexClient {
  listPackages(): Promise<TebexPackage[]>;
  /** Tebex requires the buyer's IP address when a server creates the basket. Nothing else about the buyer is sent. */
  createBasket(opts: { completeUrl: string; cancelUrl: string; orderRef: string; ipAddress: string }): Promise<TebexBasket>;
  /** Where the buyer signs in before packages can be added. Empty when no sign-in is needed. */
  signInLinks(basketIdent: string, returnUrl: string): Promise<SignInLink[]>;
  addPackage(basketIdent: string, line: QuotedLine): Promise<void>;
  getBasket(basketIdent: string): Promise<TebexBasket>;
  /** The payment in the same form as a webhook subject. Null: Tebex does not know it. */
  findPayment(transactionId: string): Promise<{ id: string; status: number; subject: unknown } | null>;
}

const HEADLESS = 'https://headless.tebex.io/api';
const CHECKOUT = 'https://checkout.tebex.io/api';
const TIMEOUT_MS = 8_000;
const IDENT = /^[A-Za-z0-9_-]{1,100}$/;

/** A https address on tebex.io, so no answer can send a buyer anywhere else. */
export function tebexUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2000) return null;
  try {
    const url = new URL(value);
    const own = url.hostname === 'tebex.io' || url.hostname.endsWith('.tebex.io');
    return url.protocol === 'https:' && own && !url.username && !url.password && !url.port ? url.href : null;
  } catch {
    return null;
  }
}

/** Amounts arrive as JSON numbers or decimal text. Anything finer than a cent is refused. */
const minor = z.union([z.number(), z.string()]).transform((value, ctx) => {
  try {
    const cents = typeof value === 'number' ? Math.round(value * 100) : decimalToMinor(value);
    if (Number.isSafeInteger(cents) && cents >= 0 && (typeof value !== 'number' || Math.abs(value * 100 - cents) < 1e-6)) return cents;
  } catch { /* reported below */ }
  ctx.addIssue({ code: 'custom', message: 'invalid_amount' });
  return z.NEVER;
});
const identifier = z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/));
const currency = z.string().regex(/^[A-Z]{3}$/);

const packageList = z.object({ data: z.array(z.object({
  id: identifier, name: z.string().trim().min(1), type: z.string().nullish(),
  base_price: minor, sales_tax: minor.nullish(), total_price: minor, currency,
})) });

const basketAnswer = z.object({ data: z.object({
  ident: z.string().regex(IDENT),
  complete: z.boolean(),
  username: z.string().nullish(),
  username_id: z.union([z.string(), z.number()]).nullish(),
  currency,
  custom: z.unknown(),
  packages: z.array(z.object({ id: identifier, in_basket: z.object({ quantity: z.number().int().min(1), price: minor }) })).default([]),
  // Tebex sends an empty array here when there are no links.
  links: z.union([z.object({ checkout: z.string().nullish() }), z.array(z.unknown())]).nullish(),
}) });

const signInAnswer = z.array(z.object({ name: z.string().trim().min(1).max(60), url: z.string() })).max(10);
const paymentAnswer = z.looseObject({ transaction_id: z.string().min(1).max(100), status: z.object({ id: z.number().int() }) });

function readBasket(answer: unknown): TebexBasket {
  const { data } = basketAnswer.parse(answer);
  const link = data.links && !Array.isArray(data.links) ? data.links.checkout : null;
  const checkoutUrl = link ? tebexUrl(link) : null;
  if (link && !checkoutUrl) throw new Error('unexpected_checkout_address');
  const ref = (data.custom as { order_ref?: unknown } | null | undefined)?.order_ref;
  return {
    basketIdent: data.ident,
    checkoutUrl,
    complete: data.complete,
    signedIn: Boolean(data.username || data.username_id),
    currency: data.currency,
    orderRef: typeof ref === 'string' ? ref : null,
    packages: data.packages.map((p) => ({ packageId: p.id, quantity: p.in_basket.quantity, unitMinor: p.in_basket.price })),
  };
}

class TebexApiClient implements TebexClient {
  constructor(private readonly config: CommerceConfig) {}

  /** Errors carry the method, the kind of call and the status. Never an address, key or answer. */
  private async call(base: string, path: string, user: string, body?: unknown): Promise<unknown> {
    const res = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Accept: 'application/json',
        Authorization: 'Basic ' + btoa(`${user}:${this.config.secretKey}`),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (res.status === 404) {
      await res.body?.cancel();
      return null;
    }
    if (!res.ok) {
      await res.body?.cancel();
      throw new Error(`tebex_status_${res.status}`);
    }
    return res.json();
  }

  private headless(path: string, body?: unknown) {
    return this.call(HEADLESS, path, this.config.storeIdent!, body);
  }
  private account(path: string, body?: unknown) {
    return this.headless(`/accounts/${encodeURIComponent(this.config.storeIdent!)}${path}`, body);
  }

  async listPackages(): Promise<TebexPackage[]> {
    return packageList.parse(await this.account('/packages')).data.map((p) => ({
      packageId: p.id,
      name: p.name.slice(0, 255),
      baseMinor: p.base_price,
      taxMinor: p.sales_tax ?? 0,
      totalMinor: p.total_price,
      currency: p.currency,
      active: p.type !== 'subscription',
    }));
  }

  async createBasket(opts: { completeUrl: string; cancelUrl: string; orderRef: string; ipAddress: string }): Promise<TebexBasket> {
    return readBasket(await this.account('/baskets', {
      complete_url: opts.completeUrl,
      cancel_url: opts.cancelUrl,
      complete_auto_redirect: true,
      custom: { order_ref: opts.orderRef },
      ip_address: opts.ipAddress,
    }));
  }

  async signInLinks(basketIdent: string, returnUrl: string): Promise<SignInLink[]> {
    const links = signInAnswer.parse(await this.account(
      `/baskets/${encodeURIComponent(basketIdent)}/auth?returnUrl=${encodeURIComponent(returnUrl)}`,
    ));
    return links.map(({ name, url }) => {
      const safe = tebexUrl(url);
      if (!safe) throw new Error('unexpected_sign_in_address');
      return { name, url: safe };
    });
  }

  async addPackage(basketIdent: string, line: QuotedLine): Promise<void> {
    const answer = await this.headless(`/baskets/${encodeURIComponent(basketIdent)}/packages`, {
      package_id: line.packageId, quantity: line.quantity,
    });
    if (answer === null) throw new Error('tebex_status_404');
  }

  async getBasket(basketIdent: string): Promise<TebexBasket> {
    return readBasket(await this.account(`/baskets/${encodeURIComponent(basketIdent)}`));
  }

  async findPayment(transactionId: string) {
    if (!this.config.projectId) throw new Error('tebex_project_not_configured');
    const answer = await this.call(CHECKOUT, `/payments/${encodeURIComponent(transactionId)}?type=txn_id`, this.config.projectId);
    if (answer === null) return null;
    // The webhook documentation calls this object the subject. Some answers wrap it in `data`.
    const subject = (answer as { data?: unknown }).data ?? answer;
    const payment = paymentAnswer.parse(subject);
    if (payment.transaction_id !== transactionId) throw new Error('unexpected_payment');
    return { id: payment.transaction_id, status: payment.status.id, subject };
  }
}

/** Baskets of the mock, so that a later call sees what an earlier one added. Newest 200 only. */
const mockBaskets = new Map<string, TebexBasket>();

/** Development and tests. Answers like a store that needs no sign-in. */
export class MockTebexClient implements TebexClient {
  readonly packages: TebexPackage[];

  constructor(packages?: TebexPackage[]) {
    this.packages = packages ?? [1, 2].map((n) => ({
      packageId: `mock-pkg-${n}`, name: `Mock Script v${n}`, baseMinor: n * 1000 - 1, taxMinor: 0, totalMinor: n * 1000 - 1,
      currency: 'USD', active: true,
    }));
  }

  async listPackages(): Promise<TebexPackage[]> {
    return this.packages;
  }

  async createBasket(opts: { orderRef: string }): Promise<TebexBasket> {
    const basketIdent = `mock-basket-${crypto.randomUUID()}`;
    const basket: TebexBasket = {
      basketIdent, checkoutUrl: `https://pay.tebex.io/checkout/mock/${basketIdent}`, complete: false, signedIn: true,
      currency: 'USD', orderRef: opts.orderRef, packages: [],
    };
    mockBaskets.set(basketIdent, basket);
    if (mockBaskets.size > 200) mockBaskets.delete(mockBaskets.keys().next().value!);
    return basket;
  }

  async signInLinks(): Promise<SignInLink[]> {
    return [];
  }

  async addPackage(basketIdent: string, line: QuotedLine): Promise<void> {
    const basket = mockBaskets.get(basketIdent);
    if (!basket) throw new Error('tebex_status_404');
    basket.currency = line.currency;
    basket.packages.push({ packageId: line.packageId, quantity: line.quantity, unitMinor: line.baseMinor });
  }

  async getBasket(basketIdent: string): Promise<TebexBasket> {
    const basket = mockBaskets.get(basketIdent);
    if (!basket) throw new Error('tebex_status_404');
    return basket;
  }

  async findPayment(): Promise<null> {
    return null;
  }
}

export function createTebexClient(config: CommerceConfig): TebexClient {
  return config.useMock ? new MockTebexClient() : new TebexApiClient(config);
}
