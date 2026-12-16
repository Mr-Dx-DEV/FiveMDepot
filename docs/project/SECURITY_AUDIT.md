# Security Audit

Audit date: 2026-12-13 · Baseline: `067f838` · Method: manual code review of every PHP file, review
of the frontend escaping helpers, a scan of git history for secret patterns (values redacted, never
printed), and read-only HTTP checks against https://fivemdepot.com.

**No credential values appear in this document.** The places they were found are listed so they can
be rotated.

Severity: **Critical** (exploitable now, or a legal/compliance stop) · **High** · **Medium** · **Low**.

## Production Access recheck

### Containment restored on sampled routes

The owner reported saving **A Worker's production and preview URLs** for `fivemdepot` without changing the shared owner policy. On 13 December 2026 at 07:59–08:00 UTC all **30/30** targeted anonymous requests returned first-response 302 redirects to the Cloudflare Access login path, with no application request ID. No cookies or credentials were sent, redirects were not followed and response bodies were discarded.

| Scope | Checks | Result |
|---|---:|---|
| Apex and production workers.dev, repeat of the eight previously failing requests | 8 | All challenged |
| Both hosts, GET on home, store, admin, dashboard, catalogue home, JS, CSS and both held-back media paths | 18 | All challenged |
| Root HEAD on the four known production version hostnames | 4 | All challenged |

