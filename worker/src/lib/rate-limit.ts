import { iso } from '../domain/identity-policy';
import { hmacHex } from './identity-crypto';

// R8 foundation: atomic, shared, all-or-nothing reservations in D1 (no external service).
// Every dimension of one attempt is reserved in a single batch. A counter past its cap fails the
// named CHECK rate_limit_cap, which rolls back every dimension, so a request denied on one
// dimension never drains another (for example the global budget). Storage errors deny.
// No policy values are approved or active in Phase 4C: callers pass explicit caps.
// Fixed windows admit up to twice the cap across a boundary; set caps with that in mind.

export type RateDimension = 'source' | 'account' | 'email_target' | 'action' | 'global_cost';

export interface Reservation {
  dimension: RateDimension;
  /** Already-minimised subject (see sourceSubject). Hashed with HMAC before it reaches D1. */
  subject: string;
  windowSeconds: number;
  /** Zero disables the action entirely (fail closed). */
  cap: number;
  /** Conservative rolling ceiling: charge this and the next fixed window. */
  coverAdjacent?: boolean;
}

export type ReserveResult = { admitted: true } | { admitted: false; reason: 'limited' | 'unavailable' };

const MAX_WINDOW = 31 * 24 * 3600;
export const GLOBAL_SCOPES: readonly string[] = ['all', 'routine', 'ordinary', 'critical', 'recovery'];

export function windowStart(now: Date, windowSeconds: number): Date {
  const size = windowSeconds * 1000;
  return new Date(Math.floor(now.getTime() / size) * size);
}

/**
 * Privacy-minimised network subject: IPv4 as is, IPv6 reduced to its /64 prefix (one subscriber
 * and resistant to address rotation). The result is only ever used inside an HMAC.
 */
export function sourceSubject(ip: string | null | undefined): string | null {
  if (!ip || (!ip.includes(':') && /(?:^|\.)0\d/.test(ip))) return null;
  if (/^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/.test(ip)) return 'v4:' + ip;
  if (!ip.includes(':') || !/^[0-9a-fA-F:.]+$/.test(ip)) return null;
  let host: string;
  try {
    host = new URL('http://[' + ip + ']').hostname.slice(1, -1);
  } catch {
    return null;
  }
  const [head = '', tail = ''] = host.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = host.includes('::') ? [...left, ...Array(8 - left.length - right.length).fill('0'), ...right] : left;
  if (groups.length !== 8) return null;
  if (groups.slice(0, 5).every(g => g === '0') && groups[5] === 'ffff') {
    const bytes = groups.slice(6).flatMap(g => [parseInt(g, 16) >> 8, parseInt(g, 16) & 255]);
    return 'v4:' + bytes.join('.');
  }
  return 'v6:' + groups.slice(0, 4).map((g) => g.padStart(4, '0')).join(':') + '::/64';
}

function validateScope(input: { environment: string; action: string; reservations: Reservation[] }) {
  const { environment, action, reservations } = input;
  if (!/^[a-z]{3,20}$/.test(environment) || !/^[a-z][a-z0-9_.]{2,59}$/.test(action)) throw new Error('invalid rate-limit scope');
  // Phase 4E: up to 12 so routine or recovery mail can charge every scope in one batch.
  if (reservations.length < 1 || reservations.length > 12) throw new Error('rate-limit reservations must number 1-12');
  for (const r of reservations) {
    if (!Number.isInteger(r.windowSeconds) || r.windowSeconds < 1 || r.windowSeconds > MAX_WINDOW) throw new Error('invalid window');
    if (!Number.isInteger(r.cap) || r.cap < 0 || r.cap > 1_000_000) throw new Error('invalid cap');
    if (!r.subject || r.subject.length > 512) throw new Error('invalid subject');
    // Distinct budget scopes: combined 'all', the 'routine' aggregate with its 'ordinary' and
    // 'critical' categories, and the 'recovery' reserve.
    if (r.dimension === 'global_cost' && !GLOBAL_SCOPES.includes(r.subject)) throw new Error('global scope required');
  }
}

const bucketOf = (key: CryptoKey, environment: string, action: string, r: Reservation) => hmacHex(key, [
  r.coverAdjacent ? 'rl-pair' : 'rl', environment, r.dimension === 'global_cost' ? '*' : action,
  r.dimension, r.windowSeconds, r.subject,
].join('|'));

/** Read only: how many more attempts the tightest of these reservations admits in its window now. */
export async function remaining(
  db: D1Database, key: CryptoKey, input: { environment: string; action: string; reservations: Reservation[] }, now: Date,
): Promise<number> {
  validateScope(input);
  const rows = await db.batch<{ count: number }>(await Promise.all(input.reservations.map(async (r) =>
    db.prepare('SELECT count FROM rate_limit_counters WHERE bucket = ? AND window_start = ?')
      .bind(await bucketOf(key, input.environment, input.action, r), iso(windowStart(now, r.windowSeconds))))));
  return Math.min(...input.reservations.map((r, i) => r.cap - (rows[i]?.results[0]?.count ?? 0)));
}

/** Assemble the same reservations inside an issuance transaction when required. */
export async function reservationStatements(
  db: D1Database, key: CryptoKey,
  input: { environment: string; action: string; reservations: Reservation[] }, now: Date,
): Promise<D1PreparedStatement[]> {
  validateScope(input);
  const { environment, action, reservations } = input;
  const statements: D1PreparedStatement[] = [];
  for (const r of reservations) {
    const start = windowStart(now, r.windowSeconds);
    const bucket = await bucketOf(key, environment, action, r);
    // Each pair of consecutive windows shares a counter. No weighting or per-request rows.
    for (let i = 0; i < (r.coverAdjacent ? 2 : 1); i++) {
      const slot = start.getTime() + i * r.windowSeconds * 1000;
      statements.push(
        db
          .prepare(
            `INSERT INTO rate_limit_counters (bucket, window_start, dimension, count, cap, expires_at)
             VALUES (?, ?, ?, 1, ?, ?)
             ON CONFLICT (bucket, window_start) DO UPDATE SET count = rate_limit_counters.count + 1, cap = excluded.cap`,
          )
          .bind(bucket, iso(slot), r.dimension, r.cap, iso(slot + r.windowSeconds * 1000)),
      );
    }
  }
  return statements;
}

export async function reserve(
  db: D1Database,
  key: CryptoKey,
  input: { environment: string; action: string; reservations: Reservation[] },
  now: Date,
): Promise<ReserveResult> {
  validateScope(input);
  try {
    const statements = await reservationStatements(db, key, input, now);
    const results = await db.batch(statements);
    if (results.length !== statements.length || results.some(r => !r.success || r.meta.changes !== 1))
      return { admitted: false, reason: 'unavailable' };
    return { admitted: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    return { admitted: false, reason: /CHECK constraint failed: rate_limit_cap/.test(message) ? 'limited' : 'unavailable' };
  }
}
