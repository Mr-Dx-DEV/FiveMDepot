# Phase 4 security correction plan | 14 December 2026

All eleven requirements remain open for hosted resolution. The [independent 4D matrix](PHASE4D_SECURITY_AUDIT.md) supersedes older status tables. R1-R2 are critical and R3-R8 high. Require dependent safeguards and negative tests before enabling any flow. The [original review](PHASE4_INDEPENDENT_REVIEW.md) preserves the rationale.

## Phase 4E independent review amendment

Review finding F1 (rebind login CSRF and identity adoption) is corrected locally by C1–C3 and migration 0009. See the [checkpoint](PHASE4E_CHECKPOINT.md#independent-review-and-corrections). This affects rows R1, R6 and R10. **No row is resolved.** Re-verification, hosted evidence and the 4J audit remain. **C4 is a mandatory 4I exit criterion:** every confirmation screen shows the masked target address, and any provider to be attached, before the POST, with attachment never preselected. Linking stays disabled until action-specific reauthentication (R5) is implemented and approved.

## Phase 4E local amendment

The [local correctness review](PHASE4E_CORRECTNESS_REVIEW.md), [remediation](PHASE4E_REMEDIATION_REPORT.md) and [final tests](PHASE4E_FINAL_TEST_REPORT.md) qualify the original implementation evidence below. **No row is resolved.** Independent audit, live providers, hosted D1 and browser evidence remain. R3 stays with 4H.

| Row | 4E local evidence | Still open |
|---|---|---|
| R1 | Pending signup selection uses browser and proof creation time, with no selection on ambiguity. Onboarding and consent remain required | Explicit intent, lost onboarding session, independent review |
| R2 | Compare-and-set claim and guarded completion with `oauth_operations` | Identity insert provenance, hosted D1 behavior, audit |
| R4 | OAuth signs in only active, verified owners at the current security version; linking needs `customer.link_identity` and fresh proof | Staff, MFA, passkeys (4H) |
| R5 | Mock providers and recent mailbox proof restriction. OAuth session age alone cannot authorize linking | Action-specific reauthentication, live providers, unlink and last-method protection |
| R6 | Rebind is POST-only, digest-only and single use; scanner GET never consumes | Frontend landing, real mail |
| R7 | Start: exact Origin and CSRF. Callback: bound protocol state; `no-store`, `no-referrer` and CSP on callback pages | Hosted headers |
| R8 | Local routine mail trial leaves one of five minute slots for recovery. Separate daily and monthly reserves remain | Owner review of minute allocation, edge admission, alerts, hosted limits |
| R9 | OAuth retention purge (not scheduled) | Approved retention, scheduling |
| R10 | `unknown` delivery without retry; lost seal classified as lost | Lost-response reconciliation |
| R11 | 401/403/404/419/422/202 contracts and fixed callback slugs | UI contract tests |

## Independent 4D amendment

Keep 0004-0006 unchanged and apply through 0007 before identity use. Require owner-bound activation and both consent records, atomic delivery reservations, explicit revocation success and current proof deadlines. Preserve live browser bindings through expiry. See [review](PHASE4D_INDEPENDENT_REVIEW.md), [test record](PHASE4D_FINAL_TEST_REPORT.md) and [mandatory recovery and budget gates](PHASE4D_OD15_RECOMMENDATIONS.md). Keep hosted signup and login disabled. 4E requires separate approval.

## Independent 4C amendment

The [security audit](PHASE4C_SECURITY_AUDIT.md) supersedes the original local evidence for current status. Apply 0004 and 0005 together before any identity use. Require a checked single-row mutation at each step, fresh server operation IDs and same-batch proof and rotation records. Reject unknown outcomes until reconciled. Preserve guards while referenced. Test deferred constraints and error recovery on authorized hosted D1 before exposure. OD-13 covers technical consent only. OD-15 requires reviewed atomic budgets and Managed Turnstile. Signup remains off.

## Authority and UI

Access remains an ingress check. The application rechecks current D1 session digest, idle and absolute expiry, user status, authorization version, revocation and role on each protected request and within sensitive writes. No stale replica or cache acceptance. Rotate random 256-bit opaque tokens at every privilege transition. Use host-only __Host- cookies with Secure, HttpOnly, Path=/ and SameSite=Lax. Revoke immediately on logout, ban, role or factor change, recovery and email change as applicable. Test old cookies across tabs and simultaneous writes.

GET /api/v2/auth/session supplies minimal server state, allowed actions, available methods, deadlines and CSRF. Anonymous state reveals no account existence. Onboarding permits only bound proof, consent and completion. Staff enrollment permits only approved enrollment ceremonies. MFA pending permits only challenge or restricted recovery entry. Recovery permits only the approved recovery sequence. All restricted states permit cancellation/logout and state refresh. Deny everything else including profile, orders, linking and admin. Only verified active customers get customer access. Staff require a separate completed MFA session plus current permissions. No downgrade through customer routes.

Follow the [UI review](PHASE4_UIUX_ARCHITECTURE_REVIEW.md) for all 13 surfaces. Use one full-page journey, safe internal return destinations, server capability flags, escaped text, keyboard focus and announced errors. Hide unavailable methods and unsupported lifecycle controls. Refresh state on redirects, rotation and tab resume. Keep proofs out of storage. Require responsive, theme, keyboard, screen-reader and disabled-state tests before 4I exit.

## Required implementation and acceptance evidence

| Finding / first gate | Required correction | Tests required for closure |
|---|---|---|
| R1 critical / 4C-D | Short-lived signup intent only. Prove mailbox locally before activation, then collect fresh profile and versioned consent from the claimant. Bind intended provider only with current proof. Never adopt prior credentials or overwrite an account | Attacker pre-signup, parallel claims, missing verification, changed terms and existing address leave no inherited method, consent or session |
| R2 critical / 4C | Use bound prepared statements and one atomic [D1 batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) per transition. Zero changed rows can still mean SQL success. Abort on failed precondition or bind every effect to this unique winning operation, including audit, revokes and grants. Issue cookie only after confirmed commit | Race two consumers, inject zero-row guard and late audit failure. Exactly one grant and success audit on a race, no partial state or cookie on failure |
| R3 high / 4C design, 4H | Operator-only bootstrap for exact environment and verified internal ID after independent enrollment. Atomically require no prior grants and unused irreversible marker, mark used, grant, revoke and audit. Count distinct eligible owners after every demotion, ban, deletion or factor loss. Freeze sole-owner loss for separately authorized, audited atomic recovery transfer | Race bootstrap and owner changes, test one owner with two roles, removal and rerun, failed transfer. Never reopen bootstrap or allow self-promotion |
| R4 high / 4C, 4H | Enforce restricted states above for every method. Require independent primary proof, mandatory admin MFA and fresh action-bound step-up. For passkeys verify single-use challenge, exact origin and RP, type, signature, ownership, presence and user verification. Recovery never grants staff directly | Deny wrong state/role, email-only fallback, reused challenge, wrong RP, missing UV, stolen code, expired step-up and revoked session. Rehearse independent recovery under OD-8 |
| R5 high / 4D-E | POST starts with CSRF. Bind one-use expiring state to browser, purpose, session, issuer, exact callback and S256 [PKCE](https://datatracker.ietf.org/doc/html/rfc9700). Validate Google signature, issuer, audience, authorized party, times, nonce and sub. Check Discord issuer before exchange and current-user string ID. Discard provider tokens. Key by provider and subject. Never auto-link by email. Require explicit link, verified mailbox and fresh existing-method proof, including fresh bound email proof for magic-only users | Reject swapped browser, wrong issuer, missing claims, duplicate parameters, replay, stale proof, email collision, cross-account link and concurrent last-method unlink |
| R6 high / 4D-F | Hash scoped expiring single-use email secrets, supersede old intents. Bind login to initiating browser. Fragment landing strips secret immediately, no third parties or tracking. GET/HEAD never consume. Require deliberate confirmation POST. Restart safely after Access interruption | Scanner visits, wrong browser, expired, superseded and double submits. Use synthetic markers to check history, logs and referrers. Block exposure on leakage |
| R7 high / 4C | Require exact configured Origin and session-bound X-CSRF-Token on every unsafe request including anonymous writes. OAuth callback GET validates bound protocol state. Reject aliases, ambiguous input and untrusted Host. Enforce no-store, no-referrer and strict CSP on final identity responses | Missing/null/wrong origin, invalid header, rotated token, static bypass, redirect, error and middleware overwrite tests |
| R8 high / 4C-D | Atomically reserve shared per-source, target, action and global capacity before costly work. Bound bucket creation, daily/monthly mail and retries, preserve recovery capacity. Enforce zero paid overage. Fail closed on unavailable counters or required challenge. Turnstile supplements limits | Concurrent bursts, distributed targets, exhaustion, duplicate challenge, provider timeout and storage outage stay within cap without account lockout or existence leaks |
| R9 medium / 4C-G | Version consent, minimize records, restrict deletion immediately, enforce approved retention, holds and purge. Invalidate old credentials on restore | Stale consent, deletion/cancel races, hold expiry and isolated restore cannot reactivate sessions or spent proofs |
| R10 medium / 4D-I | Bind operation ID to actor, action and target. Reconcile unknown outcomes before retry. Require confirmation after reauth. No automatic write replay or mail failover | Double click, lost response, account switch and timeout produce no duplicate effects |
| R11 low / 4C-I | Use existing numeric code and error type. 419 csrf_failed for Origin/header failure, 403 for authorization or required proof, neutral 202 for private outcomes, empty 204 where specified. Refresh CSRF once without replay. Align README, binding notes and help when implementing | Contract tests on server and UI, verify deployment assumptions and measure performance before claims |

For closure attach reviewed revision, affected routes, passing positive and failure tests, race results and any required protected evidence per row. Independent review before real provider exposure and again at 4J must verify recovery, audit integrity, dependency risks, headers and capacity. Require zero open critical/high findings and resolution or explicit owner acceptance of residual medium risk. Existing catalogue tests cannot close these rows.
