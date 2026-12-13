# Phase 4 identity prerequisites

**Planning only · 13 December 2026.** The owner accepted the [synthetic milestone](PHASE3_SIGNOFF_REPORT.md#approved-interim-scope). Identity implementation remains blocked. Never enter private values into chat, Git, CI logs or browser artifacts.

## Architecture decision for review

Retain the Hono Worker, strict TypeScript, D1 and opaque first-party sessions. Cloudflare Access protects preview ingress. Customer authentication and authorization belong to the application. Use a separate identity router, provider adapters and shared session, role, CSRF and audit middleware. Store unique provider and subject pairs independently of email and link only after reauthentication. Keep session tokens out of URLs and browser storage.

The proposed protocol dependency is [oauth4webapi](https://github.com/panva/oauth4webapi) for OAuth authorization code and OpenID Connect validation. Its supported runtimes include Workers. Confirm provider interoperability, license, dependency tree, version pinning and negative tests before adoption. Use Google OIDC and Discord OAuth with a verified provider subject. Never trust an email match alone. No dependency was installed.

Use [Workers Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) for randomness and evaluate password hashing separately. Password feasibility is **unverified**. Test the target work factor in the exact runtime and measure CPU on an authorized preview before selecting a production scheme. If unsupported, stop for an architecture decision. Never reduce the work factor to meet a budget. No benchmark, account setup or activation was performed.

## Approval checklist

Before starting identity work

- [x] Record the interim scope decision. D5 rights, D7 customer data and D9 legal identity remain unapproved for real use.
- [ ] Record [owner verification](PHASE3_SIGNOFF_REPORT.md#owner-chrome-checklist) and any open session or denied-identity observations.
- [ ] Review the proposed protocol library and identity architecture.
- [ ] Resolve D2 or explicitly authorize a limited local benchmark to inform the decision. No plan change is authorized.
- [ ] Obtain separate owner authorization to start Phase 4.

Before hosted identity testing, after authorization

- [ ] Record measured password cost, an approved CPU budget, session limits, abuse controls, recovery policy and admin MFA/bootstrap decisions.
- [ ] Confirm D7 account handling, D6 sender and isolated recipients, development OAuth callbacks, Turnstile, separate secrets and required approvals for any provider, DNS or preview changes.
- [ ] Pass local negative tests and prepare a protected preview test and rollback plan. Keep public release separate.

## 1. Compute decision (D2)

[Workers Free](https://developers.cloudflare.com/workers/platform/limits/) allows 10 ms CPU per HTTP request and 100,000 daily requests. [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/) starts at USD 5 per month plus applicable usage. Paid has a 30-second default HTTP CPU limit, configurable up to five minutes. Those ceilings are not response-time targets. No paid plan was enabled.

- **Local after approval** — benchmark password enrollment, verify, failure, legacy bcrypt verify plus rehash, and full request handling on the pinned runtime using synthetic accounts. Check actual supported Web Crypto parameters. Record algorithm, work factor, sample count, median, p95, maximum and errors. Local wall time cannot establish hosted CPU.
- **Owner** — review Workers & Pages → plan and usage. Inspect the preview Worker's Metrics → CPU time during a small approved hosted test, separating CPU from network latency. Verify remaining account capacity and enforce a bounded per-request budget. Review alerts and projected spend. Stop on any billing prompt.
- D2 currently calls for Paid approval before Phase 4. Require explicit written budget approval or an approved revision supported by measurements showing safe headroom on Free. Do not lower password security to fit a plan. If the runtime cannot support the selected work factor, resolve the algorithm or identity architecture first. A larger CPU allowance alone cannot change a cryptographic API limit.

## 2. Local work after Phase 4 approval

Use isolated local D1, synthetic accounts, a capturing mail adapter, mock provider responses and [Turnstile test keys](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). No real customer import or provider credentials are needed for these tests.

| Area | Requirements and negative tests |
|---|---|
| Passwords | Normalize identifiers consistently. Agree password length and breach screening policy. Use unique random salts and versioned parameters. Project target is PBKDF2-HMAC-SHA-256. Check support for the [OWASP work factor](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) of 600,000 iterations. Test wrong passwords, duplicates, timing and enumeration. |
| Abuse prevention | Shared rate limits for login, signup, recovery and verification, keyed by account and source. No attacker-triggered permanent lockout. Server-side challenge validation and generic failures. |
| Sessions | Random 256-bit opaque tokens, hashes only in D1. Use a Secure, HttpOnly, SameSite=Lax `__Host-` cookie with Path=/ and no Domain. Agree idle and absolute limits separately from Access. Rotate on login or privilege changes. Revoke on logout, password reset, email or role changes and bans. Recheck role and ban state on each request. Check Origin and CSRF header on state changes. [Session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). |
| Verification and recovery | Use configured origins only. Generate separate, random, purpose-bound, hashed, expiring tokens. Invalidate predecessors and consume once atomically. Avoid state changes on link prefetch. Rate-limit resend, redact URLs, prevent referrer leakage and verify expiry and replay. Require verified email before linking or entitlements. Reset returns generic responses, revokes existing sessions and requires fresh login. [Recovery guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). |
| OAuth | Authorization code flow, state tied to session, PKCE where supported and OIDC nonce and issuer/audience checks where applicable. Bind immutable provider subjects. Never silently merge accounts by email. Require verified email, reauthentication and explicit linking. Preserve a usable login method on unlink. |
| Admin and MFA | No seeded credentials, public bootstrap route or first-user promotion. Propose a separately approved one-time audited role assignment to a verified owner ID after MFA enrollment. Deny a second bootstrap. Require step-up for sensitive writes and protect the last admin. Approve mandatory admin MFA and recovery policy before rollout. Prefer passkeys where supported. For TOTP, protect enrollment secrets and hash single-use recovery codes. Test recovery and factor changes with a synthetic owner. [MFA guidance](https://cheatsheetseries.owasp.org/cheatsheets/Multifactor_Authentication_Cheat_Sheet.html). |
| CSP and headers | Inventory inline handlers, third-party scripts, styles, frames and connections. Start CSP Report-Only on the protected preview with redacted reporting. Test nonce-based SSR, hashes or external files for static pages, restrictive frame ancestors, form actions and Turnstile. Enforce on identity and admin after testing. Check both asset and Worker headers. Hold HSTS for verified HTTPS coverage before cutover. |

## 3. Owner setup after decisions and authorization

Use separate development clients, key material and sender identities. The approved development origin is `https://fivemdepot-preview.taneon88.workers.dev`. Keep Access enabled and do not register the disabled version URLs. The proposed callback contract follows [manual setup E](MANUAL_SETUP.md#e-sign-in-providers-phase-4). Confirm it with the implementation first. These endpoints do not exist yet.

1. **Email (D6)** — review the proposed Resend integration and approve the provider, sender address, approved test recipient and an isolated sending subdomain. Example if Resend is approved, open [Domains](https://resend.com/docs/dashboard/domains/introduction) → Add Domain, enter the development subdomain and region, then review the generated SPF and DKIM records. Obtain separate DNS approval before adding records. Verify the domain, then open [API Keys](https://resend.com/docs/dashboard/api-keys/introduction) → Create API Key → Sending access, scoped to that domain. Store as `EMAIL_API_KEY`. Test verification and reset only with approved inboxes. Confirm delivery, expiry, duplicate sends and bounce handling.
2. **Google** — select an isolated development project in Google Cloud → Google Auth Platform. Configure Branding, Audience in Testing with only authorized test users, and Data Access for openid, email and profile. Clients → Create client → Web application → Authorized redirect URIs → `https://fivemdepot-preview.taneon88.workers.dev/auth/google/callback`. Use `http://localhost:8787/auth/google/callback` only for a separate approved local client. Save `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` separately. [Web server OAuth guide](https://developers.google.com/identity/protocols/oauth2/web-server).
3. **Discord** — [Developer Portal](https://discord.com/developers/applications) → New Application → OAuth2 → Redirects → Add Redirect → `https://fivemdepot-preview.taneon88.workers.dev/auth/discord/callback` → Save Changes. Use a separate local application for `http://localhost:8787/auth/discord/callback` if needed. Request only identify and email. No bot permissions. Store `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`. [OAuth2 guide](https://docs.discord.com/developers/topics/oauth2).
4. **Turnstile** — Cloudflare → [Turnstile](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/) → Add widget → name the development widget → Managed. Add only the exact preview [hostname](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/) without scheme, port or path. Record `TURNSTILE_SITE_KEY` and protect `TURNSTILE_SECRET_KEY`. Require [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) on signup, login and reset. Verify hostname and action, reject timeout and replay. Tokens expire in five minutes.
5. **Secret handling** — owner generates a separate random `SESSION_SECRET` of at least 32 bytes for each environment. Keep local secrets in ignored `.dev.vars`. After explicit approval, select only fivemdepot-preview → Settings → Variables and Secrets and use Secret type for private values. Review any deployment prompt before proceeding. Only public IDs and the site key belong in approved plain variables. See [environment inventory](ENVIRONMENT_VARIABLES.md). Never reuse production secrets. Preserve Access on callbacks and test in an authorized browser.
6. **Legacy decision (D7)** — confirm whether an authoritative customer database exists, whether migration is necessary, lawful scope, retention, mapping, duplicates, bans and recovery rules. Choose fresh start or separately approved restricted migration. Keep real data out of preview. Rehearse with synthetic bcrypt hashes, migrate after a successful login and require reset for unsupported credentials. Never import historical administrator privilege or active sessions automatically. Historical credential rotation and admin containment remain separate owner actions.

Finish AUTH-1–11 with negative-path tests for H1, H4 and H5. Record measured CPU and provider results before requesting further deployment approval.
