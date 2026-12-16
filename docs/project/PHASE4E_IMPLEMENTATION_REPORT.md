# Phase 4E implementation report | 14 December 2026

**Verdict: isolated local Phase 4E implemented and locally verified. Not signed off. Production HOLD. 4F not started.**

Scope was the owner's Phase 4E local authorization. Everything runs only under test injection against Miniflare D1, with synthetic clients, signing keys, subjects and `example.invalid` addresses. The shipping Worker (`worker/src/index.ts`) still calls `createApp()` with no identity routes. Preview and production authentication stay disabled. No provider application, credential, live exchange, email, remote migration, deployment, commit or push was made.

## Status by category

| Category | Items |
|---|---|
| Implemented and locally verified | `oauth4webapi@3.8.9` (exact pin). Migration 0008 (`oauth_transactions`, `oauth_operations`, `sessions_require_claim` with one added OAuth branch). Google OIDC and Discord OAuth 2.0 code exchange with a mock-only transport. Browser-, provider-, intent-, callback- and session-bound transactions. AES-256-GCM sealed PKCE verifier and nonce. Single-use claim before exchange. Pending provider identity adopted only through a same-browser mailbox proof. Authenticated, fresh, account-bound linking behind a flag. Proof rebind (bounded claimant recovery). 60 s same-browser resend minimum. Distinct routine and recovery mail budgets. `unknown` delivery outcome. OAuth retention purge. OD-15 local policy constants |
| Disabled by default | Google, Discord and `oauthLink` flags (all `false`). Signup and magic link (unchanged). Rebind without recovery limits. Every OAuth route without a client, mock transport and OAuth limits |
| Deferred | Unlinking and last-method protection. Live provider transport and secrets. Hosted limits and edge admission. Real mail reconciliation. Frontend (4F). Staff, MFA and bootstrap (4H). Scheduled purge |
| Unverified | Real Google and Discord behaviour (see the [OAuth security report](PHASE4E_OAUTH_SECURITY_REPORT.md#live-compatibility-items)). Hosted D1 limits and latency. Hosted browser QA. Independent audit |

## Files

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | `oauth4webapi` 3.8.9 exact (one lockfile entry, 11 lines) |
| `worker/migrations/0008_oauth_transactions.sql` | New, additive. 0001-0007 untouched |
| `worker/src/lib/oauth-provider.ts` | Pinned provider metadata, `ProviderTransport` (`kind: 'mock'`), `exchangeAuthorizationCode`. 4D exports kept |
| `worker/src/lib/oauth-store.ts` | New. Insert, find, compare-and-set claim, guarded completion, seal ledger, pending lookup and adoption |
| `worker/src/identity/oauth-callback.ts` | New. `GET /auth/{google,discord}/callback` router, mounted only by tests |
| `worker/src/identity/routes.ts` | `POST /oauth/{provider}/start`, `POST /oauth/{provider}/link`, `POST /proof/rebind`, adoption inside `verify-email`, method discovery from flags, `deliver()` |
| `worker/src/identity/runtime.ts` | Provider flags, `oauth` wiring, OAuth, routine and recovery limits, `resendMinMs` |
| `worker/src/identity/od15-policy.ts` | New. OD-15 local values (not wired anywhere deployable) |
| `worker/src/lib/identity-crypto.ts` | HKDF `oauth-seal/v1` AES-256-GCM key, `sealSecret`, `openSecret` |
| `worker/src/lib/auth-token-store.ts` | `minReplaceMs`, `rebindAuthToken` |
| `worker/src/lib/rate-limit.ts` | Global scopes `all`, `routine`, `recovery`. Up to 12 reservations per call |
| `worker/src/lib/mailer.ts` | `unknown` outcome and bounded `deliver()` |
| `worker/src/lib/atomic-guard.ts`, `errors.ts`, `security-events.ts`, `identity-retention.ts`, `domain/identity-policy.ts` | OAuth lost-seal classification, `reauthentication_required`, allowlisted OAuth events and details, OAuth purge, 24 h OAuth retention |
| `worker/src/app.ts` | Auth hardening headers also on `/auth/{google,discord}/callback` (404 in shipping) |
| Tests | New `oauth-flow`, `oauth-schema`, `auth-recovery` and `support/mock-oauth`. Updated harness, upgrade and isolation tests |

## Routes (test injection only)

| Route | Contract |
|---|---|
| `POST /api/v2/auth/oauth/{provider}/start` | Exact Origin, binding CSRF, JSON `{returnTo?}` (4 KiB, strict). OAuth start limits. 200 `{data:{authorizationUrl}}`. The page navigates there; the server never calls the provider here |
| `POST /api/v2/auth/oauth/{provider}/link` | Session CSRF, `customer.link_identity`, proof at most 10 min old (else 403 `reauthentication_required`). Needs `oauthLink` |
| `GET /auth/{provider}/callback` | Callback limits. State digest lookup, browser binding, provider, session, lifetime and issuer checked before the claim. 303 to a safe internal path or `/auth?error=<slug>` with `no-store`, `no-referrer` and strict CSP |
| `POST /api/v2/auth/proof/rebind` | Binding CSRF, Turnstile action `recovery`, recovery limits. Always a neutral 202 |

See the [OAuth security report](PHASE4E_OAUTH_SECURITY_REPORT.md), [recovery report](PHASE4E_RECOVERY_REPORT.md), [test report](PHASE4E_TEST_REPORT.md) and [4F readiness](PHASE4F_READINESS_REPORT.md). Infrastructure cost: $0.
