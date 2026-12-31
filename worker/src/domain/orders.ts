/** Order state machine (pure, no side effects). PHASE5_COMMERCE_ARCHITECTURE §6. */

export type OrderStatus = 'paid' | 'refunded' | 'disputed' | 'charged_back' | 'declined' | 'review';

/** What verified Tebex evidence says happened. `valid`: every check against the checkout passed. */
export type PaymentEvidence =
  /** `first`: no completion is recorded yet, so an order under review waits only for this one. */
  | { kind: 'completed'; valid: boolean; first: boolean }
  | { kind: 'declined' }
  /** `clear`: the amount is the recorded one. Tebex documents no partial refund, so any other needs a person. */
  | { kind: 'refunded'; clear: boolean }
  | { kind: 'dispute_opened' }
  /** `settled`: a valid completion was recorded for this order and no refund is unclear, so there is access to restore. */
  | { kind: 'dispute_won'; settled: boolean }
  | { kind: 'dispute_lost' };

const TRANSITIONS: Record<OrderStatus, ReadonlyArray<OrderStatus>> = {
  paid:         ['refunded', 'disputed', 'charged_back', 'review'],
  disputed:     ['refunded', 'charged_back', 'paid', 'review'],
  review:       ['paid', 'declined', 'refunded', 'disputed', 'charged_back'],
  // A later payment.completed can settle an order that was first declined.
  declined:     ['paid', 'review', 'refunded', 'disputed', 'charged_back'],
  // Terminal.
  refunded:     [],
  charged_back: [],
};

/** Returns true if the order status transition is permitted. */
export function isValidTransition(from: OrderStatus, to: OrderStatus): boolean {
  return (TRANSITIONS[from] ?? []).includes(to);
}

export function isTerminal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

/**
 * The status after this evidence, or null when the order keeps its status. `from` is null for a
 * transaction not seen before: events arrive in any order, so a refund or dispute that comes first
 * creates the order in that state and a late completion cannot grant access.
 */
export function nextStatus(from: OrderStatus | null, evidence: PaymentEvidence): OrderStatus | null {
  const target = ((): OrderStatus | null => {
    switch (evidence.kind) {
      case 'completed':
        if (from === null || from === 'declined') return evidence.valid ? 'paid' : 'review';
        return from === 'review' && evidence.first && evidence.valid ? 'paid' : null;
      case 'declined':
        return from === null ? 'declined' : null;
      case 'refunded':
        return evidence.clear ? 'refunded' : from === 'disputed' ? null : 'review';
      case 'dispute_opened':
        return 'disputed';
      case 'dispute_won':
        if (from === null) return 'review';
        return from === 'disputed' ? (evidence.settled ? 'paid' : 'review') : null;
      case 'dispute_lost':
        return 'charged_back';
    }
  })();
  if (target === null || from === null) return target;
  return isValidTransition(from, target) ? target : null;
}

/**
 * Returns true if a customer refund request may be submitted for this order.
 * Only paid orders are eligible; disputed/charged-back are handled outside the site.
 */
export function isRefundRequestEligible(order: { status: OrderStatus }): boolean {
  return order.status === 'paid';
}

/** Entitlement disposition when an order moves to 'refunded'. */
export function entitlementStatusOnRefund(): 'revoked' {
  return 'revoked';
}
