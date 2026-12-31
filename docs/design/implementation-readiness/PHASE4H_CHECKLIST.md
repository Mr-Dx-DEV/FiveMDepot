# Phase 4H administrator security checklist

14 December 2026 · **Planning only. No dependency installed, no authentication change.**
Approved: OD-8 two independent user-verifying passkeys + ten single-use offline recovery codes; OD-9 Cloudflare Access
+ application MFA + RBAC on production admin paths. Older mentions of a TOTP backup are **superseded** by OD-8.
Requirements R3 and R4 in the [correction plan](../../project/PHASE4_SECURITY_CORRECTION_PLAN.md) stay binding.

## Entry gates

- [ ] 4G exit accepted
- [ ] SimpleWebAuthn exact version, provenance and advisory review, then installation approval (**OQ12**). Evidence and
      recommendation (exact `14.2.0` for server and browser) are in the [4G report](../../project/PHASE4G_IMPLEMENTATION_REPORT.md#phase-4h-consolidated-handoff-planning-only-nothing-installed).
- [ ] Enrollment, bootstrap and owner-recovery design approved (**OQ13**, **OQ14**)
- [ ] Role and permission list approved (**OQ15**)

## Schema (one forward migration, next free number)

- [ ] `user_roles`, `webauthn_credentials`, `webauthn_challenges` (single use, short expiry), `recovery_codes`
      (hashed), irreversible `bootstrap_marker`; drafts in [database design](../../project/AUTH_DATABASE_DESIGN.md)
- [ ] Replace `sessions_staff_disabled` **and add staff proof predicates in the same migration.**
      `sessions_require_claim` covers `kind = 'customer'` only, so dropping the block alone leaves staff session
      inserts unguarded.
- [ ] Extend proof, operation and rotation paths for staff (`auth_operations.kind` allows four kinds today)
- [ ] Make the admin audit trail append-only: `activity_log` has no update or delete guard today
- [ ] Fresh, populated and replayed upgrade; rollback copy

## Role-based access control

- [ ] Pure role→permission map in `domain/`, unit tested; deny by default
- [ ] `requireStaffSession`, `requirePermission`, roles re-read from D1 on every request and inside sensitive writes
- [ ] Role grant or removal bumps `security_version`; no self-promotion; no customer-route downgrade path
- [ ] Count distinct eligible owners after every demotion, ban, deletion or factor loss; refuse to reach zero

## Mandatory MFA and step-up

- [ ] Independent primary sign-in → `mfa_pending` (15 min / 1 h) → passkey → new `active` staff session (30 min / 8 h)
- [ ] Verify challenge, exact origin, RP ID, type, signature, credential ownership, presence **and user verification**
- [ ] Action-bound step-up within 5 minutes for role, status, factor and recovery changes
- [ ] No email-only, recovery-code-only or Access-only path to staff authority

## Passkey enrollment

- [ ] RP ID and origin frozen per environment before first enrollment (never `workers.dev` or a shared parent)
- [ ] `enrollment` session permits only the ceremony; two distinct credentials required before any permission
- [ ] "Independent" means separate authenticators (for example phone and Windows Hello, or a hardware key);
      two synced copies of one passkey do not count (**OQ16**)
- [ ] Removing a credential needs step-up and is refused if fewer than two would remain, unless recovering
- [ ] Local tests use a virtual authenticator

## Recovery codes

- [ ] Ten random codes, shown once, stored as keyed hashes; regeneration invalidates the old batch
- [ ] Single use by compare-and-set; rate limited; every use alerts all owners
- [ ] A code grants only the restricted `recovery` state (re-enroll factors), never staff access

## Administrator onboarding

- [ ] Operator-only bootstrap after independent enrollment: exact environment, verified internal user id, atomic
      "no grants exist and marker unused", mark used, grant, revoke sessions, audit; rerun is a no-op; no HTTP route
- [ ] Later staff are invited by an owner with step-up; role is granted only after their enrollment completes
- [ ] Offboarding removes roles, credentials and codes and revokes sessions in one batch

## Audit logging

- [ ] One `activity_log` row per admin write in the same `db.batch()`: actor, action, target, operation id, result,
      `ip_hash` (salted), never tokens, codes, addresses or bodies
- [ ] Denied and failed privileged attempts recorded as security events
- [ ] Retention at least two years (development policy); legal review before real data
- [ ] `staff-security` notices are mandatory

## Owner recovery

- [ ] One credential lost: sign in with the other, enroll a replacement
- [ ] Both lost: recovery code → `recovery` state → re-enroll two passkeys, new codes, all sessions revoked
- [ ] All factors and codes lost: offline, operator-only, audited, one-off recovery transfer through the Cloudflare
      account; never reopens bootstrap; needs its own reviewed runbook (**OQ14**)
- [ ] Sole-owner loss freezes role changes
- [ ] Rehearse all three paths locally before cutover

## Cloudflare Access (cutover only)

- [ ] Exact admin paths and aliases; verify the Access JWT (issuer, audience, signature, expiry) in the Worker
- [ ] Application checks remain complete without Access; seat and plan entitlement confirmed at $0 (**OQ17**)

## Exit tests

Customer cannot reach staff routes · staff without MFA gets no staff session · wrong RP, reused challenge and missing
user verification fail · step-up expiry · recovery code single use and no direct access · counter regression handled ·
last-owner removal refused · second bootstrap no-op · role change revokes and notifies · direct SQL staff-session and
role inserts without proof are refused.
