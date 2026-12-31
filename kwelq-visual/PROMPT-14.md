# KWELQ — PROMPT 14 COMPLETION REPORT

20 December 2026 · develop · Defensive security, privacy and production readiness

**Release decision — HOLD.** No application qualifies for public static release. Protected preview, administration, commerce, external delivery and real intake remain blocked. Prompt 15 can be planned as a separately authorized local remediation phase. It has not started.

Reviewed [Prompt 13](PROMPT-13.md), [the tracker](../docs/project/TASK_TRACKER.md), [repository rules](../AGENTS.md), [master plan](../docs/project/MASTER_PLAN.md), [migration plan](../docs/project/MIGRATION_PLAN.md), [security audit](../docs/project/SECURITY_AUDIT.md), current code, manifests, local tests and historical evidence. The earlier KM04.2 review concerned a different candidate. Its unresolved release gates carry forward. No remote state was inspected. All interactions used isolated synthetic inputs, existing local fixtures and disabled delivery paths.

## Release readiness matrix

The status describes the named scope. A successful local test grants no publishing authority.

| Application or capability | Status | Local evidence and outstanding gate |
| --- | --- | --- |
| Agency services, demonstrations and draft checker | Locally verified | Closed read-only Worker, 16 pages. Disabled enquiry fields and local-only drafts. Approve content, media, contact route and privacy language. |
| Store category directory and N3X | Locally verified | 34 pages, directory search, category navigation and closed product routes. No public listings, checkout or delivery. Review game branding, provider and distribution rights. |
| Docs | Locally verified | Seven pages. Guides, navigation and search use the closed public graph. Approve technical content and recheck entitlement boundaries before product documentation. |
| Support help centre | Locally verified | Nine pages. Public help is separate from tickets and appointments. Verify contact ownership and support scope. |
| Public static publication across the four apps | Blocked | **Ready for public static release — none.** Current output depends on Worker routing, headers and allowlists. The assets directory alone is incomplete. Resolve common release gates and obtain a separate publication decision. |
| Kwelq protected preview | Requires production configuration | Default 403 including assets. Synthetic signed claims tested. Needs approved Access trust, policy, revocation and alternate-origin checks. Hosted exposure remains blocked. |
| Private dashboard, project scope, pricing, assignments and decisions | Locally verified | Synthetic owner sessions only. Tests cover both sites, manual decisions, accepted developer rosters, history, stale writes and denial. No deployable owner identity service. |
| Production authentication, MFA and owner sessions | Blocked | Verify trusted identity, WebAuthn enrollment and recovery, session revocation, CSRF, role changes, site membership and access logs end to end. |
| Agency intake and replies | Requires production configuration | Separate server routers and synthetic D1/SQLite, capture-only transport. Dedicated database, real authorization, abuse controls, consent, erasure and approved delivery remain prerequisites. |
| Agency and Store recruitment and private CVs | Blocked | Fictional PDF and link handling verified. Real data requires private objects, quarantine, scanning, controlled viewing and tested deletion. |
| Service and product reviews | Requires production configuration | Local moderation, proof checks, response authorization and ratings verified. Authoritative service and purchase evidence, revocation, privacy review, appeals and abuse limits are outstanding. |
| Support conversations and meetings | Requires production configuration | Client and owner access, history, time zones and conflict prevention verified. Needs persistent authenticated storage, approved scheduling, retention and notification policies. |
| FiveMDepot Worker compatibility | Locally verified | Legacy build, Worker and selected Node suites passed. Legacy production, managed preview and migration approval remain separate. |
| Product distribution, payments, downloads, AI and future hosting | Blocked | Prior rights, provider, recovery, consent and commercial holds continue. No automation or new service enabled. |
| Cloudflare state, GitHub protections, real identities and backups | Unverified | Requires separately authorized issuer, platform and independent recovery evidence. Local files cannot establish their current state. |

## Findings and fixes

