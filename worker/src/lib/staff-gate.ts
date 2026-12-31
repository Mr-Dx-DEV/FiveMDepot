/**
 * The one entrance for privileged requests: exact origin, the Cloudflare Access assertion, then the
 * staff session of this browser. The staff session endpoint and the commerce staff routes both use it.
 *
 * Every refusal is audited, up to a limit (H-3 in HOSTED_AUTH_ACCEPTANCE.md). Without one, refused
 * requests could use up the daily D1 writes and stop sign-in for everybody. At the limit nothing is
 * written and the answer is 429. The last row written before that carries `limited: true`, so the
 * audit shows that later refusals in that window were not recorded one by one.
 */
import { hmacHex } from './identity-crypto';
import { remaining, reservationStatements, sourceSubject, type Reservation } from './rate-limit';
import { securityEventStatement } from './security-events';
import { BINDING_COOKIE, readIdentityCookie, SESSION_COOKIE } from './session-cookie';
import { verifyStaffAccess, type StaffAccessPolicy } from './staff-access';
import { staffSession, type StaffService } from './staff-store';
import { relyingParty } from './staff-webauthn';

/** A fixed key policy in tests, the refreshable verifier (lib/access-keys.ts) when hosted. */
export type StaffIngress = StaffAccessPolicy | ((request: Request, nowMs: number) => Promise<boolean>);
export interface StaffGate extends StaffService {
  access: StaffIngress;
  environment: 'development' | 'preview';
}
export type StaffSession = Awaited<ReturnType<typeof staffSession>>;

const TEN_MINUTES = 600;
const HOUR = 3600;
/** Audited refusals per network or staff account, and all together. Each one writes about ten rows. */
export const DENIAL_LIMITS = { subject: 20, all: 60 } as const;

export const requestIp = (request: Request) => request.headers.get('cf-connecting-ip') || 'unknown';

/** Throws unless this is a same-origin request through Access from a browser with a staff session. */
export async function openStaffSession(gate: StaffGate, request: Request): Promise<StaffSession> {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  const passed = (gate.environment === 'development' || gate.environment === 'preview')
    && url.origin === relyingParty(gate.rp ?? gate.loopback).expectedOrigin
    && (origin === null || origin === url.origin) && (site === null || site === 'same-origin')
    && await (typeof gate.access === 'function' ? gate.access(request, gate.clock().getTime())
      : verifyStaffAccess(request, gate.access, gate.clock().getTime()));
  if (!passed) throw new Error('staff_denied');
  const cookies = request.headers.get('cookie');
  return staffSession(gate, readIdentityCookie(cookies, SESSION_COOKIE) ?? '', readIdentityCookie(cookies, BINDING_COOKIE) ?? '', requestIp(request));
}

/** Origin header and CSRF token of this staff session. Both are required on every write. */
export function staffWriteAllowed(request: Request, session: StaffSession): boolean {
  const supplied = request.headers.get('x-csrf-token') ?? '';
  return request.headers.get('origin') === new URL(request.url).origin && sameText(supplied, session.csrf);
}

function sameText(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < right.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

/**
 * Unknown callers and staff members are counted apart, so a flood from outside can neither hide a
 * staff member's refusals nor block a staff member.
 */
function scope(gate: StaffGate, request: Request, actor: string | null): { environment: string; action: string; reservations: Reservation[] } {
  const subject = actor ?? sourceSubject(request.headers.get('cf-connecting-ip')) ?? 'unknown';
  return {
    environment: gate.environment,
    action: actor ? 'staff.denied_member' : 'staff.denied_unknown',
    reservations: [
      { dimension: actor ? 'account' : 'source', subject, windowSeconds: TEN_MINUTES, cap: DENIAL_LIMITS.subject },
      { dimension: 'action', subject: 'all', windowSeconds: HOUR, cap: DENIAL_LIMITS.all },
    ],
  };
}

/** False once this caller has used up its audited refusals. Commands are refused then, unseen. */
export async function denialsLeft(gate: StaffGate, request: Request, actor: string | null): Promise<boolean> {
  return await remaining(gate.db, gate.keys.rateLimit, scope(gate, request, actor), gate.clock()) > 0;
}

export type DenialResult = 'recorded' | 'limited' | 'unavailable';

/** Audits one refusal, or reports that the limit was reached or that the audit could not be stored. */
export async function recordDenial(
  gate: StaffGate, request: Request, denial: { actor: string | null; action: string; target: string | null },
): Promise<DenialResult> {
  const { db, keys } = gate;
  const now = gate.clock();
  const limits = scope(gate, request, denial.actor);
  try {
    const left = await remaining(db, keys.rateLimit, limits, now);
    if (left <= 0) return 'limited';
    const id = crypto.randomUUID();
    const details = { operation: id, result: 'denied', ...(left === 1 ? { limited: true } : {}) };
    await db.batch([
      ...await reservationStatements(db, keys.rateLimit, limits, now),
      db.prepare(`INSERT INTO activity_log(id,user_id,actor_type,action,entity_type,entity_id,details,ip_hash,created_at)
        VALUES(?,?,'admin',?,'staff',?,?,?,?)`).bind(id, denial.actor, denial.action, denial.target, JSON.stringify(details),
        await hmacHex(keys.rateLimit, 'staff-ip/' + requestIp(request)), now.toISOString()),
      securityEventStatement(db, { event: 'staff.denied', outcome: 'blocked', userId: denial.actor, operationId: id }, now),
    ]);
    return 'recorded';
  } catch (error) {
    // Simultaneous refusals can pass the read above together. The counter still refuses the excess.
    return /rate_limit_cap/.test(String(error)) ? 'limited' : 'unavailable';
  }
}