This targeted retest supersedes the 07:48 exposure for these requests. No full audit was repeated. The refreshed 08:03 UTC account inventory confirmed production and preview URLs on the production Worker, one matching owner Allow, the approved 15-minute policy override and no path exemptions. See [preview evidence](PREVIEW_SECURITY_REPORT.md#protected-deployment). Media exclusion and authenticated 404s remain outstanding. No production or Access edits were made by the verifier.

### Historical regression at 07:48 UTC

**Anonymous containment failed on both standard production hosts.** The 07:47 UTC [Access inventory](PREVIEW_SECURITY_REPORT.md#verified-account-inventory) matched the owner policy to a `preview_worker` destination for `fivemdepot`. That scope protects preview deployments only. The earlier 228 challenges document an earlier state and cannot be relied on for current containment. The time and cause of the change are unknown.

At 07:48:40 UTC, four requests per host used no cookies or credentials and did not follow redirects. Both `fivemdepot.com` and the default production workers.dev hostname returned the following first responses.

| Request | Both hosts |
|---|---|
| HEAD / | 200 |
| GET /api/health | 200 with application request ID |
| HEAD /images/products/cayo-perico-bridge-1.webp | 200 |
| HEAD /images/articles/account-and-security.webp | 200 |

None of the eight responses challenged. A second HEAD / at 07:53 UTC still returned 200 on both hosts. No response bodies were saved or media downloaded. HEAD establishes the anonymous success status without determining the returned file contents. Removal remains unverified. No inference about the four version URLs or other paths from this targeted check.

The incident required the owner to restore **All traffic** for the production Worker using the existing owner-only rule without changing the shared policy. Follow [manual setup J](MANUAL_SETUP.md#j-contain-current-exposure-first). Verify anonymous challenges again, then separately verify exclusion and removal. No production write, Access change, cache purge or deployment was performed during this check.

### Historical baseline

**13 December 2026, 03:10 UTC · Anonymous containment PASS on the tested paths. Removal unverified. Production HOLD.**

The owner reported changing the production Worker to cover production and preview URLs, with the FiveMDepot Owner Access email Allow policy, six-hour sessions and no public path overrides. The account Access application list returned zero entries. The tests establish the login challenge independently. They cannot establish policy contents, absence of other exceptions, actual session expiry or behavior for allowed and denied signed-in identities. Verify those in the dashboard and with separate sessions while preserving Access.

The read-only Worker inventory showed one custom domain, the default hostname enabled, version URLs enabled, four versions, no listed aliases and no additional Worker routes across three zones. Windows DNS returned name not found for `www.fivemdepot.com`. The following results cover all six identified HTTPS hosts for `fivemdepot`.

| Production host | Anonymous checks | Result |
|---|---:|---|
| `fivemdepot.com` | 38 | All Access 302 |
| Default `fivemdepot` workers.dev hostname | 38 | All Access 302 |
| Active version `06d22f52` | 38 | All Access 302 |
| Earlier versions `e2470d37`, `d1a0e43b`, `1c65ec1e` | 114 | All Access 302 |
| Total | **228** | **228 Access redirects, zero application responses observed** |

Each host received one GET and one HEAD for each of 19 paths. Requests used no credentials or cookies and did not follow redirects. Every first response was HTTP 302 to HTTPS on a Cloudflare Access login host under `cloudflareaccess.com` with path prefix `/cdn-cgi/access/login/`. None included the application request ID. No response bodies, login links, cookies or query tokens were retained. These samples do not cover every possible path or method.

| Group | Paths tested on each host |
|---|---|
| Storefront | `/`, `/pricing`, `/store` |
| Administration | `/admin`, `/admin/`, `/admin.html` |
| Dashboard | `/dashboard`, `/dashboard/`, `/dashboard/buyer` |
| API | `/api/health`, `/api/store.php`, `/api/v1/admin/categories`, `/api/v2/catalogue/home` |
| Static and SEO | `/css/store.css`, `/js/store.js`, `/robots.txt`, `/sitemap.xml` |
| Restricted media | `/images/products/cayo-perico-bridge-1.webp`, `/images/articles/account-and-security.webp` |

**Media follow-up (C4/C5).** Both paths previously [returned 200](HOSTED_VERIFICATION_REPORT.md#urgent-media-finding) on the apex and default host. At 03:10 UTC all 24 media checks challenged. Access masks the underlying response, including a possible cached 200. No deletion, deployment or purge occurred in this recheck. Keep the full-site challenge in place. Review the deployed revision, manifest, cache and old versions. Require authenticated 404s for both exact objects on every applicable host and artifact evidence of exclusion before closing removal. The two directories still contain 93 Git-tracked files. Site Access does not restrict copies in Git. Review distribution rights and repository exposure separately under [owner actions J](MANUAL_SETUP.md#j-contain-current-exposure-first).

**Separate preview.** The production Worker's version coverage does not establish Access on `fivemdepot-preview`. Version `346bf2c0` remained deployed at 100%, workers.dev and version URLs off, zero routes, custom domains and secrets. Both hostnames returned 404 without an application request ID for GET and HEAD on `/` and `/api/health` (8/8). The expected six binding types and preview variables were present. DB matched the [development UUID](PREVIEW_DATABASE_REPORT.md), 188,416 bytes, exact migrations 0001–0003, zero foreign-key violations and 28 fixture IDs (25 published synthetic, two drafts, one archived). Follow [manual setup L](MANUAL_SETUP.md#l-isolated-catalogue-preview) before any activation. [Cloudflare Worker Access scope](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).

---

## 1. Findings

### Critical

**C1. Database passwords in public git history**
- Where: git history of `config.php` (commits before `5b04395`, e.g. `7fed74b`, `13b24a6`, `dcae442`,
  `7ea8cc4`). There are two distinct non-placeholder values. The repository is **public**.
- Impact: anyone can read them. If the old MariaDB server is reachable, or the same password is reused
  anywhere (Plesk panel, mailbox, hosting account), it can be compromised.
- Status: `docs/DEPLOY.md` tells the owner to rotate. **Whether rotation happened is unknown.**
- Fix: rotate the DB password, and any account sharing it, now. Optionally rewrite history
  (`git filter-repo`) and force-push. That does not remove copies already cloned or forked, so
  rotation is the real fix. Enable GitHub secret scanning and push protection.

**C2. Seeded admin account with a publicly documented default password**
- Where: `database.sql`, the "Default admin" block. A comment states the password next to the hash.
- Impact: if this seed was imported into production and the password was never changed, anyone can
  log in as ADMIN. That gives full catalogue, order, user and settings control, and lets them point
  downloads at arbitrary URLs.
- Fix: confirm the production admin password was changed, or disable that account. Remove the
  password comment and the seed from any future schema. Bootstrap the first admin with a one-time
  CLI/secret-based flow instead.

**C3. Payment channel conflicts with the Cfx.re Platform License Agreement**
- Cfx.re's official docs say Tebex is "the exclusive monetization partner of FiveM" and that "the
  use of any other platform or payment provider is prohibited and is a violation of the Platform
  License Agreement."
- The code sells FiveM content (and subscriptions unlocking it) through Lemon Squeezy.
- Impact: risk of PLA enforcement against the owner's Cfx.re accounts and servers; risk of payment
  provider termination.
- Fix: route FiveM product sales through Tebex (the brief's target). Keep any non-Tebex provider
  only for clearly non-FiveM services, and only after legal confirmation. This audit is not legal
  advice. Get the PLA text (fivem.net/terms) reviewed.

**C4. Unverified redistribution rights for the catalogue**
- Where: `migrations/010_products.sql` (24 products) and `018_paddle_review.sql`.
- Examples: "NoPixel 4.0 Clone" and "NoPixel-inspired" server packs; a mansion named after a film
  character that credits four other authors; a 500+ "debadged" vehicle pack with 159 engine sounds;
  17 GB clothing packs; "open source" phone scripts sold for money; full server packs bundling
  many third-party jobs, MLOs and vehicles.
- Migration 018 renames products specifically so a payment reviewer does not see third-party brands.
- Impact: copyright and trademark exposure, DMCA takedowns, Tebex/Cfx.re and payment-provider bans,
  Rockstar/Take-Two policy violations.
- Fix: unpublish every product without a documented licence (author, licence type, proof). Sell only
  original work or assets with written redistribution rights. Add a `licence`/`provenance` record per
  product in the new schema, plus an admin checklist that blocks publishing without one.

**C5. Production deployment: no backend, possible auto-deploy from `main`**
- Observed: the live domain is served by Cloudflare static assets, and all `.php` paths return 404.
  The store, login, checkout, dashboard and admin APIs do not work. `dashboard/buyer.html` returns
  404. The repo has no wrangler config.
- Impact: customers may see a storefront that cannot sell or deliver. Existing buyers cannot reach
  their library. If Workers Builds deploys `main` automatically, any push to `main` goes live
  untested.
- Fix: confirm the Cloudflare project's build settings. Use a **non-production branch / preview
  environment** for all new work. Add branch protection on `main`. Decide whether to show a
  maintenance notice until the Worker backend exists.

### High

**H1. Pre-account takeover via OAuth email linking**
- Where: `core/google.php::google_find_or_create_user`, `core/discord.php::discord_find_or_create_user`.
- Scenario: an attacker registers `victim@example.com` with a password (no email verification).
  Later the victim signs in with Google/Discord using that email. The OAuth identity is linked to
  the attacker-created account, and the attacker still knows its password, so both share the
  account and its purchases.
- Fix: require verified email before any password account can be linked. When linking to an
  unverified account, clear its password and sessions, or refuse and require email verification.

**H2. Subscription entitlement granted by email match, without email verification**
- Where: `core/subscriptions.php::user_subscriptions` (`… OR LOWER(c.email) = LOWER(?)`).
- Scenario: someone registers a site account with the email of a paying subscriber who has no site
  account yet, and inherits their plan's downloads.
- Fix: grant entitlements only through an explicit account link (checkout custom data), or by email
  **after** verification.

**H3. Webhook records the event before fulfilment, so paid orders can be lost**
- Where: `api/pay/lemonsqueezy-webhook.php`. `record_payment_event()` (INSERT IGNORE) runs before
  `fulfil_order()`. If fulfilment throws (DB blip), the 500 response triggers a retry, the retry hits
  "duplicate", and the order is never delivered.
- Fix: record the event and fulfil in one transaction, or mark the event `processed_at` only after
  success. Carry the same rule into the Tebex webhook design.

**H4. Account lockout abuse and weak brute-force throttling**
- Where: `auth/login`. The per-account lock after 5 failures can be triggered by anyone, which locks
  out any known email for 15 minutes, repeatedly. The other rate limit is stored in the session, so
  dropping the cookie bypasses it.
- Fix: throttle per IP and per account in shared storage (D1, a Durable Object, or the Workers Rate
  Limiting binding), use progressive delays, and avoid hard lockouts that attackers can trigger.
  Consider Cloudflare Turnstile on login and register.

**H5. No email verification and no self-service password reset**
- Recovery is "contact support on Discord", which invites social-engineering account takeover and
  makes H1 and H2 possible.
- Fix: verified-email flow with single-use, expiring, hashed tokens; reset flow that revokes all
  sessions.

### Medium

| ID | Finding | Where | Fix |
|---|---|---|---|
| M1 | Absolute URLs (OAuth `redirect_uri`, checkout `redirect_url`, webhook URL shown in admin) are built from the client `Host` header | `site_root_url()` | Always use the configured canonical origin |
| M2 | No Content-Security-Policy, no HSTS; inline scripts in every page | `.htaccess`, HTML | CSP (nonce or hash), HSTS, Permissions-Policy, set from the Worker |
| M3 | `ON DELETE CASCADE` from `users` to `orders`/`products` erases financial and catalogue records | `database.sql` | Soft-delete users; `RESTRICT` on financial FKs |
| M4 | Promo `max_uses` checked at order time, incremented at fulfilment, so concurrent orders can exceed the limit | `price_cart`, `fulfil_order` | Reserve the use atomically (conditional UPDATE) |
| M5 | Download expiry setting is not enforced (`download_codes` unused); downloads are unlimited and unsigned | `account/download` | Time-limited signed download URLs, per-user download logging, abuse limits |
| M6 | 24 h sessions, no revocation on password change, no "sign out everywhere", PHP file sessions | bootstrap | Server-side session table, revoke on password, email or role change |
| M7 | Personal data hard-coded as defaults in a public repo (an individual's legal name, city, a Gmail address) | `core/catalog.php`, `config.php` | Move to settings or secrets; decide what is meant to be public (see MANUAL_SETUP) |
| M8 | Product file may be any external https URL, so the download endpoint redirects anywhere (admin-controlled) | `product_payload` | Allowlist storage hosts; prefer R2 |
| M9 | Archive uploads (up to 200 MB) are only MIME-sniffed; no malware scan or integrity hash | `save_upload` | Store a SHA-256 per file, show it to buyers, scan before publishing |
| M10 | Direct requests to `api/v1/*.php` files (outside the router) can fatal-error and may leak paths if `display_errors` is on at the host | `api/v1/*` | Not reachable on Workers; in PHP, deny direct access |

### Low

- LIKE wildcards in admin searches are not escaped (performance only, admin-only).
- `GET` endpoints write counters (`docs` views, downloads), which bots can inflate.
- `rel="noopener nofollow"` is added, but `ugc` is missing for user content.
- No `security.txt`; no dependency or SAST tooling (there are no dependencies, which is a plus).

## Local identity platform notes (Phase 4F, 14 December 2026)

The [4F disposition](PHASE4F_IMPLEMENTATION_REPORT.md) covers synthetic local testing only.
Hosted authentication and provider activation remain blocked.

## 2. Controls that are already good (keep them in the port)

- Prepared statements everywhere (PDO, emulation off). No SQL built from strings in v1, and dynamic
  `ORDER BY` uses an allowlist.
- CSRF token required on every non-GET v1 route. Session ID regenerated on login. HttpOnly and
  SameSite=Lax cookies; `session.use_strict_mode`.
- bcrypt via `password_hash`, with `password_needs_rehash`.
- Role re-read from the DB on each request; bans take effect immediately; at least one admin always
  kept.
- Prices always computed server-side; the webhook checks variant and paid amount before
  fulfilment; fulfilment is idempotent with `FOR UPDATE`.
- Webhook HMAC verified with `hash_equals` on the raw body; test/live mode isolation; out-of-order
  protection via `provider_updated_at`.
- Test-mode payments can never unlock real downloads for non-admins.
- Upload MIME sniffing, random names, no-exec and deny `.htaccess`, `realpath` jail on streaming,
  private file paths never sent to clients.
- Allowlist HTML sanitiser (scheme checks on href/src; `target=_blank` with `noopener`).
- Frontend escapes interpolated values (`esc()` in `store.js`, `h()` in admin). No XSS was confirmed
  in spot checks. A full DOM-XSS review is still pending (TASK_TRACKER).
- Generic error messages to clients; details go to `error_log`.

## 3. Files containing sensitive configuration

| File | In git? | Contains | Action |
|---|---|---|---|
| `config.local.php` | No (ignored) | DB, Google, Discord, Lemon Squeezy, SMTP secrets (on the old server) | Retrieve values only to rotate/move them; never commit |
| `config.php` | Yes | No secrets now. Historical DB password in history. Personal email default | Rotate (C1); review PII (M7) |
| `database.sql` | Yes | Seeded admin + documented default password; base schema | C2 |
| `core/catalog.php` | Yes | Personal legal name and city as fallback defaults | M7 |
| `core/plans.php` | Yes | Lemon Squeezy **test** variant IDs (not secret) | Becomes obsolete with Tebex |
| `.env.example`, `config.local.example.php` | Yes | Placeholders only (verified) | Replace with `.dev.vars.example` |
| `migrations/009_paddle.sql`, `019_lemonsqueezy.sql` | Yes | Business-detail seeds and legal text | Review for PII before reuse |
| git history: `.env.example` (Paddle) | Yes | Placeholder keys ending in `xxxx` (verified, not real) | None |
| `.htaccess` | Yes | Deny rules (not secret) | Port to Worker |

## 4. Security requirements for the new platform

See MASTER_PLAN §5. In short:
- All secrets in Worker secrets.
- Hashed session tokens in D1.
- PBKDF2 password storage with legacy bcrypt verification.
- Verified email before linking.
- Shared-storage rate limits and Turnstile.
- Strict CSP and HSTS.
- Signed R2 download URLs.
- Tebex webhook HMAC verification plus IP allowlist, with idempotency committed only after success.
- Least-privilege admin with an audit log.
- A licence record required before a product can be published.
