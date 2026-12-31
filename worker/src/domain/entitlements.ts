/** Entitlement checks (pure, no side effects). File delivery (Phase 6) gates on this. */

export type EntitlementStatus = 'active' | 'suspended' | 'revoked';
export type EntitlementSource = 'tebex_purchase' | 'staff_grant' | 'free_claim';

export interface Entitlement {
  id: string;
  userId: string;
  productId: string;
  orderLineId: string | null;
  source: EntitlementSource;
  status: EntitlementStatus;
  grantedAt: string;
  revokedAt: string | null;
}

/** Returns true if this single entitlement row currently grants access. */
export function isActive(e: { status: EntitlementStatus }): boolean {
  return e.status === 'active';
}

/** Returns true if any of the user's entitlements for a product grants access. */
export function hasAccess(entitlements: ReadonlyArray<{ status: EntitlementStatus }>): boolean {
  return entitlements.some(isActive);
}
