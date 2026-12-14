# Phase 4A owner record | 14 December 2026

**Architecture approved. Owner amended OD-0 on 14 December 2026. The [browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) remains mandatory before Phase 4 hosted deployment and final security verification.** This record and the [correction plan](PHASE4_SECURITY_CORRECTION_PLAN.md) govern conflicting proposals in the original Claude and Antigravity research, independent recommendations, setup notes and parity targets. Preserve those sources for rationale. Only the owner can widen scope.

## Decisions in force

| ID | Owner decision | Boundary |
|---|---|---|
| OD-0 | Local 4B preparation authorized | Browser evidence deferred after two stalled MCP attempts. No retry or inferred pass. No installation, live configuration, accounts, keys, DNS, deployment or 4C |
| OD-1 | Custom strict TypeScript Hono on Workers, D1 identity and session authority, narrow provider adapters | Better Auth remains fallback subject to identical security tests and new review. One session authority. No package approval |
| OD-2 / D2 | Cloudflare Free for controlled development, incremental budget $0 | Supersedes Paid prerequisite. No capacity claim or spend. Disable flows exceeding measured limits |
| OD-3 | Passwordless first. Google and Discord authorization code plus secure email magic links intended initially | Enable individually only after safeguards and approval. No password UI, hash path, reset, persistent login or customer passkeys now |
| OD-4 | Accept [local benchmark](AUTH_LOCAL_BENCHMARK_REPORT.md) as local evidence only | No repeat, hosted benchmark, password authentication or CPU budget decision |
| OD-5 / D6 | Resend intended, proposed no-reply@dev-mail.fivemdepot.com | Future local capture first. Registration, DNS, keys and sender activation need separate permission |
| OD-10 / D7 | No legacy customer import at this stage. Reaffirmed 14 December 2026: no customer or credential import | Preserve future mapping review with provenance and fresh ownership proof. No inherited passwords, sessions, roles, trusted links, verification or email-based claims |
| OD-6 | **Approved 14 December 2026.** Customer idle 24 h / absolute 7 d. Staff idle 30 min / absolute 8 h. Persistent remember-me disabled initially | Enforced in `domain/identity-policy.ts` and D1 triggers. Owner confirmed restricted sessions at 15 min idle / 1 h absolute and a 24 h onboarding deadline |
| OD-11 | **Approved 14 December 2026.** Display names initially, no mandatory unique public username | No `username` column in 0004 |
| OD-14 | **Provisionally approved for development 14 December 2026.** Security events 180 days, administrator audit 2 years, ended sessions 30 days, spent authentication token metadata 7 days. Never persist raw authentication tokens. Minimise personal data | Final legal and privacy review required before production activation. Purge exists as a local function only, not scheduled. Seven days proposed for operations only when unreferenced. Retain live guards and audit dependencies pending reconciliation and hold policy |
| 4D | **Authorized 14 December 2026: Phase 4D local implementation only** | Registration, login, logout, logout-all, session inspection, passwordless mailbox proof, onboarding completion with versioned consent, mock providers, capture mail, mock Turnstile and atomic limits. Signup off by default and not mounted in the deployed Worker. No real providers, mail, Turnstile, passwords, import, bootstrap, live MFA, frontend, remote D1, deployment, commit or spend. **Implemented locally** ([report](PHASE4D_IMPLEMENTATION_REPORT.md)). Subsequent owner authorization covers [independent review](PHASE4D_INDEPENDENT_REVIEW.md), local corrections and develop-only synchronization after isolation checks. 4E remains HOLD |
| 4C | **Authorized 14 December 2026: Phase 4C local implementation only** | No endpoints, OAuth, mail, passwords, bootstrap, live MFA, dashboard, frontend, remote D1, deployment or spend. Password authentication remains deferred. Administrator MFA remains mandatory |

## Additional development decisions on 14 December 2026

