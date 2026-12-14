# FiveMDepot owner setup guide | Windows | 14 December 2026

**Reference only.** No provider action is due now. Local 4B uses mocks only. The [browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) remains mandatory before Phase 4 hosted deployment and final security verification. Real applications, accounts, widgets, secrets, DNS, sender activation and hosted changes each require separate authorization. Never share private values, callback query strings or screenshots.

## 0. Phase 4E status (14 December 2026)

The code now expects exactly these values when a later phase separately authorizes them. Nothing has been created. Local tests use a mock authorization server, synthetic clients and generated keys.

| Setting | Kind | Used by |
|---|---|---|
| GOOGLE_CLIENT_ID | Public configuration | `oauth.clients.google.clientId` |
| GOOGLE_CLIENT_SECRET | Worker secret | `client_secret_basic` at the token endpoint |
| DISCORD_CLIENT_ID | Public configuration | `oauth.clients.discord.clientId` |
| DISCORD_CLIENT_SECRET | Worker secret | `client_secret_basic` at the token endpoint |
| TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY | Public / secret | Actions `register`, `magic_link`, `recovery` |
| EMAIL_PROVIDER, EMAIL_FROM / EMAIL_API_KEY | Public / secret | Resend development sender |
| Identity root key | Worker secret | HKDF keys including `oauth-seal/v1` |

