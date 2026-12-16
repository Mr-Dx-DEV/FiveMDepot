# Phase 4B local setup report | 14 December 2026

**Local preparation complete. Stop before 4C.** The owner amended OD-0 after two stalled MCP attempts. No retry. [Latest authenticated QA](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) remains mandatory before Phase 4 hosted deployment and final security verification. No new browser evidence. Phase 3 synthetic acceptance, owner health confirmation, earlier results and rollback evidence stand.

## Local verification

On develop at 21203c2 with working edits, Node 26.13.0, npm 11.20.0, `npm.cmd run check` passed both TypeScript projects, ESLint, 74-file build verification and 238 tests in 19 files (232 existing plus six new). Local workerd exercised random bytes and SHA-256 only. No benchmark, remote check, CI run or authentication flow. AUTH-1–11 and R1–11 remain open. Incremental cost $0.

- [Definitions](../../worker/src/lib/identity-config.ts) are disconnected from routing. Only an exact dedicated object with ENVIRONMENT=development, SITE_ORIGIN=http://localhost:8787 and IDENTITY_MODE=mock selects fixtures. Absent, invalid, extra or live settings return off. All capabilities stay false, even with mock selection. No real enable path or secret reader. Missing credentials cannot activate anything.
- [Worker tests](../../worker/test/workers/identity-config.test.ts) use [per-test mocks](../../worker/test/workers/support/identity-mocks.ts). Run through the check above with no provider setup. Mail capture accepts only template and synthetic recipient at example.invalid, ten entries per instance, drained in memory. No bodies, proofs, tracking, persistence, fallback or delivery. Resend is future intent only. Turnstile defaults to denial, with synthetic outcomes only. Reserve [dummy keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/) for separately authorized local widget tests. No Siteverify, passkey ceremony or browser testing.
- [Environment test](../../worker/test/node/identity-separation.test.ts) checks actual Wrangler declarations. Local Miniflare uses isolated synthetic storage with no remote ID. Named preview has a separate remote ID despite the same DB name. PR previews have empty origin. Neither PR nor production binds D1. All four lack identity variables. Never infer identity origin from Host. No remote inventory or proof of hosted secrets, cookies or client isolation.
- Public names GOOGLE_CLIENT_ID, DISCORD_CLIENT_ID, TURNSTILE_SITE_KEY, EMAIL_PROVIDER, EMAIL_FROM. Private names SESSION_SECRET (at least 32 random bytes), GOOGLE_CLIENT_SECRET, DISCORD_CLIENT_SECRET, TURNSTILE_SECRET_KEY, EMAIL_API_KEY. Git ignores .dev.vars and tracks no such file. No file contents needed. Use independent local values only if approved, separate Worker secrets per hosted environment, no PR credentials. Never log values. Future live configuration must validate required inputs before enabling each method.

## Contract for later review

