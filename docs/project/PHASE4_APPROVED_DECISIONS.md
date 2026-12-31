# Phase 4A owner record | 14 December 2026

**Architecture approved. Owner amended OD-0 on 14 December 2026. The [browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) remains mandatory before Phase 4 hosted deployment and final security verification.** This record and the [correction plan](PHASE4_SECURITY_CORRECTION_PLAN.md) govern conflicting proposals in the original Claude and Antigravity research, independent recommendations, setup notes and parity targets. Preserve those sources for rationale. Only the owner can widen scope.

## Phase 4H owner decisions

15 December 2026. OQ13 to OQ17 approved for isolated development after 4G publication and green CI. Launch with the owner role only, mandatory MFA, two independent passkeys (at most one synced), ten single-use codes, restricted enrollment, offline first-owner bootstrap and audited offline recovery. Protect the last eligible owner. Require Access across all administrative paths and aliases at cutover alongside application MFA and authorization.

OQ12 conditionally approves only `@simplewebauthn/server@14.2.0` and `@simplewebauthn/browser@14.2.0`. Verify compatibility, MIT terms, integrity, provenance and advisories before installation in the implementation session. No review-time install or hosted authority. The earlier failure on `2409bb7` is superseded by [green push and PR checks](PHASE4G_WINDOWS_CI_FIX.md#closure-review--15-december-2026) on `ed279a3`. **OQ12 cleared for these exact versions in the isolated implementation session.** No 4H implementation or installation during review.

**Implementation record, 15 December 2026.** Both exact 14.2.0 pins installed locally under the subsequent implementation authorization. The [4H candidate](PHASE4H_IMPLEMENTATION_REPORT.md) records verification and the synthetic-only scope. No changes to owner decisions. Physical authenticator verification, operator approval, real Access policy and hosted use remain separate gates.

### OQ12 evidence | 15 December 2026

Both npm archives include MIT licences. npm signature and Sigstore publish and SLSA provenance verification passed using npm's bundled pacote and TUF keys. Both upstream workflows identify [the same source revision](https://github.com/MasterKale/SimpleWebAuthn/commit/b1aa6ebe43917a012887de021b3488cf5af8fdf4). Registry integrity values matched downloaded bytes.

| Exact package | SHA-512 SRI |
| --- | --- |
| [server 14.2.0](https://registry.npmjs.org/@simplewebauthn%2fserver/14.2.0) | `sha512-PxdSgEtVECr8UVuPMuH5h8dfbywrd8uw+daU/q8mx/Aoxr2dLmd/PIIuXmf9t4gKBKlDn6hX4DfsBTsVF03AjQ==` |
| [browser 14.2.0](https://registry.npmjs.org/@simplewebauthn%2fbrowser/14.2.0) | `sha512-NQlI3PqGBCJ6HN/VdEltGWr4fqPawbDftgULgMJKd9H84rcJ/I7u11zXjCz7hBHf3/RlhOhXIeuPJo7jbJhu7w==` |

In-memory npm resolution against the project lock proposed 25 additional paths, zero removals and no new install scripts. Browser adds no dependencies. Server has ten direct dependencies. The 23 added transitive records include ASN.1, X.509, CBOR, base64, reflection and helper libraries. Retain MIT, Apache-2.0, BSD-3-Clause and 0BSD notices. SHA-512 checks passed for the additions and the shared locked tslib 2.9.1. npm bulk advisories returned HTTP 200 with no matches for the reviewed versions. Recheck at installation as ranges and advisories can change. Local evidence in the ignored review directory includes probe.log with the resolved versions.

Server requires Node >=22, satisfied by the project floor 22.19.0. Node 22.24.0 in-memory TypeScript 6.0.3 import checks and esbuild bundles passed for Hono 5.0.2 plus server under Worker settings and browser under DOM types. Local workerd with compatibility date 2026-12-08 and no nodejs_compat returned 200 for synthetic generation of both option sets. Verification exports loaded. This smoke test used virtual module resolution and no installation. Require actual locked Wrangler bundling, signed virtual-authenticator ceremonies, algorithm coverage, cancellation and recovery tests in 4H. Frontend shipping remains gated.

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
| 4D | **Authorized 14 December 2026: Phase 4D local implementation only** | Registration, login, logout, logout-all, session inspection, passwordless mailbox proof, onboarding completion with versioned consent, mock providers, capture mail, mock Turnstile and atomic limits. Signup off by default and not mounted in the deployed Worker. No real providers, mail, Turnstile, passwords, import, bootstrap, live MFA, frontend, remote D1, deployment, commit or spend. **Implemented locally** ([report](PHASE4D_IMPLEMENTATION_REPORT.md)). Subsequent owner authorization covers [independent review](PHASE4D_INDEPENDENT_REVIEW.md), local corrections and develop-only synchronization after isolation checks. See the subsequent local 4E authorization below. |
| 4C | **Authorized 14 December 2026: Phase 4C local implementation only** | No endpoints, OAuth, mail, passwords, bootstrap, live MFA, dashboard, frontend, remote D1, deployment or spend. Password authentication remains deferred. Administrator MFA remains mandatory |

## Additional development decisions on 14 December 2026

- OD-13 approved for technical design. Use immutable Terms versions, explicit acceptance, separate Privacy Policy acknowledgement and versioned records for both. No final wording or legal approval.
- OD-15 approved in principle. Managed Turnstile and atomic application limits are mandatory. Review the exact thresholds, placement, retry and spending limits before activation. Keep signup off until verified. Budget remains $0. The [OD-15 table](PHASE4D_OD15_RECOMMENDATIONS.md) was subsequently accepted for local development only. No 10 or 5 minute cross-browser replacement approved.

- Phase 4E local authorization (14 December 2026). Install exactly `oauth4webapi@3.8.9`. Accept the [OD-15 table](PHASE4D_OD15_RECOMMENDATIONS.md) as the local controlled-development policy only (encoded in `worker/src/identity/od15-policy.ts`, wired nowhere deployable): signup proof 30 min, login 15 min, same-browser resend at least 60 s, cross-browser replacement only after expiry, OAuth start 20/network/min, callback 30/network/min, combined mail 5/min, 80/day, 2,000/30 days, routine 60/day, 1,500/30 days, recovery reserve 20/day, 500/30 days, identity D1 trial 25,000 writes/day and 1,000,000 reads/day. Hosted configuration, signup and providers stay off. See the later provisional values below.

The later Phase 4E review brief provisionally accepts three recovery requests per address per day, 60 OAuth requests per minute and 300 per day, ten-minute transactions, thirty-minute pending identities and a maximum ten-minute age for genuine linking proof. These apply only to local and controlled trials subject to review. The [local trial](PHASE4E_REMEDIATION_REPORT.md) caps routine mail at four per minute. The owner approved that allocation for controlled development at the checkpoint below. No hosted threshold or activation is approved.

## Consolidated checkpoint decisions

14 December 2026 · Controlled development only. These decisions supersede conflicting proposals and earlier pending labels. Implementation, external access, publication and release each remain separately gated. Incremental budget **$0**. Password authentication remains deferred.

| Area | Owner decision |
|---|---|
| OD-15 mail | Routine 4/minute, 60/day and 1,500/30 days. Combined 5/minute, 80/day and 2,000/30 days. Preserve separate recovery reservations of 20/day and 500/30 days. Routine traffic leaves one minute slot available. The combined cap always applies. |
| Interrupted onboarding | Fresh verified mailbox ownership is mandatory for recovery. A surviving restricted session may continue its existing onboarding. No automatic merging, linking or transfer. |
| Linking | Require explicit intent and genuine reauthentication for that specific action. A recent session or general mailbox proof alone is insufficient. |
| Providers | Retain strict Google HTTPS issuer validation. Keep Discord disabled until confidential-client S256 PKCE compatibility is established. No downgrade. Both providers remain off. |
| OD-12 | Approve a 14-day account deletion grace period. Cancellation, holds and final purge still need design and verification. |
| OD-14 | Accept synthetic development retention of 180 days for security events, at least two years for administrator audit, 30 days for ended sessions and seven days for spent proof metadata. Keep the existing seven-day minimum for unreferenced operations and 24-hour OAuth reconciliation policy. Preserve referenced records. Final legal review remains required. |
| OD-16 | Generate initials locally for avatars. No external avatar service. |
| OD-17 | Customer login notifications default on with opt-out. Critical and staff notifications are mandatory regardless of preferences. Delivery remains disabled. |

See the [remaining 4E gates](PHASE4E_CHECKPOINT.md) and [4F brief](PHASE4F_READINESS_REPORT.md).

## Review package approvals

14 December 2026 · The owner approved the following from the [proposed matrix](PHASE4E_CHECKPOINT.md#proposed-owner-decisions). Every earlier decision is preserved. None of these authorizes implementation, installation, publication or 4F. Production HOLD.

| # | Owner decision |
|---|---|
| 1 | Recovery requires explicit provider selection and fresh verified mailbox ownership. No automatic account linking |
| 2 | Synthetic email templates for local development only |
| 3 | Login notifications use the routine mail allocation, never the recovery reserve |
| 4 | OD-12: 14-day deletion grace period. Cancellation requires authentication and reauthentication. Hold exceptions must be legally reviewed |
| 5 | OD-8: administrator MFA uses two independent passkeys and ten single-use recovery codes |
| 6 | OD-9: production administrator protection uses Cloudflare Access, application MFA and RBAC |
| 7 | SimpleWebAuthn is the preferred WebAuthn library. Exact-version verification and separate installation approval are still required |
| 8 | Forward-only migrations take the next free number when authorized. No future reservations. Never renumber or modify an applied migration |

The final recovery implementation boundary still depends on the independent reviewer's recommendation and owner acceptance.

**Later on 14 December 2026:** the owner approved the reviewer's [recommended recovery boundary](PHASE4E_CHECKPOINT.md#independent-review-and-corrections) for isolated local development and authorized corrections C1–C3 within 4E. C4 is a mandatory 4I acceptance requirement. Linking stays disabled until action-specific reauthentication is implemented and approved. This does not authorize 4F, a commit or publication.

## Batch A authorization on 14 December 2026

The owner accepted the independent Codex re-verification for isolated local engineering scope, subject to its documented limitations, approved Phase 4E local engineering acceptance, the recovery boundary and conditional deferrals, the local checkpoint and its publication to develop after renewed isolation checks, and local 4F followed by local 4G once 4F passes verification and independent acceptance. The checkpoint is `8611e30`; CI passed. No hosted authentication or production authority. E3 stays open, E4 disabled, C4 mandatory in 4I.

| ID | Decision in force |
|---|---|
| OQ1 | Expired never-activated onboarding may be restarted only after fresh mailbox verification, with its records handled safely. Never delete active accounts or transfer identities. |
| OQ2 | Delivery records use an additive migration. |
| OQ3 | Explicit resend after cooldowns; replaced proofs invalidated atomically; uncertain delivery never retried automatically. |
| OQ4 | Customer sign-in notices on with opt-out; staff and critical notices mandatory. |
| OQ5 | Same-browser masked-email confirmation. |
| OQ6 | Critical notices have priority capacity inside combined and routine budgets, never the recovery reserve. |
| OQ7 | Grouped 4F and 4G with an intermediate checkpoint. |
| OQ8 | 14-day restricted deletion grace, authenticated cancellation, legal hold. |
| OQ9–OQ11 | No device or country metadata; unlinking deferred; email-change activation disabled. |

The [current handoff](NEXT_PHASE_HANDOFF.md) summarizes the approved local boundaries.

## Phase 4F local mail limits

14 December 2026 · Owner approved for local use only, resolving the size of the OQ6 priority capacity.

| Category | Per minute | Per day | Per 30 days |
|---|---:|---:|---:|
| Ordinary | 3 | 50 | 1,250 |
| Critical | 1 | 10 | 250 |
| Routine aggregate | 4 | 60 | 1,500 |
| Recovery reserve | 1 | 20 | 500 |
| Combined | 5 | 80 | 2,000 |

Recovery also allows at most three sends per address per day. These are fixed windows.
No real mail or hosted limit is approved. Reliable scheduling of held notices is required before
real critical-notification delivery.

## Owner gates still open

[Matrix](PHASE4_DECISION_MATRIX.md) selections below are direction only. Resolve before the earliest affected work. Mandatory staff MFA and independent review already apply.

| ID | Proposed direction | Formal owner decision due |
|---|---|---|
| OD-7 | Long passwords and blocklist only if revisited | Before any password design adoption or external checks, with fresh compute approval |
| OD-8 | **Approved:** two independent passkeys and ten single-use recovery codes ([#5](#review-package-approvals)). See the 4H owner decisions above for design approval and conditional dependency gates | Before staff schema, enrollment, bootstrap or recovery in 4H |
| OD-9 | **Approved:** Access, application MFA and RBAC ([#6](#review-package-approvals)). Remaining: exact Access policy | Design before staff workflows, explicit policy approval before cutover |
| OD-13 | Final wording and D9 | Before real use |
| OD-14 | Final legal and privacy review of the provisional periods, legal holds and purge schedule | Before production activation of any identity collection |
| OD-15 | Exact Managed Turnstile placement, shared thresholds and spending limits | Before widget provisioning, limit configuration or signup |
| OD-18 | Independent pre-host review and 4J audit | Before independent testing, separate final sign-off and spending approval |

## Milestone interpretation

[Master plan](MASTER_PLAN.md) section 7 names **Phase 4 Identity** without lettered subdivisions. Keep the [implementation plan](PHASE4_IMPLEMENTATION_PLAN.md) IDs. The first column of the [recommended sequence](PHASE4_FINAL_RECOMMENDATIONS.md) describes work packages only.

| Existing ID | Governing scope |
|---|---|
| 4A | Architecture and decisions. Browser gate moved under OD-0 |
| 4B | Local configuration preparation first. Hosted prerequisites separately authorized |
| 4C | Local D1 foundation and common guards. **Implemented locally 14 December 2026** ([database](PHASE4C_DATABASE_REPORT.md), [security](PHASE4C_SECURITY_FOUNDATION.md), [tests](PHASE4C_TEST_REPORT.md), [migration](PHASE4C_MIGRATION_VALIDATION.md)) |
| 4D | Registration, login, logout and abuse controls. Bring forward mailbox proof primitives before activation. **Implemented locally 14 December 2026** ([implementation](PHASE4D_IMPLEMENTATION_REPORT.md), [security](PHASE4D_AUTH_SECURITY_REPORT.md), [tests](PHASE4D_TEST_REPORT.md)) with [historical 4E prerequisites](PHASE4E_READINESS_REPORT.md) |
| 4E | Google and Discord (recommendation 4D OAuth portion). [Local correctness review](PHASE4E_CORRECTNESS_REVIEW.md) complete. Accepted for isolated local engineering only |
| 4F | Email, magic links, verification and recovery (recommendation 4D email and 4E recovery) |
| 4G | Sessions, profile, email change, export and deletion lifecycle (recommendation 4F and part of 4E). Recommendation 4G optional passwords is deferred across 4D/F/G |
| 4H | Staff security and mandatory MFA |
| 4I | Frontend integration |
| 4J | Independent security audit and owner sign-off |

Each subsequent milestone requires its own release to proceed. Keep AUTH-1 through AUTH-11 open. Password portions of AUTH-1/5/10 and legacy AUTH-9 are deferred or excluded from current scope. Require explicit parity disposition before launch. No change to production HOLD, commercial gates or brand. FiveMDepot remains the marketplace and Kwelq the future company brand.

## 16 December 2026: review appointment and authorization gaps

The owner authorized independent review of `ee84978`, but not its publication, and proposed a fresh
Claude Opus session as reviewer subject to an eligibility check. The owner cannot conclusively
confirm every historical authorization for `0441166` and `ee84978`. Nothing in this repository is
retrospective approval. The full record is in [NEXT_PHASE_HANDOFF](NEXT_PHASE_HANDOFF.md).