Exact callbacks: `https://fivemdepot-preview.taneon88.workers.dev/auth/google/callback` and `/auth/discord/callback` on the preferred host, or the same paths on `https://auth-preview.fivemdepot.com`. Choose one host per environment (section 2). Before any live use, record decisions on the live-compatibility items in the [OAuth security report](PHASE4E_OAUTH_SECURITY_REPORT.md#live-compatibility-items) (Google bare issuer, Discord PKCE). A live transport, environment wiring, hosted limits and Access on every preview path and callback each need separate authorization. Never use the mock transport outside tests.

## 1. Local boundary and later secret handling

After the gate, plan synthetic identities, mock OAuth, local mail capture without delivery and [Turnstile testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). No dashboards, keys or cost needed. All methods stay disabled by default.

Only when separately allowed to configure real local secrets, open PowerShell in the repository and check the file boundary first.

```powershell
Set-Location -LiteralPath 'E:\Project\FiveMDepot'
git check-ignore -- .dev.vars
git ls-files -- .dev.vars
```

Expect .dev.vars from the first Git command and nothing from the second. Stop otherwise. Use a trusted local editor without cloud sync to edit the ignored root file, preserving existing entries. Use one NAME=value per line, UTF-8, no .txt suffix. Generate SESSION_SECRET with a secure password manager using at least 32 random bytes. Keep provider secrets below private. Never put values in terminal commands, chat, examples, logs, browser bundles or Git. No callback applies to local secret storage. Verify names and enabled/disabled status only, confirm missing values block the affected flow and check Git status. Avoid conflicting [Wrangler environment files](https://developers.cloudflare.com/workers/development-testing/environment-variables/). Never reuse local values for preview, PR builds or production.

## 2. Select one protected origin

Try the existing named preview first after permission. [Google policy](https://developers.google.com/identity/protocols/oauth2/policies) requires owned or authorized domains. [Web clients](https://developers.google.com/identity/protocols/oauth2/web-server) require exact valid redirects. [Discord](https://docs.discord.com/developers/topics/oauth2) requires a registered redirect. Neither console acceptance nor long-term domain verification has been demonstrated. Confirm authorized use, any required domain proof, stable control, both complete round trips and Access interruption behavior. If those fail for domain reasons, prefer the dedicated origin with separately approved DNS, TLS, Worker routing and Access protection in place before exposure. Avoid bypasses, alternate version URLs and wildcard redirects.

| Target | Google redirect | Discord redirect |
|---|---|---|
| Preferred | https://fivemdepot-preview.taneon88.workers.dev/auth/google/callback | https://fivemdepot-preview.taneon88.workers.dev/auth/discord/callback |
| Alternative | https://auth-preview.fivemdepot.com/auth/google/callback | https://auth-preview.fivemdepot.com/auth/discord/callback |
| Separate local clients only if ever approved | http://localhost:8787/auth/google/callback | http://localhost:8787/auth/discord/callback |

Use one row per environment. Do not add a slash, query, fragment, production or PR host. Keep Access on callbacks. If interrupted, discard the attempt and start again. Freeze the permanent development origin before [WebAuthn](https://www.w3.org/TR/webauthn-3/) enrollment. Use its exact hostname as RP ID and exact HTTPS origin for verification. Never use workers.dev, the production parent or a shared RP. A host switch requires fresh test enrollment, redirect and widget updates. Keep host-only cookies and exact Origin enforcement even on sibling subdomains.

## 3. Google first

[Google Auth Platform](https://console.cloud.google.com/auth/overview) in a separate development project. Expected $0 for basic sign-in. Stop on billing prompts.

1. Branding > FiveMDepot Preview, owner-controlled support and developer contacts. Audience > External, Testing, approved testers only. Keep an application allowlist and Access even when basic scopes bypass tester restrictions.
2. Data Access > openid and email only. Clients > Create client > Web application > FiveMDepot Preview. Paste only the chosen Google redirect. No JS origin needed for server flow, offline grants or extra APIs.
3. Record GOOGLE_CLIENT_ID as public configuration and GOOGLE_CLIENT_SECRET as a secret. Later verify code flow with S256, state, signed ID token, nonce, issuer, audience and stable subject. Test cancellation, mismatch and denied tester. A returned email never authorizes linking. Common errors include desktop client type, wrong project and redirect mismatch.

## 4. Discord

[Developer Portal](https://discord.com/developers/applications) > New Application > FiveMDepot Preview > OAuth2 > Redirects > Add Redirect > chosen Discord URL > Save. Expected $0. Use a confidential server client with authorization code and S256. Request identify and email only. No bot, guild permissions, install scopes or implicit grant.

Store DISCORD_CLIENT_ID as public configuration and DISCORD_CLIENT_SECRET privately. Later verify state and iss=https://discord.com before exchange, then fetch current user and validate the string ID. Test denial, missing email and existing-account collisions. Avoid numeric ID conversion, incorrect app IDs and using a bot token.

## 5. Turnstile before live sends

After OD-15, [Cloudflare dashboard](https://dash.cloudflare.com/) > Turnstile > Add widget > FiveMDepot Preview > Managed, pre-clearance off. [Free plan](https://developers.cloudflare.com/turnstile/plans/), $0. Use only widget management access. Enter the selected preview [hostname](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/) without scheme, port or path. No OAuth scopes or browser callback URL.

TURNSTILE_SITE_KEY is public. TURNSTILE_SECRET_KEY stays server-side. Verify via POST https://challenges.cloudflare.com/turnstile/v0/siteverify with success, exact hostname and approved action. Test wrong action, expiry after 300 seconds, duplicate and unavailable service. [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) cannot replace atomic application limits or single-use guards. Avoid parent host authorization, client-only checks and test keys on preview.

## 6. Resend last

[Resend dashboard](https://resend.com/domains) > isolated development workspace > Domains > Add Domain > dev-mail.fivemdepot.com, approved sending region. [Free quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits) currently include 100 emails/day and 3,000/month. Target $0. Reserve below both limits including other traffic and recipients, stop on exhaustion and never enable paid overflow.

1. Pause for DNS approval. Use only the [generated domain records](https://resend.com/docs/dashboard/domains/introduction) at their exact names for DKIM and SPF/return path. Review DMARC alignment. Avoid duplicate SPF or changing apex mail. Verify domain status. Disable open and click tracking.
2. With separate key approval, [API Keys](https://resend.com/api-keys) > Create > [Sending access](https://resend.com/docs/dashboard/api-keys/introduction) restricted to that domain. Store as EMAIL_API_KEY. Proposed public values are EMAIL_PROVIDER=resend and EMAIL_FROM=no-reply@dev-mail.fivemdepot.com. No OAuth redirect, inbound mail or webhook required for this setup.
3. After sender and testing authorization, allowlist development recipients only. Verify delivered SPF, DKIM and DMARC, suppression of bounces/complaints, no link rewriting, scanner-safe landing and one explicit redemption. No automatic resend on uncertain delivery.

Keep services disabled through registration. Record only target, public settings, date and redacted outcomes in [manual setup](MANUAL_SETUP.md). Dashboard acceptance alone cannot establish security or authorize a deployment.