- OD-13 approved for technical design. Use immutable Terms versions, explicit acceptance, separate Privacy Policy acknowledgement and versioned records for both. No final wording or legal approval.
- OD-15 approved in principle. Managed Turnstile and atomic application limits are mandatory. Review the exact thresholds, placement, retry and spending limits before activation. Keep signup off until verified. Budget remains $0. The [OD-15 table](PHASE4D_OD15_RECOMMENDATIONS.md) is a proposal only. No 10 or 5 minute cross-browser replacement approved.

## Owner gates still open

[Matrix](PHASE4_DECISION_MATRIX.md) selections below are direction only. Resolve before the earliest affected work. Mandatory staff MFA and independent review already apply.

| ID | Proposed direction | Formal owner decision due |
|---|---|---|
| OD-7 | Long passwords and blocklist only if revisited | Before any password design adoption or external checks, with fresh compute approval |
| OD-8 | Independent primary plus UV passkey, two independent authenticators and offline recovery codes | Before staff schema, enrollment, bootstrap or recovery in 4H |
| OD-9 | Additional Access on production admin paths | Design before staff workflows, explicit policy approval before cutover |
| OD-12 | Restricted deletion with proposed 14-day grace | Before lifecycle design and exposure, require executable purge |
| OD-13 | Final wording and D9 | Before real use |
| OD-14 | Final legal and privacy review of the provisional periods, legal holds and purge schedule | Before production activation of any identity collection |
| OD-15 | Exact Managed Turnstile placement, shared thresholds and spending limits | Before widget provisioning, limit configuration or signup |
| OD-16 | Escaped initials only | Before profile UI or media work |
| OD-17 | Unfamiliar login alerts and mandatory security notices | Before 4G or earlier notification work |
| OD-18 | Independent pre-host review and 4J audit | Before independent testing, separate final sign-off and spending approval |

## Milestone interpretation

[Master plan](MASTER_PLAN.md) section 7 names **Phase 4 Identity** without lettered subdivisions. Keep the [implementation plan](PHASE4_IMPLEMENTATION_PLAN.md) IDs. The first column of the [recommended sequence](PHASE4_FINAL_RECOMMENDATIONS.md) describes work packages only.

| Existing ID | Governing scope |
|---|---|
| 4A | Architecture and decisions. Browser gate moved under OD-0 |
| 4B | Local configuration preparation first. Hosted prerequisites separately authorized |
| 4C | Local D1 foundation and common guards. **Implemented locally 14 December 2026** ([database](PHASE4C_DATABASE_REPORT.md), [security](PHASE4C_SECURITY_FOUNDATION.md), [tests](PHASE4C_TEST_REPORT.md), [migration](PHASE4C_MIGRATION_VALIDATION.md)) |
| 4D | Registration, login, logout and abuse controls. Bring forward mailbox proof primitives before activation. **Implemented locally 14 December 2026** ([implementation](PHASE4D_IMPLEMENTATION_REPORT.md), [security](PHASE4D_AUTH_SECURITY_REPORT.md), [tests](PHASE4D_TEST_REPORT.md)); 4E on hold ([readiness](PHASE4E_READINESS_REPORT.md)) |
| 4E | Google and Discord (recommendation 4D OAuth portion) |
| 4F | Email, magic links, verification and recovery (recommendation 4D email and 4E recovery) |
| 4G | Sessions, profile and email change (recommendation 4F and part of 4E). Recommendation 4G optional passwords is deferred across 4D/F/G |
| 4H | Staff security and mandatory MFA |
| 4I | Frontend integration |
| 4J | Independent security audit and owner sign-off |

Each subsequent milestone requires its own release to proceed. Keep AUTH-1 through AUTH-11 open. Password portions of AUTH-1/5/10 and legacy AUTH-9 are deferred or excluded from current scope. Require explicit parity disposition before launch. No change to production HOLD, commercial gates or brand. FiveMDepot remains the marketplace and Kwelq the future company brand.