Use the [exact redirect table](PHASE4_READINESS_CHECKLIST.md#host-decision-before-any-provider-console-work). POST starts require Origin and CSRF. GET /auth/google/callback and /auth/discord/callback require one-use expiring state bound to browser, session, purpose, issuer, redirect and S256 verifier. Reject duplicates and replay. Google openid/email requires signed ID token validation including nonce, times, audience, authorized party and sub. Discord identify/email requires issuer before exchange and current-user string ID. Discard tokens, never link by email. Follow [restricted states and R1–11](PHASE4_SECURITY_CORRECTION_PLAN.md) including separate verified activation and staff MFA.

Require exact localhost RP and origin, UV and host-only Secure HttpOnly SameSite=Lax Path=/ cookies with __Host- prefix. If browser rejects them, review a separate local HTTPS origin and update callbacks together. Never weaken flags. No shared RP, cookies, clients or keys across environments.

Before hosting, follow the [manual guide](PHASE4_PROVIDER_SETUP_GUIDE.md) under separate approvals. Freeze one protected preview host, register separate Google and Discord clients, configure Managed Turnstile after OD-15, verify Resend development domain/DNS and restricted sending key, enforce free caps and allowlisted recipients. Confirm Access interruption, exact origins and RP on devices. Test Worker precedence over static assets for /auth/* and /api/v2/auth/* including redirects and errors, no-store, no-referrer and CSP. Record only aggregate outcomes without query strings, bodies, identifiers or secrets. Disable affected methods on failure, revoke affected sessions and use the [verified protected rollback plan](PREVIEW_HOSTED_VERIFICATION.md#protected-deployment-of-286732e) only with authorization. Keep Access active.

## Dependency review

Read-only [npm registry](https://registry.npmjs.org/) metadata on 14 December. Latest satisfying runtime ranges evaluated recursively in memory. No package downloads for execution, install, lockfile change or adoption. Registry bulk advisories returned HTTP 200 and no matches for the versions below. No deprecation flags. This snapshot cannot establish absence of vulnerabilities or reproduce a future installer lock.

| Package | Release / licence | Assessment |
|---|---|---|
| [oauth4webapi](https://github.com/panva/oauth4webapi) 3.8.9 | Nov 20, MIT | Workers listed, no runtime dependencies. Require explicit signature and provider negative tests. |
| [SimpleWebAuthn](https://simplewebauthn.dev/docs/packages/server) server and browser 14.2.0 | Dec 8, MIT | Server Node >=22 matches project tooling. Certificate and metadata dependencies need workerd testing. Browser has no runtime dependencies and requires separate asset review. |
| Existing Zod 4.6.7 | Oct 12, MIT | No runtime dependencies. Strict parsing exercised locally. |
| [Native Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) | Runtime maintained | No additional package. Verify HKDF, HMAC and signature algorithms separately. |

Server closure, MIT unless noted. @peculiar/x509 2.2.0, @peculiar/utils 2.0.3, @peculiar/asn1-{android,asym-key,cms,csr,ecc,pfx,pkcs8,pkcs9,rsa,schema,x509,x509-attr,x509-post-quantum} 2.11.1, @hexagon/base64 1.1.28, @levischuck/tiny-cbor 0.2.13, tsyringe 4.10.0, pvtsutils 1.3.6, pvutils 1.2.0, reflect-metadata 0.2.2 (Apache-2.0), asn1js 3.1.0 (BSD-3-Clause), tslib 1.14.1 and 2.9.1 (0BSD).

Recent direct releases. Review older base64, metadata and tslib 1.x maintenance and retain applicable licences, attribution and notices before distribution. Recheck exact locked versions, integrity and advisories after authorized selection. Verify workerd compatibility, [Free limits](https://developers.cloudflare.com/workers/platform/limits/#worker-size) (64 MiB uncompressed, 1 second startup) and CPU before adoption. No candidate bundle measured. No SDK required for mocks.

## Before local 4C

1. Obtain OD-6 for idle/absolute expiry and persistence. Proposal only, customer 24 h/7 d and staff 30 min/8 h, no remember-me.
2. Resolve OD-14 retention, holds and purge for included records. Approve or defer affected fields and tables for OD-8 staff, OD-11 profile, OD-12 deletion, OD-13 consent, OD-15 limits, OD-16 avatars and OD-17 notifications. Keep passwords, legacy import and unsupported features out.
3. Review corrected scope against the [table review](PHASE4_INDEPENDENT_REVIEW.md) and R1–11 before SQL. Cover proof-first signup, canonical uniqueness, status and revocation, restricted sessions, owner invariants, atomic guarded writes including zero-row and audit failure, Origin/CSRF, key separation, shared budgets and error contracts. Agree tests for fresh and upgrade from 0003, constraints, races, restore, expiry, revocation and rollback on disposable local D1.
4. Obtain explicit owner release for local 4C only. No live clients, package installation or hosted QA required for local entry. OD-7 remains conditional, OD-9 before staff workflows and OD-18 before independent testing. Hosted and production gates remain separate.

## Historical 4A checkpoint (superseded by amended OD-0)

**HOLD before start.** OD-0 is recorded. The remaining entry gate is the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) for 286732e. API health is accepted. No configuration prepared or activated. The [owner guide](PHASE4_PROVIDER_SETUP_GUIDE.md) is future reference only.

After evidence review, limit the assignment to the [local exit checklist](PHASE4_READINESS_CHECKLIST.md#local-4b-exit-criteria-after-authorization). Pending work includes disabled defaults and validation for OAuth, mail capture, Turnstile, passkeys and sessions, isolated mock and environment definitions, callback checks, missing-config denial and compatibility, maintenance, licensing and advisory review of oauth4webapi, @simplewebauthn/server, @simplewebauthn/browser, existing Zod and native Web Crypto. No package selected or installed by this review.

No credentials, provider or infrastructure changes, password work, auth code or migrations. Incremental cost $0. Local npm.cmd run check on develop 21203c2 passed both typechecks, lint, 74-file asset verification and 232 tests in 17 files. No identity coverage implied. 4C requires local 4B exit, OD-6, applicable data decisions, corrected schema and guard review and separate authorization.
