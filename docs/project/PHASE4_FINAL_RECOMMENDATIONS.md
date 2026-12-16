# FiveMDepot Phase 4 decision brief

14 December 2026 · Independent recommendation · **4B HOLD · Production HOLD**

Retain the Worker, Hono and D1. Approve a smaller passwordless architecture for **future** implementation only after resolving the [owner decisions](PHASE4_DECISION_MATRIX.md) and [readiness gates](PHASE4_READINESS_CHECKLIST.md). The synthetic Phase 3 milestone stands. The latest owner API health check is recorded as owner evidence. Authenticated browser verification remains incomplete. No plan purchase, provider setup, import, dependency, deployment or implementation is authorized by this report.

## Recommended system

1. Keep one application session authority and one durable internal customer ID. Own only policy, transaction state, session lifecycle and integration with D1. Use oauth4webapi for Google OIDC and Discord authorization code flows, SimpleWebAuthn for staff passkeys, runtime crypto for secure randomness and digest operations. Defer Oslo TOTP pending maintenance and recovery review. No hand-built protocol or primitive. Keep provider credentials ephemeral and account links explicit.
2. Require mailbox proof and versioned onboarding before activation, including OAuth signup. Start with provider sign-in. Add verified-customer magic links only after replay, login-CSRF, scanner, quota and recovery tests. Require an explicit policy for customers who use email as their sole method. Prefer an independent linked method for sensitive actions. Never use mail alone for staff elevation, factor reset or owner recovery. If mailbox trust is inadequate, disable email login and require another verified method.
3. Use digest-only opaque server sessions, primary authorization reads, scoped pre-auth and MFA continuations, CSRF and Origin on all mutations, Turnstile on public email forms, bounded atomic D1 admission and optional edge burst protection. Use Resend only after delivery approval. Keep local mail in capture mode. Require independent staff MFA, action-specific fresh proof, audit and an owner recovery exercise. Preserve whole-preview Access. At eventual cutover customer authentication must work without Access. Optional admin Access augments application authorization. Current production containment stays untouched.
4. **Custom versus Better Auth.** Prefer the narrow integration for these exact requirements. Better Auth has a real solo-developer advantage on standard flows. Digest-only session persistence, social MFA, scanner-safe links and atomic D1 authorization would still need substantial integration and regression tests. The [independent comparison and risk register](PHASE4_INDEPENDENT_REVIEW.md) define a fair reversal test. Claude's design needs changes, particularly pre-registration, last-owner and transaction safety. [Antigravity's UX](PHASE4_UIUX_ARCHITECTURE_REVIEW.md) needs explicit onboarding and recovery states and no automatic write replay.
5. **Passwords remain out of scope for implementation.** The [local experiment](AUTH_LOCAL_BENCHMARK_REPORT.md) shows no comfortable Free candidate. Local workerd accepted PBKDF2-SHA256 at 600,000 and had no native Argon2. A historical hosted cap remains a compatibility risk. Upgrading CPU does not establish support. Stay passwordless on Paid unless owner demand, independent review and a separately authorized hosted trial justify adding passwords. Keep D7 imports and legacy bcrypt verification out. Preserve Tebex-only sales and separate Phase 5 identity mapping. FiveMDepot remains the brand pending D9.

## Provider and infrastructure economics

Public documentation checked for this review. Prices in USD, 30-day steady-state estimates before tax. No private entitlement or usage checks. A public price does not guarantee account eligibility, delivery rate or runtime performance.

