/** The checks and the one way to write that every staff commerce route shares. Owner only. */
import type { Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../app';
import type { CommerceSessionContext, CommerceSessionResolver, StaffAction, StaffConfirmation } from '../lib/commerce-auth';
import { untilClosed } from '../lib/commerce-restore';
import { isRace } from '../lib/commerce-store';
import { registered, type Decision, type Register } from '../lib/decision-register';
import { ApiError } from '../lib/errors';
import { requireWrite, signedIn } from './commerce-shared';

export const reason = z.string().trim().min(10).max(1000);
export const conflict = (message = 'This record changed. Reload it and try again.') => new ApiError(409, 'checkout_conflict', message);
export const refused = (message: string) => new ApiError(422, 'validation_failed', message);

interface StaffContext { db: D1Database; register: Register; session: CommerceSessionContext }

export function requireOwner(session: CommerceSessionContext): void {
  if (session.kind !== 'staff' || session.role !== 'owner') throw new ApiError(403, 'forbidden', 'Staff access required');
}

export function staffAccess(resolve: CommerceSessionResolver) {
  const open = signedIn(resolve);
  async function openStaff(c: Context<AppEnv>) {
    const context = await open(c);
    requireOwner(context.session);
    return context;
  }
  async function openWrite(c: Context<AppEnv>) {
    const context = await openStaff(c);
    await requireWrite(c, context.session);
    return context;
  }
  return { openStaff, openWrite };
}

/** The last check before a staff write, so an invalid request never uses up a confirmation. */
export async function confirmed(c: Context<AppEnv>, { session }: StaffContext, action: StaffAction, target: string): Promise<StaffConfirmation> {
  const confirmation = await session.confirmStaffAction?.(c.req.raw, action, target);
  if (!confirmation) throw new ApiError(403, 'reauthentication_required', 'Confirm this action with your security key');
  return confirmation;
}

/**
 * Registered first. Then receipt, confirmation, change and audit row in one transaction. Anything that
 * changed meanwhile is a conflict. True when the register holds the outcome; if not, the job adds it and
 * access that the decision opens waits for that.
 */
export async function commit(
  { db, register, session }: StaffContext, confirmation: StaffConfirmation,
  decision: Omit<Decision, 'operation' | 'actor' | 'action'> & { action: StaffAction }, changes: D1PreparedStatement[],
  audit: { action: string; entity: string; id: string; details: object; at?: string },
): Promise<boolean> {
  try {
    const { final } = await registered(db, register, { ...decision, operation: confirmation.operation, actor: session.userId }, (receipt, seq, at) =>
      untilClosed(db.batch([
        receipt,
        ...confirmation.statements,
        ...changes,
        db.prepare(`INSERT INTO activity_log (id, user_id, actor_type, action, entity_type, entity_id, details, created_at) VALUES (?, ?, 'admin', ?, ?, ?, ?, ?)`)
          .bind(crypto.randomUUID(), session.userId, audit.action, audit.entity, audit.id,
            JSON.stringify({ ...audit.details, confirmation: confirmation.operation, receipt: seq }), audit.at ?? at),
      ])));
    return final;
  } catch (error) {
    if (isRace(error)) throw conflict();
    throw error;
  }
}
