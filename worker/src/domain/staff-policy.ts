import { z } from 'zod';

export const intentSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.enum(['authenticate', 'register', 'codes']) }),
  z.strictObject({ action: z.enum(['invite', 'grant', 'remove', 'suspend', 'ban', 'restore', 'hold', 'release']), target: z.uuid() }),
  z.strictObject({ action: z.literal('drop-key'), target: z.string().regex(/^[A-Za-z0-9_-]{1,1364}$/) }),
]);
export type Intent = z.infer<typeof intentSchema>;
const permissions = new Set(['invite', 'grant', 'remove', 'suspend', 'ban', 'restore', 'hold', 'release', 'register', 'codes', 'drop-key']);

export function mayPerform(state: string, role: string | null, action: string): boolean {
  if (state === 'enrollment') return role === null && action === 'register';
  if (role !== 'owner') return false;
  if (state === 'recovery') return action === 'register';
  if (state === 'mfa_pending') return action === 'authenticate' || action === 'recover';
  return state === 'active' && permissions.has(action);
}
