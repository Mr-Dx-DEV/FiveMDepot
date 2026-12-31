import { z } from 'zod';

const UUID = '[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}';
/** Product and Tebex package identifiers (0003, 0020). */
const ID = '[A-Za-z0-9_-]{1,64}';

/**
 * Commerce changes that need their own passkey proof, and the one target each proof is good for.
 * The target names the decision as well as the record, so a proof for "deny" cannot approve.
 * Keep the keys equal to the list of staff_context_session in migration 0030. Nothing here refunds an order,
 * charges it back, names its buyer by opinion or gives access without a purchase.
 */
export const COMMERCE_TARGETS = {
  'order.status': new RegExp(`^${UUID}:paid$`),
  /** The order whose access is paused. */
  'order.pause': new RegExp(`^${UUID}$`),
  'order.reconcile': /^[A-Za-z0-9_-]{1,100}$/,
  'refund.decide': new RegExp(`^${UUID}:(?:approved|denied)$`),
  'entitlement.revoke': new RegExp(`^${UUID}$`),
  /** Product and package. Nothing after the colon removes the mapping. */
  'package.map': new RegExp(`^${ID}:(?:${ID})?$`),
  'package.sync': /^all$/,
  'rights.verify': new RegExp(`^${ID}:(?:own_work|commissioned|licensed):(?:tebex|site_file)$`),
  'product.status': new RegExp(`^${ID}:(?:published|draft)$`),
  'file.publish': new RegExp(`^${ID}:[0-9a-f]{64}$`),
  'file.withdraw': new RegExp(`^${UUID}$`),
  'issue.resolve': new RegExp(`^${UUID}$`),
  /** Case and the account that proved the purchase. */
  'case.link': new RegExp(`^${UUID}:${UUID}$`),
  'case.settle': new RegExp(`^${UUID}:(?:released|closed)$`),
  /** Comparison and the fingerprint of its report. */
  'recovery.open': new RegExp(`^${UUID}:[0-9a-f]{64}$`),
} as const;
export type StaffAction = keyof typeof COMMERCE_TARGETS;

const commerceIntent = <A extends StaffAction>(action: A) =>
  z.strictObject({ action: z.literal(action), target: z.string().max(200).regex(COMMERCE_TARGETS[action]) });

export const intentSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['authenticate', 'register', 'codes']) }),
  z.strictObject({ action: z.enum(['invite', 'grant', 'remove', 'suspend', 'ban', 'restore', 'hold', 'release']), target: z.uuid() }),
  z.strictObject({ action: z.literal('drop-key'), target: z.string().regex(/^[A-Za-z0-9_-]{1,1364}$/) }),
  commerceIntent('order.status'), commerceIntent('order.pause'), commerceIntent('order.reconcile'), commerceIntent('refund.decide'),
  commerceIntent('entitlement.revoke'), commerceIntent('case.link'), commerceIntent('case.settle'), commerceIntent('recovery.open'),
  commerceIntent('package.map'), commerceIntent('package.sync'),
  commerceIntent('rights.verify'), commerceIntent('product.status'), commerceIntent('file.publish'), commerceIntent('file.withdraw'),
  commerceIntent('issue.resolve'),
]);
export type Intent = z.infer<typeof intentSchema>;

export const isCommerceIntent = (intent: Intent): intent is Extract<Intent, { action: StaffAction }> =>
  Object.hasOwn(COMMERCE_TARGETS, intent.action);

const permissions = new Set<string>(['invite', 'grant', 'remove', 'suspend', 'ban', 'restore', 'hold', 'release', 'register', 'codes', 'drop-key',
  ...Object.keys(COMMERCE_TARGETS)]);

export function mayPerform(state: string, role: string | null, action: string): boolean {
  if (state === 'enrollment') return role === null && action === 'register';
  if (role !== 'owner') return false;
  if (state === 'recovery') return action === 'register';
  if (state === 'mfa_pending') return action === 'authenticate' || action === 'recover';
  return state === 'active' && permissions.has(action);
}
