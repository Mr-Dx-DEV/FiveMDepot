import { expect } from 'vitest';
import { deliveryStatement, recordDelivery, type DeliveryState } from '../../../src/lib/mail-delivery';
import { at, db, T0 } from './identity-fixtures';

export const STATES: DeliveryState[] = ['held', 'pending', 'accepted', 'rejected', 'suppressed', 'delayed', 'unknown'];

/** A row brought to `state` through allowed transitions only. */
export async function rowIn(state: DeliveryState): Promise<string> {
  const id = crypto.randomUUID();
  const first = state === 'held' ? 'held' : 'pending';
  await deliveryStatement(db, { id, template: 'magic-link', mailClass: 'critical', userId: crypto.randomUUID(), state: first }, T0).run();
  if (state !== 'held' && state !== 'pending') expect(await recordDelivery(db, id, state, at(1))).toBe(true);
  return id;
}