| Service | Verified terms and consequence |
|---|---|
| [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [limits](https://developers.cloudflare.com/workers/platform/limits/) | Free 100,000 dynamic requests/day, 10 ms CPU/HTTP request. Paid Standard minimum $5/account/month, 10M requests and 30M CPU ms included, then $0.30/M requests and $0.02/M CPU ms. Default Paid HTTP CPU 30 s, configurable up to 5 min. Both 128 MB per isolate. Ordinary static asset delivery outside Worker execution excluded |
| [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [limits](https://developers.cloudflare.com/d1/platform/limits/) | Free 5M rows read and 100k written/day, 5 GB total and 500 MB per DB. Paid 25B reads and 50M writes/month, then $0.001/M and $1/M respectively. 5 GB included, $0.75/GB-month above that, 10 GB per DB. 50/1,000 queries per invocation Free/Paid. Index writes and scanned rows count |
| [Resend quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits), [pricing](https://resend.com/pricing), [tier examples](https://resend.com/migrate/sendgrid), [overage](https://resend.com/changelog/pay-as-you-go-pricing) | Free 3,000/month, 100 per UTC day, three domains. Include inbound mail and each recipient in quota planning. Pro $20/50k or $35/100k, overage $0.90 per 1,000 when enabled. [API default](https://resend.com/docs/api-reference/rate-limit) 10 requests/s per team. Check current quota and approved overage before relying on it |
| [Cloudflare Email Sending](https://developers.cloudflare.com/email-service/), [prices](https://developers.cloudflare.com/email-service/platform/pricing/), [limits](https://developers.cloudflare.com/email-service/platform/limits/) | Beta. Free sends to verified destination addresses only. Paid arbitrary recipients subject to daily reputation quotas and zone limits, 3,000 included/month then $0.35/1,000. Verified destinations free on both. Evaluate as a separately approved alternative, no automatic dual sending |
| [Turnstile](https://developers.cloudflare.com/turnstile/plans/) and [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) | Free Turnstile up to 20 widgets, 10 hosts each, unlimited challenges. Binding is documented, approximate per location with 10/60 s periods. I could not substantiate an explicit current Free-plan entitlement from the binding and pricing pages. Check availability before relying on it. Distinct from WAF rule quotas. Budget no optional binding fee and require D1 enforcement regardless |
| [Observability](https://developers.cloudflare.com/observability/pricing/) | Shared allowance effective 1 December 2026. Free 0.5 GB ingestion/day with seven-day retention. Paid 50 GB ingestion and 10 GB-month storage included per cycle, excess $0.25/GB and $0.10/GB-month. Full sampling in current config merits measurement |

### Recalculated scenarios

**Assumptions, not telemetry.** Reuse [Claude's model](AUTH_COST_ANALYSIS.md) to isolate the change in sign-in strategy. Per MAU per month assume two sign-ins issuing two sessions, 300 dynamic requests including SSR, callbacks, session checks and API, 5 ms ordinary CPU/request, 20 scanned rows/request, 30 billed writes total including indexes and housekeeping, 5 decimal KB retained per active account, 1.5 recipient messages including verification, sign-in and alerts. One possible mix is one email login and one social login plus 0.5 other messages. Assume no other tenants, no incremental Google/Discord sign-in fee, no paid add-ons and no private account credits. These are optimistic assumptions for a growing history. Inactive users, anonymous catalogue traffic, abusive requests, token cleanup and failed logins can dominate.

| MAU | Monthly sessions | Dynamic requests | CPU ms passwordless | D1 reads / writes | Stored MB | Emails |
|---:|---:|---:|---:|---:|---:|---:|
| 100 | 200 | 30k | 150k | 600k / 3k | 0.5 | 150 |
| 1,000 | 2k | 300k | 1.5M | 6M / 30k | 5 | 1,500 |
| 10,000 | 20k | 3M | 15M | 60M / 300k | 50 | 15,000 |
| 50,000 | 100k | 15M | 75M | 300M / 1.5M | 250 | 75,000 |
| 100,000 | 200k | 30M | 150M | 600M / 3M | 500 | 150,000 |

Paid base calculation = 5 + 0.30 × excess request millions over 10 + 0.02 × excess CPU-ms millions over 30, each excess floored at zero. D1 marginal charge is zero at these modeled volumes. For observability assume 1 kB combined ingested per dynamic request and seven days retained, at most 30 GB ingestion and 7 GB-month steady state. Verify against actual billable usage.

| MAU | Workers Paid passwordless | Resend | Paid + Resend | Paid + Cloudflare mail | Free Workers + Resend | Claude password scenario Paid + Resend |
|---:|---:|---:|---:|---:|---|---:|
| 100 | $5.00 | $0 | **$5.00** | $5.00 | $0 conditional | $5.00 |
| 1,000 | $5.00 | $0 | **$5.00** | $5.00 | $0 conditional | $5.00 |
| 10,000 | $5.00 | $20 | **$25.00** | $9.20 | $20 at exact average ceiling, unsafe | $25.00 |
| 50,000 | $7.40 | $35 | **$42.40** | $32.60 | exceeds limits | $42.90 |
| 100,000 | $13.40 | $80 | **$93.40** | $64.85 | exceeds limits | $94.40 |

- The last column reproduces the prior estimate using two extra 250 ms hashes per MAU, equivalent to +500 CPU ms/MAU. It is a sensitivity calculation only. The $80 email figure assumes $35 plus 50 × $0.90 of approved overage. Cloudflare totals assume all modeled messages are billable outside the included allowance. Neither alternative assumes automatic failover.
- Daily averages per MAU are 10 requests, 200 reads, one write and 0.05 messages. At twice average, 1,000 MAU reaches the Free mail daily ceiling and 5,000 reaches the Worker request ceiling. At 10,000 MAU, 100k daily Worker requests leave no margin even at average. OAuth, WebAuthn and SSR still need per-route CPU measurements. Free is appropriate for controlled development only under current evidence.
- If all users instead need two email logins plus 0.5 other messages at 100k MAU, 250k messages imply $170 Resend on the same overage basis. At 3 kB logs/request with seven-day retention, 90 GB ingestion and 21 GB-month storage would add about $11.10. Six months of 10 security events/user/month at 0.5 kB each adds 3 GB at 100k MAU before indexes if excluded from the 5 kB estimate. The 500 MB Free database ceiling is already reached at baseline before catalogue data. Track actual D1 row metadata, peak day and retention. Reserve quotas for security mail, review usage at 70% and stop optional sends before limits. Reprice before any activation.

## Consolidated implementation order

The first column uses the requested work sequence. The second preserves [existing milestone IDs](PHASE4_IMPLEMENTATION_PLAN.md). “Part” splits work inside an existing milestone. It never implies that the full milestone passed.

| Requested work | Existing ID | Entry and exit evidence required |
|---|---|---|
| 4A final architecture | 4A | Owner records Phase 3 browser outcome, D2 revision, scope and design choices. Approve corrected state machine, lifecycle and threat model. Document remaining decisions and parity deferrals |
| 4B provider configuration | 4B | Start only on OD-0. Local mocks/capture first, pin review and origin/callback matrix. Isolated setup only with separate authorization. Exit local and hosted readiness separately |
| 4C foundation | 4C plus shared guards from 4D/4G | Approve revised 0004 design and session policy. Prove fresh install/upgrade, denial paths, CSRF, counters, current reads, rollback, logging and expiry locally before routing auth |
| 4D OAuth and passwordless | 4D common session/register/logout and abuse controls → 4E Google/Discord → 4F magic links | Use synthetic identities, require consent and contact proof before activation. Test issuer, nonce, PKCE, collision, unlink and one-use browser binding. Keep off until the following recovery work is ready |
| 4E verification and recovery | 4F plus 4D verification and 4G email change | Build mail capture and proof primitives before any dependent signup. Prove scanner safety, supersession, neutral responses, outage behavior and fresh reauth for every enabled method. Password reset remains conditional |
| 4F session and profile management | 4G | Verify current and all-session revoke, idle/absolute bounds, notification controls, restricted export and approved deletion lifecycle. No unsupported UI promises |
| 4G optional passwords | Deferred portions of 4D, 4F and 4G | Skip by default. Require OD-2/3/4/7, separately qualified adapter, hosted budget and approval before enablement. Test register, change, reset, dummy path, rehash, denial and revocation together. No delay to mandatory staff safety |
| 4H staff | 4H and proposed 0005 | Require approved OD-8 and Access design. Prove enrollment, MFA on every method, step-up, two-owner races, sole-owner recovery and audit rollback. No privileged routes before passing |
| 4I frontend | 4I | Use [UI contract](PHASE4_UIUX_ARCHITECTURE_REVIEW.md), asset tests and local responsive/accessibility checks. Complete protected provider/browser exercises only after preliminary independent review and deployment approval |
| 4J independent audit | 4J with pre-hosted review before first real provider use | Fresh reviewer, dependency check, restore drill, hosted positives and negatives, CPU and cost evidence, enforced identity CSP. Zero critical/high findings, medium findings resolved or explicitly accepted. Owner signs off separately |

Each slice requires approved scope, local typecheck, lint, build and tests, tracked evidence and a stop at the agreed boundary. Do not count AUTH-1, AUTH-5 password change, AUTH-9 or AUTH-10 complete by removing passwords. Seek written parity revisions or carry them open. AUTH-2/3/4/6/7/8/11 and H1/H4/H5/M1/M2/M6 likewise need actual evidence. The [master plan](MASTER_PLAN.md), [migration plan](MIGRATION_PLAN.md), [environment inventory](ENVIRONMENT_VARIABLES.md) and [manual setup](MANUAL_SETUP.md) must be aligned after decisions. No public release follows from Phase 4 approval.
