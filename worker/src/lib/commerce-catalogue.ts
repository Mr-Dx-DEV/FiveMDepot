/** Which products can be bought now, at which price, and the copy of the Tebex package list behind it. */
import type { QuotedLine } from '../domain/payment-check';
import { assertStatement } from './commerce-store';
import type { TebexBasket, TebexClient } from './tebex-headless';

export interface Sellable {
  id: string;
  slug: string;
  title: string;
  packageId: string;
  baseMinor: number;
  totalMinor: number;
  currency: string;
}
export interface SellableRules {
  environment: string;
  /** The mock has no store to copy from, so its prices never go stale. */
  useMock: boolean;
}

/** A price not confirmed with Tebex for this long is not sold. The scheduled copy runs far more often. */
export const PACKAGE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Published, rights verified, mapped to an active package whose price is recent. Anything else is
 * absent from the result. Synthetic products are sellable in local development only.
 */
export async function sellableProducts(db: D1Database, slugs: string[], rules: SellableRules, now: Date): Promise<Map<string, Sellable>> {
  const oldest = rules.useMock ? '' : new Date(now.getTime() - PACKAGE_MAX_AGE_MS).toISOString();
  const { results } = await db.prepare(
    `SELECT p.id, p.slug, p.title, t.package_id AS packageId, t.base_minor AS baseMinor, t.total_minor AS totalMinor, t.currency
     FROM products p
     JOIN product_packages m ON m.product_id = p.id
     JOIN tebex_packages t ON t.package_id = m.package_id
     WHERE p.slug IN (SELECT value FROM json_each(?)) AND p.status = 'published' AND t.active = 1 AND t.synced_at > ?
       AND (p.rights_status = 'verified' OR (p.rights_status = 'synthetic' AND ?))`,
  ).bind(JSON.stringify(slugs), oldest, rules.environment === 'development' ? 1 : 0).all<Sellable>();
  return new Map(results.map((row) => [row.slug, row]));
}

/**
 * Products this account holds, also through an order that is disputed or held by a case. Selling it again
 * would only cause a second dispute. Access that ended for good does not count, so it can be bought again.
 */
export async function ownedProducts(db: D1Database, userId: string, slugs: string[]): Promise<Set<string>> {
  const { results } = await db.prepare(
    `SELECT DISTINCT p.slug FROM products p WHERE p.slug IN (SELECT value FROM json_each(?2)) AND (
       EXISTS (SELECT 1 FROM entitlements e LEFT JOIN order_lines l ON l.id = e.order_line_id LEFT JOIN orders o ON o.id = l.order_id
         WHERE e.user_id = ?1 AND e.product_id = p.id AND e.status <> 'revoked'
           AND NOT EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = o.transaction_id AND b.product_id = p.id))
       OR EXISTS (SELECT 1 FROM orders o JOIN order_standing s ON s.order_id = o.id AND s.held = 1 JOIN order_lines l ON l.order_id = o.id AND l.product_id = p.id
         WHERE o.user_id = ?1 AND o.status IN ('paid', 'review', 'disputed')
           AND NOT EXISTS (SELECT 1 FROM entitlements e WHERE e.order_line_id = l.id AND e.status = 'revoked')
           AND NOT EXISTS (SELECT 1 FROM access_bars b WHERE b.transaction_id = o.transaction_id AND b.product_id = p.id)))`,
  ).bind(userId, JSON.stringify(slugs)).all<{ slug: string }>();
  return new Set(results.map((row) => row.slug));
}

/** Why a filled basket is not the one that was quoted. Empty when it matches line by line. */
export function basketProblems(basket: TebexBasket, quote: QuotedLine[], orderRef: string): string[] {
  const problems: string[] = [];
  if (basket.complete) problems.push('already_paid');
  if (basket.orderRef !== orderRef) problems.push('other_order_ref');
  if (basket.currency !== quote[0]!.currency) problems.push('currency');
  if (basket.packages.length !== quote.length) problems.push('package_count');
  for (const line of quote) {
    const found = basket.packages.filter((p) => p.packageId === line.packageId);
    if (found.length !== 1) problems.push('package');
    else if (found[0]!.quantity !== line.quantity) problems.push('quantity');
    else if (![line.baseMinor, line.unitMinor].includes(found[0]!.unitMinor)) problems.push('price');
  }
  return problems;
}

export interface SyncResult { packages: number; active: number; repriced: number }

/**
 * Copies the package list from Tebex. A package that is gone becomes inactive, never deleted: old
 * orders refer to it. The shop price of a mapped product follows its package, so a page never shows
 * another price than the checkout asks.
 */
export async function syncPackages(db: D1Database, tebex: TebexClient, now: Date): Promise<SyncResult> {
  const at = now.toISOString();
  const packages = await tebex.listPackages();
  // An empty answer from a store that had packages is far more likely a fault than a decision.
  if (packages.length === 0 && await db.prepare('SELECT 1 FROM tebex_packages WHERE active = 1').first()) throw new Error('empty_package_list');
  if (new Set(packages.map((p) => p.packageId)).size !== packages.length) throw new Error('duplicate_package');
  const list = JSON.stringify(packages);
  const results = await db.batch([
    // A slower, older copy never replaces a newer one.
    assertStatement(db, 'NOT EXISTS (SELECT 1 FROM tebex_packages WHERE synced_at > ?)', at),
    db.prepare(
      `INSERT INTO tebex_packages (package_id, name, base_minor, tax_minor, total_minor, currency, active, synced_at)
       SELECT value ->> 'packageId', value ->> 'name', value ->> 'baseMinor', value ->> 'taxMinor', value ->> 'totalMinor',
         value ->> 'currency', value ->> 'active', ?2 FROM json_each(?1)
       WHERE true ON CONFLICT (package_id) DO UPDATE SET name = excluded.name, base_minor = excluded.base_minor,
         tax_minor = excluded.tax_minor, total_minor = excluded.total_minor, currency = excluded.currency,
         active = excluded.active, synced_at = excluded.synced_at`,
    ).bind(list, at),
    db.prepare(
      `UPDATE tebex_packages SET active = 0, synced_at = ?2
       WHERE package_id NOT IN (SELECT value ->> 'packageId' FROM json_each(?1))`,
    ).bind(list, at),
    db.prepare(
      `UPDATE products SET price_cents = t.base_minor, currency = t.currency, sale_price_cents = NULL, updated_at = ?
       FROM product_packages m JOIN tebex_packages t ON t.package_id = m.package_id
       WHERE m.product_id = products.id AND t.active = 1 AND t.base_minor <= 10000000
         AND (products.price_cents <> t.base_minor OR products.currency <> t.currency OR products.sale_price_cents IS NOT NULL)`,
    ).bind(at),
    db.prepare(`INSERT INTO commerce_checks (kind, ref, checked_at, result) VALUES ('packages', 'all', ?, 'ok')
      ON CONFLICT (kind, ref) DO UPDATE SET checked_at = excluded.checked_at, result = excluded.result`).bind(at),
  ]);
  return { packages: packages.length, active: packages.filter((p) => p.active).length, repriced: results[3]!.meta.changes };
}
