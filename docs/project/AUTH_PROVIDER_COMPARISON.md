# Authentication provider comparison (Phase 4A)

**Research only · 14 December 2026.** No dependency was installed, no account was created and no
code changed. This document compares the seven candidate architectures and selects one for owner
review. The selection is the input to [PHASE4_AUTH_ARCHITECTURE](PHASE4_AUTH_ARCHITECTURE.md).

Evidence labels used in all Phase 4 documents:

| Label | Meaning |
|---|---|
| **Confirmed** | Read on the cited official page or repository on 14 December 2026 |
| **Recommendation** | Engineering judgement in this document. Needs owner approval |
| **Unverified** | Not confirmed from an official source. Must be checked before it is relied on |

## 1. Hard requirements

A candidate that fails a hard requirement cannot be selected, whatever its score.

1. Runs inside the existing Hono Worker, or beside it, without a second server runtime.
2. Identity data can live in, or be mirrored into, Cloudflare D1 for entitlements and the audit log.
3. Google and Discord sign-in, email registration with verification, and recovery.
4. Session tokens stored **hashed** in D1, `__Host-` cookie, revocation on password, email, role or
   ban change ([MASTER_PLAN §5](MASTER_PLAN.md#5-security-baseline-non-negotiable-for-every-phase)).
5. No automatic account merge by email (closes H1 in [SECURITY_AUDIT](SECURITY_AUDIT.md)).
6. Mandatory administrator MFA.
7. No deprecated library, no hand-written cryptographic primitive.
8. No paid service without written owner approval (AGENTS.md §2.5).

## 2. Candidates and current facts

### 2.1 Better Auth

- **Confirmed:** MIT licence ([repository](https://github.com/better-auth/better-auth)). Latest
  stable release on GitHub was v1.7.30, with v1.8.0 in beta
  ([releases](https://github.com/better-auth/better-auth/releases)).
- **Confirmed:** Better Auth announced it is joining Vercel on 7 July 2026, while stating it stays
  open source and platform agnostic ([blog](https://better-auth.com/blog/better-auth-joins-vercel)).
- **Confirmed:** D1 is used by passing the binding (`database: env.DB`) to the built-in Kysely
  adapter. The CLI cannot reach D1 directly. Migrations run programmatically
  ([database](https://better-auth.com/docs/concepts/database)). From compatibility date 2026-08-04
  Workers enable Node.js compatibility by default; Better Auth needs `node:crypto` and
  `AsyncLocalStorage` ([Cloudflare guide](https://better-auth.com/docs/guides/cloudflare)).
- **Confirmed:** passwords use scrypt by default, replaceable through `password.hash`/`verify`
  ([security](https://better-auth.com/docs/reference/security)).
- **Confirmed:** account linking is **enabled by default**; implicit linking can be disabled with
  `disableImplicitLinking`; `trustedProviders` "may increase the risk of account takeover"
  ([users and accounts](https://better-auth.com/docs/concepts/users-accounts)).
- **Confirmed:** the session table field `token` is described as "the session token, which is also
  used as the session cookie". The docs do not say it is hashed. OAuth tokens are stored
  unencrypted unless `account.encryptOAuthTokens` is set
  ([session management](https://better-auth.com/docs/concepts/session-management),
  [options](https://better-auth.com/docs/reference/options)).
- **Confirmed:** rate-limit storage defaults to `memory`, which the docs call possibly unsuitable for
  serverless. The default client-IP header is `x-forwarded-for`; the Cloudflare guide says to set
  `cf-connecting-ip` ([rate limit](https://better-auth.com/docs/concepts/rate-limit)).
- **Confirmed:** plugins for TOTP/OTP/backup-code 2FA, passkeys (`@better-auth/passkey`, built on
  SimpleWebAuthn), admin roles and bans, and captcha including Cloudflare Turnstile.
- **Unverified:** the exact session token storage in source code; whether `__Host-` cookie names
  can be produced with `advanced.cookies.*.name` while keeping its cookie signing.

### 2.2 Auth.js

- **Confirmed:** Auth.js is now maintained by the Better Auth team, which "strongly recommend[s]
  new projects to start with Better Auth" except where stateless sessions are needed
  ([announcement, 22 Sep 2025](https://better-auth.com/blog/authjs-joins-better-auth)).
- Security patches continue, but it is effectively in maintenance mode. Rejected for a new
  implementation.

### 2.3 Clerk (managed)

- **Confirmed** ([pricing](https://clerk.com/pricing)): billed on monthly retained users (MRU).
  Hobby is free up to 50,000 MRU per app but has **no MFA and no passkeys** and a fixed 7-day
  session. Pro is USD 25/month (USD 20 billed annually) with 50,000 MRU, then USD 0.02 per MRU from
  50,001 to 100,000.
- Mandatory administrator MFA therefore requires Pro. Identity data lives at Clerk and must be
  synchronised into D1 for entitlements.
- **Unverified:** official Cloudflare Workers support for the Hono backend package.

### 2.4 Supabase Auth (managed)

- **Confirmed** ([pricing](https://supabase.com/pricing)): Free includes 50,000 MAU, but "Free
  projects are paused after 1 week of inactivity". Pro starts at USD 25/month with 100,000 MAU, then
  USD 0.00325 per MAU. Basic MFA is included.
- **Confirmed** ([SMTP](https://supabase.com/docs/guides/auth/auth-smtp)): the built-in mailer is
  limited to 2 messages per hour and team addresses only. Production needs custom SMTP.
- Identity lives in a second database (Postgres). D1 would hold a mirror.

### 2.5 Firebase Authentication (managed)

- **Confirmed** ([pricing](https://firebase.google.com/pricing),
  [limits](https://firebase.google.com/docs/auth/limits)): no cost up to 50,000 MAU for standard
  providers; SAML/OIDC providers are free only up to 50 MAU.
- **Unverified:** Discord is not listed as a built-in provider in the pages read. A custom OIDC/OAuth
  provider would fall into the 50-MAU tier. Admin SDK use inside Workers is not documented.

### 2.6 Hono with oauth4webapi (OAuth only)

- **Confirmed** ([repository](https://github.com/panva/oauth4webapi)): MIT, zero dependencies,
  lists Cloudflare Workers as a supported runtime, authorization code flow with PKCE, certified
  against the OpenID Basic, FAPI 1.0 and FAPI 2.0 relying-party profiles. Latest release v3.8.9.
- Covers Google and Discord only. It does not provide passwords, email verification, recovery,
  sessions or MFA, so on its own it **fails hard requirement 3**. It is a component of option 2.7.

### 2.7 Standards-based first-party architecture on D1

Hono identity module written in this repository, using maintained libraries for every protocol and
the Workers runtime for every primitive:

| Concern | Library or API | Status |
|---|---|---|
| OAuth 2.0 / OIDC (Google, Discord) | oauth4webapi | Confirmed maintained, MIT |
| Passkeys (WebAuthn) | `@simplewebauthn/server` | Confirmed MIT; docs list Cloudflare Workers among compatible runtimes ([docs](https://simplewebauthn.dev/docs/packages/server)) |
| TOTP (administrator backup factor) | `@oslojs/otp` | Confirmed MIT, no dependencies ([repository](https://github.com/oslo-project/otp)). **Unverified:** release cadence. Review before adoption |
| Password hashing | `node:crypto` `scrypt` in the Workers runtime | Confirmed "fully supported" except argon2 ([Workers node:crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)). Parameters need the [benchmark](AUTH_COST_ANALYSIS.md#3-isolated-benchmark-procedure) |
| Random tokens, SHA-256, HMAC, HKDF, AES-GCM | Workers Web Crypto | Confirmed ([Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/)) |
| Cloudflare Access JWT check (admin, optional) | `jose` | **Unverified** version and Workers support. Review before adoption |
| Validation | Zod (already a dependency) | In use |

Deprecated and excluded: **Lucia** ("deprecated on March 2025",
[repository](https://github.com/lucia-auth/lucia)) and **Arctic** ("deprecated on July 2026",
[repository](https://github.com/pilcrowonpaper/arctic)).

## 3. Weighted comparison matrix

Scores run from 1 (poor) to 5 (excellent). Weighted total = Σ(score × weight) ÷ 5, out of 100.

| Criterion | Weight | Better Auth | Auth.js | Clerk | Supabase | Firebase | 2.6 OAuth only | **2.7 First-party** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Security properties the project already specified (hashed tokens, no implicit linking, CSRF, audit) | 20 | 4 | 3 | 4 | 4 | 4 | 5 | **5** |
| Workers and D1 compatibility | 15 | 4 | 3 | 3 | 2 | 2 | 5 | **5** |
| Fit with existing conventions (envelope, Zod, snake_case migrations, router layout) | 10 | 3 | 2 | 2 | 2 | 2 | 5 | **5** |
| Required features (Google, Discord, email, recovery, passkeys, MFA, admin) | 10 | 5 | 2 | 5 | 4 | 3 | 2 | **4** |
| Maintenance burden and dependency risk | 10 | 3 | 2 | 5 | 4 | 4 | 4 | **3** |
| Vendor lock-in and data ownership | 10 | 5 | 5 | 1 | 2 | 1 | 5 | **5** |
| Cost at 100,000 MAU | 10 | 5 | 5 | 1 | 4 | 3 | 5 | **5** |
| Tebex, dashboard and admin integration | 5 | 4 | 3 | 3 | 3 | 3 | 5 | **5** |
| Viability on Workers Free | 5 | 2 | 3 | 3 | 2 | 3 | 5 | **3** |
| Implementation effort | 5 | 5 | 3 | 4 | 4 | 3 | 4 | **2** |
| **Weighted total** | 100 | **81** | 62 | 63 | 63 | 57 | 91 ✗ | **89** |
| Hard requirements | | Met with configuration | Fails 7 (maintenance mode) | Fails 8 for admin MFA (Pro) | Met with SMTP | Fails 3 for Discord (unverified) | **Fails 3** | **Met** |

Scoring notes:

- Better Auth loses security points only because its defaults conflict with decisions the project
  already made: unhashed session tokens (as documented), implicit linking on by default, in-memory
  rate limits and unencrypted OAuth tokens. Each can be configured or overridden, but every override
  is a place where a future upgrade can silently change behaviour.
- Option 2.7 scores 3 on maintenance because the repository owns the flow code. Mitigation: no
  primitive is hand-written, the flows follow OWASP cheat sheets, and Phase 4J requires an
  independent audit before any hosted use.
- Every password-based option scores at most 3 on Free viability, because no OWASP-grade password
  hash fits in 10 ms CPU ([cost analysis](AUTH_COST_ANALYSIS.md)).

**Sensitivity.** If the owner weights implementation effort at 15 and security at 10, Better Auth
and option 2.7 tie at 83. The selection therefore depends on how much the owner values
direct control of the security properties over delivery speed. That is decision **OD-1** in
[PHASE4_OWNER_DECISIONS](PHASE4_OWNER_DECISIONS.md).

## 4. Selection

**Recommendation: option 2.7, a first-party standards-based identity module on Hono and D1**, using
oauth4webapi, SimpleWebAuthn, `@oslojs/otp` (after review), Workers Web Crypto and `node:crypto`
scrypt. Runner-up: Better Auth with a hardened configuration.

Reasons:

1. It keeps every architecture decision already recorded in
   [PHASE4_PREREQUISITES](PHASE4_PREREQUISITES.md): opaque first-party sessions with hashed tokens,
   provider adapters, shared session/role/CSRF/audit middleware and oauth4webapi.
2. Identity, entitlements and the audit log share one D1 database, so Phase 5 and 6 joins and
   atomic `db.batch()` writes stay simple.
3. No per-user fees, no external identity vendor and no second database.
4. Dependencies are small, MIT-licensed and replaceable one at a time.

Conditions attached to the recommendation:

- Phase 4J independent security review before any hosted identity test with real accounts.
- Pin exact dependency versions and review each dependency's licence, tree and changelog before
  adding it (Phase 4C).
- If the owner prefers delivery speed, adopt Better Auth instead with: hashed or HMAC-indexed session
  lookups confirmed in source, `disableImplicitLinking: true`, no `trustedProviders`,
  `encryptOAuthTokens: true` or no token storage, database-backed rate limits,
  `cf-connecting-ip`, and `__Host-` cookie names verified. Re-run this review if that path is chosen.
