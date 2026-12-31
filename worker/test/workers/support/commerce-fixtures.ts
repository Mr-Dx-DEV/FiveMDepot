/** Synthetic commerce sessions and data. Nothing here leaves workerd. */
import type { CommerceSessionContext, StaffAction } from '../../../src/lib/commerce-auth';
import { checkRequestOrigin, createCsrfToken, CSRF_HEADER, verifyCsrfToken } from '../../../src/lib/csrf';
import { db, testKeys } from './identity-fixtures';

export const ORIGIN = 'http://localhost';
export const REASON = 'Synthetic test reason';
export const SYNCED_AT = '2026-12-16T00:00:00.000Z';
const BINDING = 'session:commerce-test';
// testKeys() makes new keys on every call. The page and the server need the same ones.
let shared: ReturnType<typeof testKeys> | undefined;
const sharedKeys = () => (shared ??= testKeys());

/** Headers a same-origin page of a signed-in user sends. */
export async function writeHeaders(): Promise<Record<string, string>> {
  return {
    'content-type': 'application/json',
    origin: ORIGIN,
    [CSRF_HEADER]: await createCsrfToken((await sharedKeys()).csrf, BINDING),
  };
}

const verifyWrite = async (request: Request) =>
  checkRequestOrigin(request, ORIGIN) === null && verifyCsrfToken((await sharedKeys()).csrf, BINDING, request.headers.get(CSRF_HEADER));

/** `proofAt`: when this person last signed in. */
export const customer = (userId: string, proofAt?: string): CommerceSessionContext => ({ userId, kind: 'customer', verifyWrite, ...(proofAt ? { proofAt } : {}) });

/** Staff owner whose confirmation is accepted once per listed `action|target`, or always when omitted. */
export function owner(userId: string, confirmations?: string[]): CommerceSessionContext {
  return {
    userId, kind: 'staff', role: 'owner', verifyWrite,
    confirmStaffAction: async (_request: Request, action: StaffAction, target: string) => {
      const confirmation = { operation: crypto.randomUUID(), statements: [] };
      if (!confirmations) return confirmation;
      const index = confirmations.indexOf(`${action}|${target}`);
      if (index < 0) return null;
      confirmations.splice(index, 1);
      return confirmation;
    },
  };
}

/** What the staff page shows of the evidence of an order and sends back with a decision. */
export const evidenceOf = async (orderId: string) =>
  (await db.prepare('SELECT version FROM order_evidence_version WHERE order_id = ?').bind(orderId).first<string>('version'))!;

/** The quote a checkout stores for packages that are already mapped. */
export async function quoteFor(...packageIds: string[]): Promise<string> {
  const lines = [];
  for (const packageId of packageIds) {
    lines.push(await db.prepare(
      `SELECT t.package_id AS packageId, m.product_id AS productId, 1 AS quantity, t.base_minor AS baseMinor, t.total_minor AS unitMinor, t.currency
       FROM tebex_packages t JOIN product_packages m ON m.package_id = t.package_id WHERE t.package_id = ?`,
    ).bind(packageId).first());
  }
  return JSON.stringify(lines);
}

export async function unsoldProduct(): Promise<string> {
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO products (id, slug, title, description, rights_status, status, published_at, price_cents)
     VALUES (?, ?, 'Free product', '', 'verified', 'published', ?, 0)`,
  ).bind(id, `free-${id.slice(0, 8)}`, SYNCED_AT).run();
  return id;
}