1. **Public package verification.** The individual `apps/build.mjs verify` path checked output and file integrity but relied on a separate test for deployment settings. Build and verify now require the exact closed per-site profile before processing output. It includes the registered name, entry point, compatibility date, scoped asset path, Worker-first handling, disabled development and preview URLs, no extra routes, bindings or variables, and the matching verification command. Errors omit configuration content. Tests cover each of five valid profiles and 65 rejected synthetic configurations, including malformed input. Future configuration changes require explicit review of the profile. No live configuration changed.
2. **Log minimization.** Eleven synthetic field names escaped the former key-based fallback, including user IP, CV fields, document, private notes, request/response bodies, a signed URL and Access assertion metadata. The Worker logger now masks these and related headers, attachments and contact fields. Absolute HTTP(S) links in strings and error messages are replaced. Tests exercise nested fields, inherited logger context, ordinary metadata and error output. No actual disclosure was observed. Redaction cannot guarantee removal of arbitrary free text. Keep payloads out of logs at the call site. The request logger uses route templates, status, method, duration and error category. Root observability is locally enabled at sampling rate 1. Review platform request metadata, visibility and retention independently.
3. **Preserved output differs from the tested candidate.** All five existing app dist manifests differed from the fresh isolated manifests. Store had 16 assets versus seven expected, preview 17 versus eight, Docs and Support four versus five each and Agency six versus six with different manifests. These counts establish drift only. All five fresh manifests matched Prompt 13 byte for byte. Do not serve, merge or publish older outputs, caches or scratch directories. Existing exports were preserved.
4. **Publication gap.** Local Git lists zero tracked files under `apps/`, `kwelq-admin/` and `kwelq-visual/`. Agency migration 0032 and its server files are also untracked. The workflow, package manifest and root Wrangler configuration already had pending edits. A clean checkout cannot be assumed to reproduce this work. Prepare a reviewed, minimal inventory for independent verification. Exclude private data, inventories, historical secrets, local tools and test artifacts from public outputs. Do not publish the working tree wholesale.

## Security and privacy boundaries

- **Public apps.** [Site handler](../apps/site.ts) checks origin, GET/HEAD, search shape, size and duplicate keys. It uses escaped rendering, a positive asset list, no-store, noindex, no-referrer, nosniff, restrictive CSP and frame denial. Private paths and public writes were rejected. The separate [preview router](../apps/route.ts) rewrites only supported site paths after the Access check. The protected preview requires signed app claims, matching issuer and audience, expiry/time checks, unique keys and a reviewed trust window of at most 24 hours. This app-level check alone does not prove owner authorization or MFA.
- **Owner and identity.** [Owner harness](../kwelq-admin/recruitment-local.mjs) uses isolated browser contexts, top-level document bindings, trusted synthetic principals and workspace checks around operations. [Inbox](../kwelq-admin/intake.mjs) checks principal identity and role and scopes records by site. The older local console has hashed session lookup, a Secure HttpOnly Strict host cookie, 30-minute idle and four-hour absolute limits. It is separate from the synthetic dashboard. The FiveMDepot session store uses token digests, security versions, revocation and rotation. Its host cookies use Secure, HttpOnly and SameSite=Lax. Customer limits are 24 hours idle and seven days absolute, staff 30 minutes and eight hours, restricted flows 15 minutes and one hour. Existing staff WebAuthn controls are not wired into the Kwelq harness. No real login or alternate-origin test occurred.
- **Requests.** [Agency routers](../worker/src/routes/agency-enquiries.ts) require explicit readiness, trusted origin and same-origin metadata, JSON up to 24 KiB, request limits and strict schemas. Separate owner commands require Owner, Agency membership and CSRF. Submission has a form header, consent, duplicate fingerprint, idempotency and transaction checks. Scope, pricing, replies, retries and assignments remain manual. Keep ambiguous mail results on hold. The local seven-day expiry hides records. Physical deletion of enquiries, history, outbox and backups still requires an approved process. The 30-day quick briefs are a separate model.
- **CVs.** [Recruitment policy](../kwelq-admin/recruitment.mjs) requires consent, synthetic fields and either no attachment, an inert example link or one exact fictional PDF under a 2 MiB ceiling. Links are never fetched. Separate SQLite storage, explicit owner viewing, view audit and 30-second or background concealment were verified locally. Decisions clear attachments, notes and contact fields. Acceptance retains only roster fields and rejection clears the profile. Defaults are 30 days pending or reviewing, 90 accepted and seven declined. Each is configurable from 1–365 days. Expiration runs on access or explicit purge, with cascading deletion. Required before live data are scheduled erasure, tested backup expiry, private storage encryption, file quarantine, authorized reads, revocation and minimum audit retention. SQLite deletion is not proof of complete erasure.
- **Reviews.** Strict acknowledgement and consent, duplicate and contact checks, private notes, workspace-scoped manual decisions and current subject-specific evidence precede public projection. Only eligible approved rows count. Public cards omit author IDs, contact and notes. Withdrawal, hidden status, proof loss and 30-day expiry affect eligibility. The public builds have no live submission endpoint.
- **Support.** Tickets and meetings are scoped to the requester or site owner. Owner approval, rejection and proposed changes are explicit. Client agreement returns a proposal to pending. A shared conflict check reveals no other booking details. Retention is 30 days after the later of activity or stored meeting end. Approve a booking horizon and retention for rejected or distant proposals before accepting real contact details. Calendar and messaging integrations remain off.

## Configuration inventory and approvals

Names below are taken from source or explicitly labelled as proposed. No credentials, production values or provider state were inspected.

