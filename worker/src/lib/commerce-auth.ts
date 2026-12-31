/**
 * Commerce session resolver: bridges the commerce routes with the identity layer.
 *
 * Lives in lib/ (not routes/) so it may import identity internals (session-store, session-cookie,
 * csrf), which identity-security.test.ts forbids in routes/ and app.ts.
 */
import type { Context } from 'hono';
import type { AppEnv } from '../app';
import type { StaffAction } from '../domain/staff-policy';
import { openDeletionRequest } from './account-store';
import { checkRequestOrigin, CSRF_HEADER, verifyCsrfToken } from './csrf';
import { ApiError, MESSAGES } from './errors';
import { readIdentityCookie, SESSION_COOKIE } from './session-cookie';
import { lookupSession } from './session-store';
import { denialsLeft, openStaffSession, recordDenial, staffWriteAllowed, type StaffGate, type StaffSession } from './staff-gate';
import { executionContext, type RuntimeResolver } from '../identity/routes';
import type { IdentityRuntime, IdentityRuntimeFactory } from '../identity/runtime';

export type { StaffAction };

/** Uses up one confirmation. The statements go first in the batch of the change they confirm. */
export interface StaffConfirmation {
  operation: string;
  statements: D1PreparedStatement[];
}

export interface CommerceSessionContext {
  userId: string;
  kind: 'customer' | 'staff';
  /** Only an owner may use the staff routes (OD-8). */
  role?: 'owner';
  /** True when the account asked to be deleted. It keeps read access but cannot buy. */
  closing?: boolean;
  /** When this person last proved who they are. A claim to an order needs a recent one. */
  proofAt?: string;
  /** Exact site Origin and the CSRF token of this session, in every environment. Absent means refused. */
  verifyWrite?: (request: Request) => Promise<boolean>;
  /**
   * A fresh passkey confirmation of exactly this action and target, or null. Absent means refused.
   * The staff page gets one from /api/v2/admin/session (lib/staff-store.ts).
   */
  confirmStaffAction?: (request: Request, action: StaffAction, target: string) => Promise<StaffConfirmation | null>;
}

/** Injected into commerce routes; resolves the request to a minimal context, null when signed out. */
export type CommerceSessionResolver = (c: Context<AppEnv>) => Promise<CommerceSessionContext | null>;

/** Where staff requests come in. Null: this environment has no staff access, so every one is refused. */
export type StaffGateResolver = (c: Context<AppEnv>, rt: IdentityRuntime) => Omit<StaffGate, 'db' | 'keys' | 'clock'> | null;

export const isStaffPath = (path: string) => path.startsWith('/api/v2/admin/');

/**
 * Creates a session resolver backed by the identity runtime. A customer session never opens a staff
 * path and a staff session never opens a customer path.
 * Returns null if the runtime is not available in the current environment.
 */
export function createCommerceSessionResolver(
  factory: IdentityRuntimeFactory, resolve: RuntimeResolver, staffGate: StaffGateResolver = () => null,
): CommerceSessionResolver {
  return async (c) => {
    const rt = await resolve(factory, c.env, c.get('config'), executionContext(c));
    if (!rt) return null;
    if (isStaffPath(c.req.path)) {
      const gate = staffGate(c, rt);
      if (!gate) throw forbidden();
      return staffContext(c, { ...gate, db: rt.db, keys: rt.keys, clock: rt.clock });
    }
    const token = readIdentityCookie(c.req.header('cookie') ?? '', SESSION_COOKIE);
    if (!token) return null;
    const session = await lookupSession(rt.db, token, rt.clock());
    if (!session || session.state !== 'active' || session.kind !== 'customer') return null;
    return {
      userId: session.userId,
      kind: 'customer',
      proofAt: session.proofAt,
      closing: (await openDeletionRequest(rt.db, session.userId)) !== null,
      verifyWrite: async (request) =>
        checkRequestOrigin(request, rt.origin) === null
        && verifyCsrfToken(rt.keys.csrf, 'session:' + session.sessionId, request.headers.get(CSRF_HEADER)),
    };
  };
}

const forbidden = () => new ApiError(403, 'forbidden', 'Staff access required');
const tooMany = () => new ApiError(429, 'rate_limited', 'Too many refused requests. Please wait.');

async function staffContext(c: Context<AppEnv>, gate: StaffGate): Promise<CommerceSessionContext> {
  const request = c.req.raw;
  let session: StaffSession | null = null;
  async function refused(action: string, target: string | null) {
    const audit = await recordDenial(gate, request, { actor: session?.actor.uid ?? null, action, target });
    if (audit === 'unavailable') throw new ApiError(503, 'service_unavailable', MESSAGES.unavailable);
    if (audit === 'limited') throw tooMany();
  }
  try {
    session = await openStaffSession(gate, request);
  } catch { /* refused below, with its audit row */ }
  if (!session || session.actor.kind !== 'staff' || session.actor.state !== 'active' || session.actor.role !== 'owner') {
    await refused('commerce.access', null);
    throw forbidden();
  }
  const open = session;
  const { uid } = open.actor;
  if (request.method !== 'GET' && !await denialsLeft(gate, request, uid)) throw tooMany();
  return {
    userId: uid,
    kind: 'staff',
    role: 'owner',
    async verifyWrite(write) {
      if (staffWriteAllowed(write, open)) return true;
      await refused('commerce.write', null);
      return false;
    },
    async confirmStaffAction(_request, action, target) {
      const confirmation = await open.confirm(action, target);
      if (!confirmation) await refused(action, target);
      return confirmation;
    },
  };
}