| Boundary | Names and required evidence |
| --- | --- |
| Kwelq public Workers | `ASSETS` only. Four separate app configs and `apps/preview.jsonc` use `dist/index.js` and `dist/assets` with no current routes, services, D1 or R2. Approve origin ownership, redirects, headers, rollback package, cache policy, contact destination and content. No public indexing change authorized. |
| Kwelq preview | `ACCESS_TRUST` is an optional server object with `issuer`, `audience`, `reviewedAt`, `validUntil` and `keys`. Verify Access application membership, trusted issuer, key refresh, MFA, session removal and all host mappings. No trust values supplied. |
| Agency | Adapter names `AGENCY_DELIVERY`, `AGENCY_FROM`, `AGENCY_NOTIFY_TO` and `BREVO_API_KEY`. Proposed only per [enquiry plan](../kwelq-admin/AGENCY-ENQUIRIES.md) are `AGENCY_DB`, `AGENCY_RETENTION_DAYS`, `AGENCY_ACKNOWLEDGE` and `AGENCY_INTAKE_ENABLED`. A reviewed server composition must supply origins, readiness, session, rate limiter, roster and transport. Verify mailbox ownership, routing and sender authentication. Migration 0032 currently participates in the legacy test chain. Approve database targeting and rollback before any migration. |
| Private workflows | No production session, applicant object-store, review proof, support or calendar binding names are defined for this harness. `retentionDays.pending`, `retentionDays.accepted` and `retentionDays.declined` are code options. Specify service ownership, distributed limits, account recovery, consent versions, retention and privileged access review before wiring. |
| FiveMDepot | `ENVIRONMENT`, `SITE_ORIGIN`, `LOG_LEVEL`, `CF_VERSION_METADATA`, `ASSETS`. Development has `DB` and `REGISTER`. The named preview declares `DB`, `workers_dev` true and `preview_urls` false. The base and PR preview declare no D1. Keep these separate from Kwelq. Review alternate hosts and Access before any preview. |
| FiveMDepot hosted identity | Preview-only `HOSTED_IDENTITY`, `RP_ID`, `TRUSTED_ORIGINS`, `OAUTH_CALLBACK_ORIGIN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ACCESS_OWNER_SUBJECT`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `TURNSTILE_SITE_KEY`, `GOOGLE_CLIENT_ID` and `DISCORD_CLIENT_ID`. Server secrets are `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY`, `EMAIL_API_KEY` and `RESEND_WEBHOOK_SECRET`. `PURGE_MODE` remains count-only. The hosted validator refuses production. `IDENTITY_MODE` is for the separate local mock. |
| Commerce | `COMMERCE_ENABLED`, `COMMERCE_DATA_EPOCH`, `TEBEX_STORE_IDENT`, `TEBEX_PROJECT_ID`, `TEBEX_USE_MOCK`, `TEBEX_SECRET_KEY` and `TEBEX_WEBHOOK_SECRET` belong to the older Worker. `REGISTER` is required for sales and `FILES` is private test storage. Do not activate. The Kwelq classification model supplies no live Stripe or Tebex destination. |

### Licensing and publication

- Preserve the [payment routing decision](../docs/project/KWELQ_PAYMENT_ROUTING.md). Only eligible and independently approved services or digital products may be considered for Stripe. Designated and Cfx-governed items remain Tebex-only. All 29 paid packages and both free records are excluded from public bundles. Confirm owner, seller, platform, licence, provider, destination, fulfilment and refund evidence per item. MP34B remains on hold.
- Employment for LB Phone v1.2.0 remains a third-party FiveM free script credited to Mr-Dx-DEV. The local record says MIT and flags a missing root licence in the archive and outstanding UI/font notices. Devyn Backitems remains a GPL-3.0 community fork with upstream attribution and distribution checks pending. Keep game captures, marks and uncleared media withheld. Only allowlisted Agency art, shared and Store fonts and accompanying licence files enter these builds. File hashes alone do not establish usage rights.
- The local workflow has read-only contents permission, action commit pins, checkout credential persistence disabled and package checks. It also contains installation and deployment dry-run steps outside this task. Verify repository visibility, branch rules, CI permissions, build triggers, ignored outputs, secret scanning, dependency provenance, clean inputs and rollback independently. No remote CI or policy verification was performed.
- Lockfile v3 contains 316 package entries excluding the root, all with registry URLs and SHA-512 integrity metadata. The 235 present package paths matched locked version metadata. All 81 absent entries were optional. All 13 direct development and runtime packages matched locked versions. The lock lists install scripts for esbuild, fsevents and workerd. Node v26.13.0 was available, while `.node-version` specifies 22. Browser tests use separate existing ignored Playwright and axe tooling. Offline checks cannot establish package provenance, byte integrity, current advisories or clean CI reproducibility.

## Seven workerd diagnostics

[Prior attribution](../docs/project/MP34B_ACCEPTANCE.md), [KM04.1](../docs/project/KWELQ_KM041.md), local KM04.2 `results/diagnostics.json` and the seven matching lines in `.wrangler/km02e/regression.log` agree. [The runner](isolate.mjs) now separates individual cases and counts `broken.inputGateBroken` per process without retaining raw test messages. Repeat runs before and after the logger change agreed.

| Current Worker group | Passed | Diagnostics | Isolated observation |
| --- | ---: | ---: | --- |
| identity-review | 16 | 1 | Direct incomplete token claim reproduced one. The token stayed unconsumed. |
| account-lifecycle-seals | 13 | 5 | One each for a bare completion marker, incomplete request, incomplete cancellation, incomplete purge and attempted removal of a referenced operation. |
| account-seals-upgrade-lifecycle | 5 | 1 | First two setup tests produced zero. Adding the third test with an unsealed purge produced one. Restricted access persisted. |
| Remaining 92 files | 1,151 | 0 | Independent run excluding the three files. |
| Whole suite | 1,185 | 7 | Same count in the unfiltered run. Focused subsets overlap and are not additional passes. |

These are consistent with deferred foreign-key rejection in synthetic rollback tests. Checks retained restrictions and verified foreign keys, with a successful SQLite quick check in the lifecycle suite. No persistent corruption, successful unauthorized transition or independent release blocker was demonstrated by these messages. The internal workerd cause and hosted D1 behavior remain unverified. Do not suppress the diagnostics. Investigate any count change, successful-path occurrence, lost restriction, failed rollback or integrity discrepancy before proceeding.

## Verification and evidence

Root and app type checks, lint and 16 syntax checks passed. All 81 integrated tests, four packaged app tests and 1,185 Worker tests passed. Legacy Node passed 63 in 11 files with two excluded. The closed verifier exercised 66 pages, 245 checks and 110 internal targets with zero outbound requests. All five private Chrome scripts passed, including 116 layouts, 108 accessibility scans, six client cases and owner reopening. No new functional regression observed.

```powershell
$env:npm_config_offline='true'; $env:npm_config_update_notifier='false'; npm.cmd run typecheck; if($LASTEXITCODE){exit $LASTEXITCODE}; node node_modules/typescript/bin/tsc -p apps/tsconfig.json; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run lint; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run check-js-syntax
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs kwelq-admin/owner.test.mjs
node kwelq-visual/isolate.mjs apps
node kwelq-visual/isolate.mjs workers
node kwelq-visual/isolate.mjs legacy
node kwelq-visual/isolate.mjs diagnostics
node kwelq-admin/owner-browser.mjs
node kwelq-admin/recruitment-browser.mjs
node kwelq-admin/reviews-browser.mjs
node kwelq-admin/support-browser.mjs
node kwelq-admin/enquiry-browser.mjs
```

The isolation commands above omit the console-only output filtering used in [Prompt 13](PROMPT-13.md). The ignored scratch outputs retain the runner's `prompt13-` prefix. Final runs include `apps-pH1qZJ`, `workers-Wn5zfq`, `diagnostics-QcDatF` and `legacy-GpiJG3` under that prefix. Existing aggregate root build/check, hosted dry-run suites, legacy seed and credential-dependent labs remained excluded. The Git ignore check was repeated separately for 11 sample paths and four output paths. No downloads, installation, credentials, real user records, outbound communication, cloud or GitHub changes, staging, commits, pushes, deployment or destructive cleanup.

## Remediation priorities

1. **P0 — retain the hold.** The prior local KM04.2 assessment lists two Critical and ten High findings open. Require issuer and custodian evidence for historical database credential retirement, administrator seed disposition, replica and session invalidation, NextAuth trust, provider keys, historical hosting and repository exposure. No finding was closed by this review.
2. **P1 — establish release custody.** Prepare an owner-approved minimal source inventory, independent trusted build and dependency verification on the pinned runtime, protected CI and branch review, clean artifact comparison, restore drill and a verified rollback target. Keep protected preview and assistant/service access gated.
3. **P1 — establish production privacy and identity.** Obtain owner, security and privacy approval for MFA, role revocation, workspace separation, logs, consent, abuse controls, restricted uploads, deletion and backup retention. Verify denial and recovery in an independently authorized environment.
4. **P1 — resolve distribution rights and operations.** Obtain content, legal, provider, support channel and item-level rights approvals. Require distinct owner authorization for any publication, hosting, production activation or release.

## Exact changed files

- `apps/build.mjs`
- `apps/public.test.mjs`
- `worker/src/lib/logger.ts`
- `worker/test/workers/logger.test.ts`
- `kwelq-visual/isolate.mjs`
- `kwelq-visual/PROMPT-14.md`
- `docs/project/TASK_TRACKER.md`
