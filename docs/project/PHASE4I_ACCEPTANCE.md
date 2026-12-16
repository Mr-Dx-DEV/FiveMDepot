# Phase 4I acceptance review | 15 December 2026

## 11A engineering return | 16 December 2026

**HOLD for independent review.** [Engineering evidence](PHASE4I_IMPLEMENTATION_REPORT.md) and the private package in `.wrangler/11a/` supersede earlier implementation claims. Review eligibility and disposition belong to the owner and independent reviewer. Keep the six acceptance criteria below in force. Require separate evidence for certificate-bearing authenticators and the remaining manual accessibility checks. Do not infer any hosted change from local shipping tests.

## Prompt 8 diagnostic hold

**15 December 2026 · HOLD.** The owner limited this session to diagnostics. No independent disposition or acceptance. The [assignment](PHASE4I_INDEPENDENT_ACCEPTANCE.md), [implementation summary](PHASE4I_IMPLEMENTATION_REPORT.md) and [final report](../../PHASE4I_FINAL_REPORT.md) are implementer claims. Their completion and readiness statements conflict with the current files and browser results. Use the [single remediation assignment](#one-remediation-assignment) below. Earlier diagnostics and remote snapshots are historical.

### Candidate identification

Local develop at `a11c3d180a98b75268e9b2c80046e5d9e1b0c3dd`, empty index diff. All five supplied hashes match. The complete freeze is missing (TBC). The final report counts staff.html twice and omits runtime paths including auth-api.js, Worker routing and Wrangler configuration. A build count cannot establish source identity.

Observed runtime delta below, sorted by repository path. Four tracked edits (auth.html, asset-policy.mjs, app.ts, wrangler.jsonc) and eight untracked additions. SHA-256 of UTF-8 lines with two spaces and final LF is `9cd0ef3cac33023abfd94c61ee5c877eaf655fff108931ff8f46c3d354285824`. With CRLF normalized to LF before file hashing it is `8d4509c8cbc27f6d89f27e423f646afc0ab351e34e1e482b1966c5387ba7815c`. Checked all twelve against Git clean content. These identify diagnostic inputs only.

```
b9d6970d792dea9367ab85b3ac1c904222f92b445d7d23d86957cebbbfb65b5f  account.html
611cc8867d0630c73de6b58cc0dda15e58232e1093b89f78889c62a2b2df7909  auth.html
1ec3f25669715ed0d1f16b11f8902495a877b144ec4f00059237595cf802ddf4  js/account-new.js
d52af3967ddba23e25152ab68cdf48519bfa328384f549ac073c7c2b126b0b97  js/auth-api.js
4c70f99570b28748e6fe33148b9b12ce5d6ac7b553bacdffe66e29b5f4ecd4a3  js/auth-client.js
d0fbd271f6b37afd815b0783d59d04aff534ef43b674a71a6a4989f0ade34ad1  js/auth.js
a8d0ce63b68e1b883aa8ebd66b5293be6a1d1319a8a0fa39fff1b87d3f5b50f7  js/staff-auth.js
c91f6031d25b5352739848cbe0d8c278db3008345c29f0bc7b024a6592402d41  scripts/asset-policy.mjs
88e035b6d8bffdabd46b9e46da7dea1b6247c0ee1f62f4fd0e8e08c651465883  staff.html
fbf6aabdd76b9beb83c23ee4568f57399168827cb8a997731ea20fc6fc27b841  worker/src/app.ts
0597b69f655e5826851ffe61e2fe78fcd38660d440523c5c821f6b62bcce3692  worker/src/routes/auth-page.ts
ab52daa48ff9cf80e6ecf0ead51d14a413213a6aa776dc43bfcc701789915341  wrangler.jsonc
```

Other intake changes outside that digest, preserved separately from runtime scope

- Five tracked project docs (MANUAL_SETUP, NEXT_PHASE_HANDOFF, PHASE4G_IMPLEMENTATION_REPORT, PHASE4_APPROVED_DECISIONS, TASK_TRACKER). Five untracked project docs (PHASE4G_WINDOWS_CI_FIX, PHASE4H_IMPLEMENTATION_REPORT, PHASE4I_ACCEPTANCE, PHASE4I_IMPLEMENTATION_REPORT, PHASE4I_INDEPENDENT_ACCEPTANCE).
- Five commerce and ten implementation-readiness design files, PHASE4I_FINAL_REPORT.md, one memory file and test-results.txt. Do not bulk-stage. Require explicit inventory of documentation and tests at the next freeze.

### Local evidence and limitations

Windows Node 22.24.0, npm 11.20.0. One full `npm run check` exited 0 including typecheck, lint, build and 652/652 tests in 74 files (Vitest 24.28 s). Seven recurring workerd inputGateBroken diagnostics remain unexplained. No changes in backend identity, migrations, lockfile or tests. Existing isolated coverage passed. No new UI or policy regression tests establish integrated controls.

Disposable local Wrangler D1 applied through 0018 with empty replay. Local SQLite readback verified 18 ledger rows, integrity ok, zero FK violations and nine synthetic products. A combined Wrangler PRAGMA request returned SQLITE_AUTH. Both local builds and explicit asset verification passed 81 files. Production and preview asset-manifest.json SHA-256 respectively `cb861aec6e60899e134c153da37210e86338c9d90987fca9d8f76e93536be3ee` and `514ffcbed1203152699c468b94770add0dc97dd830d915a5f1931d3d216602af`. Preview-only Wrangler dry run passed with the auth page router present, no identity route or staff module markers found. Both builds include unfinished UI and a fixed synthetic challenge. No remote checks, CI, publication or deployment in this diagnostic.

Chrome 159.0.8154.59 against the actual development Worker on loopback, no env files, external requests blocked, reduced motion requested. Repeated with the seeded database. Catalogue nav changed from 500 to 200 while identity failures persisted. Used synthetic email, display name and fragments. Reviewed screenshots and network, focus and page errors. Local reproduction script, logs and six 390 px captures in ignored `.wrangler/mp8/` (run.cjs, run.log, check.log and PNGs). No injected identity cookies or mocked browser success.

| Area | Reproduced evidence against the handoff |
|---|---|
| I1–I2 routing | GET and HEAD /auth, /account and /staff 200, .html aliases 307, /dashboard/buyer 200. Unknown auth and staff samples 404. Auth/account use no-cache, staff public revalidation without noindex. All three lack enforced CSP and use strict-origin-when-cross-origin. Staff and aliases missing from Worker-first additions. Proof errors lack required protections. Both OAuth callbacks and v2 auth/session, account/profile and admin/session 404. Customer API and callback denials have strict headers, admin/session lacks enforced CSP and no-referrer. Shipping API isolation remains, but no working local identity mount. |
| I1–I2 client | auth-client.js reads Store.esc before store.js on auth. AuthAPI absent. Account overwrites the client with auth-api.js. Synthetic fetch probes with a session CSRF value found missing CSRF on registration and no refresh on 419. The second client also threw on currentSessionPromise and reread a 409 body. Both attempt manual Cookie headers. |
| I3–I5 | Password forms remain. Login reported service unavailable. Registration triggered POST /api/v1.php 503. All three pages requested PHP. /auth/verify, /auth/sign-in and /auth/reauth returned 404 with fragments retained in both themes at 390 px. Google Fonts requests were blocked. auth.js reads query proofs despite clearing the hash, passes the offered provider on confirmation, routes login to verifyEmail, omits the rebind challenge and hardcodes consent versions. No proof of real leakage or successful adoption. |
| I6–I9 | Profile GET/PATCH, identities, sessions and profile/sessions deep links 404. Browser exposed a consumed response body error. Account tabs threw showTab and left Profile visible. Source retains fabricated ID copying email, prohibited Google link, wrong deletion routes in auth-api.js, downloadUrl and reauth token assumptions and immediate deletion after confirmation. |
| Staff | Blank below navigation, no visible login. Customer session 404. staff-auth.js calls customer reauth and confirm instead of /api/v2/admin/session. Missing MFA and recovery form targets, duplicate staff-error IDs and no WebAuthn ceremony. No evidence of privilege granted. |
| I10 | Light and dark × 320/390/768/1280 × three pages gave 24 renders without document overflow. First Tab reached a promotion, ArrowRight stayed on login/profile, account and staff lacked visible h1, inputs measured 13.33–14 px. |

Authenticated flows, captured mail, provider callbacks, grace, virtual and physical factors, Access interruption, multi-tab, Firefox, touch, zoom, contrast, forced colors, dialog focus and assistive technology remain unverified. Keep all AUTH IDs open. The [owner checklist](MANUAL_SETUP.md#authentication-and-test-store-owner-checklist) remains conditional on closure. No 4J or Phase 5 entry.

## Entry diagnostic

**Owner GO for local entry only. Acceptance HOLD.** Use [green 4H base](PHASE4H_IMPLEMENTATION_REPORT.md#final-closure) `a11c3d180a98b75268e9b2c80046e5d9e1b0c3dd`. Preserve account.html, js/account-new.js, js/auth-api.js, js/auth.js, scripts/asset-policy.mjs, worker/src/app.ts, worker/src/routes/auth-page.ts and wrangler.jsonc in this order. Relative to 7C only auth-page.ts changed, now SHA-256 `0597b69f655e5826851ffe61e2fe78fcd38660d440523c5c821f6b62bcce3692`. Eight-path raw manifest `f9b9cbd93c7b5f733ee6eaa5d4dd1ad7ee788bb34ad6f3c6c42a81bf097e708b`, LF `d9665ae12562601b9e0a203dede394df8a2cfff161806fde4d76705848dfe9a3`. Diagnostic only.

- Mixed typecheck passed. An isolated overlay built 78 assets. Local development Worker with no env files started, health returned 200. /auth and /account returned 200 with no-cache and strict-origin-when-cross-origin. Both .html aliases returned 307. Verify, sign-in, reauth, account/profile, staff, Google callback and auth session returned 404. Keep disabled APIs in shipping and provide intentional local routes.
- Repeated static Chrome 159 smoke test with external traffic blocked and unavailable endpoints simulated as 503. In both themes at 320, 390, 768 and 1280 px, no initial horizontal overflow. Both pages called /api/v1.php and lacked AuthAPI. ROOT, getProfile and showTab failures persisted. ArrowRight stayed on login/profile, profile Enter threw, account had no visible h1, inputs measured 13.33 to 14 px. Authenticated and integrated browser verification remains due.

## Historical intake

**HOLD. No accepted fingerprint, checkpoint or publication.** The earlier [4H independent GO](NEXT_PHASE_HANDOFF.md#independent-acceptance-assignment) covered isolated engineering. Its reviewer eligibility does not establish eligibility for the Windows follow-up or 4I. This review started in a fresh session with no implementation work here. No owner attestation of 4I reviewer independence, separate implementation report, implementer freeze or reviewer handoff was found. The embedded implementation summary was checked against disk and CI. This is a rejection based on reproducible findings, with no self-approval or code corrections.

## 7C diagnostic review

**HOLD.** The owner confirmed there is no additional verified handoff. No corrected implementation report, implementer freeze or separate entry decision was found. This session did no implementation. No external confirmation of 4I reviewer eligibility or independent GO. The 4H authorization covered only its one-file publication and CI.

Local base `fac0afe217378054b497ebca8571a79b8f55499f`. Using the line format below, keep the first five unchanged entries through asset-policy and replace the last entry with these three in order. The eight-path raw SHA-256 is `eb2039ba8db11d009395e5b5f2cc06dbef2f25f2b8f7a6a6c1c8c8ec5662fe67`. With CRLF converted to LF before hashing file contents it is `e215b187e691b738f521a97cf04b801c8df0513d312d3dd180da619846e02a71`. These identify rejected work in progress only.

```
fbf6aabdd76b9beb83c23ee4568f57399168827cb8a997731ea20fc6fc27b841  worker/src/app.ts
da3127a9f4f12d9c0bf1a249e33daaa372ce56fa814a6532d25fdfd02641206f  worker/src/routes/auth-page.ts
ab52daa48ff9cf80e6ecf0ead51d14a413213a6aa776dc43bfcc701789915341  wrangler.jsonc
```

| Finding | Current evidence and remaining work |
|---|---|
| 1 Routing and shipping | The Promise and lint errors were corrected. New blocker at [app.ts line 160](../../worker/src/app.ts#L160). Hono receives a middleware factory as a router. Windows Node 22.24.0, npm 11.20.0, one `npm run check` stopped at TS2345. Separate lint passed. The Wrangler development Worker crashes in route registration reading `map` before serving any request, including catalogue. Both builds verified 78 files including the unfinished account page and scripts. No new policy tests. Changes affect the shipping entry and shared Worker-first config. No integrated route, header, API isolation or redirect pass. |
| 2 Client and contracts | Synthetic fetch reproduced undeclared currentSessionPromise on session, a second body read on 409, and one profile call with no session refresh on 419. Manual Cookie handling remains. Static Chrome observed PHP API calls and no AuthAPI on either page. |
| 3 Registration, providers, mailbox, recovery and consent | auth.html still loads legacy forms and PHP OAuth targets. Detached auth.js still reads query proofs, passes providerOffered without independent opt-in, uses verify-email for login, omits rebind challenge and reads nested state. Fixed consent versions and placeholder challenge remain. Masked text alone cannot establish C4. No current-document onboarding, recovery, scanner safety or provider success demonstrated. |
| 4 Account and lifecycle | The unchanged dashboard still fails on ROOT, getProfile and showTab. No working profile, session/revocation, logout, notification or grace flows. Deletion URLs, attachment handling, action proof and masked reauth target still conflict with the [API](../../worker/src/identity/account.ts). E4 remains prohibited. |
| 5 Staff | No staff UI, same-origin primary browser flow, enrollment, passkey MFA, recovery or action proof evidence. Retain the audited offline-only boundary. |
| 6 Browser and states | Existing headless Chrome 159, local built files intercepted in memory, missing endpoints simulated as 503, external requests blocked, reduced motion requested. Light/dark × 320/390/768/1280 × auth/account gave 16 initial renders without horizontal overflow. ArrowRight stayed on login/profile, Enter on profile threw, zero visible account h1s, inputs 13.33–14 px. No proof of usable loading, error, disabled, keyboard, zoom, assistive technology or authenticated states. No Playwright MCP or hosted test. |

Separate `npm test` failed in 392.90 s. Vitest reported 61 failed and 13 passed files, 35 failed and 124 passed tests out of only 159 collected. Startup and collection failed across suites, with 22 Node end-to-end timeouts. No inference about uncollected tests. Rechecked both diagnostic fingerprints unchanged. Reuse 4H migration evidence only for unchanged SQL. No 4I integrated browser result, dry-run acceptance or hosted evidence.

## Evidence boundary

Historical six-path intake and reproduction below. The eight-path review above supersedes its current-state conclusions.

At 4I intake, local develop, origin/develop and PR #1 head matched `84c2c4a7e062dcc75999facb09d7a7f8e922335b`. GitHub returned a [failed push](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49470346455) at the check step and a [passing PR](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49470353031) on that head. Prior job analysis recorded 5,103 ms versus 4,294 ms for recovery under the 5,000 ms limit. No retry or inference about the cause. The [test correction](PHASE4H_IMPLEMENTATION_REPORT.md#windows-recovery-test-follow-up) was a separate unstaged diff, SHA-256 `02c614d897d351a828d22632fca3ce7c9ef5e208c6a341ac9273617a45889255`. It moves signed owner setup to beforeAll, compares eight counts in one statement and drains pending work. The mixed suite exercised it. See the later [independent closure record](PHASE4H_IMPLEMENTATION_REPORT.md#windows-closure-verification).

Diagnostic scope inferred from the six implementation paths. SHA-256 of the following six UTF-8 lines, two spaces between digest and path, LF after each, raw file bytes for each digest, is **`77eab4dd97325c52dd6340c0cab9ab96d84a6d5e7a09abd8f6bd856e5c8c6023`**.

```
5994ae7ca9cb676be8e6b872d767de96536bbad45cf18c4856a95fe0157bdf26  account.html
800c523ab45bcb4df5b908e642ea25c928c8bf2497ece32963e0650f7fb0ce8f  js/account-new.js
d52af3967ddba23e25152ab68cdf48519bfa328384f549ac073c7c2b126b0b97  js/auth-api.js
25aae35a039b2d61cd3e17c928ed00d040a10c554156c47633767594885a8293  js/auth.js
e2195e3f464b19a5e58f80b56ff678c5769383360e4bfca72629217ec748633a  scripts/asset-policy.mjs
d05cec9f84dc98ea7500af0d351d9cfe6fada00b3dc6583d535e5d5995ad5981  worker/src/routes/auth-page.ts
```

Only asset-policy was tracked among these paths. auth.html, app.ts, Wrangler configuration, migrations and frontend tests have no candidate changes. Intake had 30 paths and an empty index. Exclude the separate test, five mixed project documents (manual, handoff, 4G report, decisions, tracker), two untracked 4G/4H reports, 5 commerce files, 10 readiness files and one memory file. Preserve prototypes, owner edits and ignored evidence. No secrets, private logs or DB copies belong in the publication.

## Reproduction

- Windows Node 22.24.0. One `npm run check` stopped on four TS2339 errors at auth-page.ts 16–17 and 30–31. Separate lint failed on unused isAuthPage at line 8. Separate `npm test` passed 652/652 in 74 files in 21.54 s, with seven recurring unexplained workerd inputGateBroken diagnostics. No permanent new UI tests. No accepted-candidate run exists.
- Both build modes verified 78 files, 2.07 MiB, including the account page and three new scripts. Preview-only dry-run Worker SHA-256 `92a80b8dba65491e9a283b569163661e23281e17a63d6a3e700e5dca43a7db39` matches 4H. Static exposure changed. Fresh disposable local D1 reached 0018, replay left nothing pending. The existing upgrade tests passed. Reuse 4H restore evidence for unchanged migrations only.
- Local development Worker, existing headless Chrome 159, external requests blocked, reduced motion requested. Initial empty DB had catalogue errors. With migrated synthetic catalogue and preview assets, /auth and /account returned 200. Both themes at 320, 390, 768 and 1280 had zero measured page overflow on initial render. Tab reached an anchor. At 390 ArrowRight left focus on login and profile respectively. Enter on profile raised showTab. Account had zero visible h1s. Visible mobile inputs measured 13.33–14 px. Theme attributes switched. This does not establish visual parity.
- /auth/verify, /auth/sign-in and /auth/reauth returned 404 and retained synthetic fragments at 390 in both themes. /account/sessions also returned 404. No successful confirmation, recovery, restricted account, staff or authenticated browser flows. No proof of real leakage or unauthorized grants. Dialog return, touch, 200% zoom, contrast, forced colors, assistive technology, Firefox and multi-tab behavior remain unverified.
- Local GETs for v2 auth/session, account/profile and admin/session returned 404 as expected for shipping isolation. /js/auth.js returned 200. HTML responses used public revalidation, strict-origin-when-cross-origin and no enforced CSP. Production-mode local /account also lacked X-Robots-Tag. No remote browsing or live identities.

## One remediation assignment

**One local implementation, one frozen handoff.** Start from the Prompt 8 diagnostic above. Reuse the [ten prototypes](../design/auth-prototypes/README.md) and I1 through I10 sequence. Keep prototypes outside shipping. Preserve the twelve runtime inputs for comparison and reconcile them with the [customer and staff contracts](NEXT_PHASE_HANDOFF.md#conditional-4i-handoff). Complete all six items together. Keep hosted identity disabled, use synthetic identities and capture mail only, and stay within $0. No real providers, deployment, remote migrations, PHP edits, commerce or 4J. Keep implementation and independent acceptance separate.

1. **Build and routing blocker.** Retain the Hono router fix and add a startup regression test. Keep the deployable Worker and catalogue functional, isolate the integration entry, router and asset set locally, explicitly map approved subpaths to pages and keep unknown paths 404. Include Worker-first aliases and callbacks, protected final headers even on errors and tested legacy 301s. Keep public builds free of unfinished UI, synthetic configuration and test routers. Add asset allowlist inclusion and exclusion tests. Preserve PHP sources. Replace legacy password forms, PHP calls and mismatched panel IDs in the authorized UI.
2. **Client and permissions blocker.** Load dependencies in order, remove competing handlers and duplicate clients, and wire tabs and logout controls to accessible functions. With a synthetic root and fetch, the client threw on undeclared currentSessionPromise, double-read a 409 body and returned 419 without refreshing. Parse once, use browser-managed cookies, remove manual Cookie handling, bootstrap before requests, refresh CSRF after rotation, tab resume and once on 419, reconcile uncertain writes without replay. Enforce state, kind, deadlines, allowedActions and pendingDeletion in UI while preserving backend enforcement. Validate final same-origin return paths after normalization. Escape every interpolation.
3. **High, proof and consent.** The loaded auth.js reads query tokens, forwards providerOffered automatically, sends login through verifyEmail, omits the rebind challenge, reads session.state instead of top-level state and hardcodes consent versions. Implement fragment removal before resources, memory-only proofs, no third parties, no automatic consumption. Require masked confirmation, default-off explicit provider choice and actual adoption feedback. Separate signup, login consume and eligible rebind without adoption. Resume interrupted onboarding from current documents with separate acknowledgements and renewed consent on 409. Gate each provider, handle callback slugs and step=verify_email. Replace fixed Turnstile responses with the isolated challenge adapter. Use neutral 202 messaging instead of claiming delivery. Test scanner, replay, leakage, expiry, reload and restart.
4. **High, account and lifecycle.** Remove the fabricated ID that copies email and the empty-list Google link action. Keep E4 absent. Wire initials, profile, own security events, current session and both expiries, single/other revocation, logout and logout-all. Initialize preferences from server, lock mandatory notices. Deletion button lacks an opener. Replace deletion-status/request/cancel suffixes with GET/POST /account/deletion and POST /account/deletion/cancel under /api/v2. Export returns an attachment, not downloadUrl. Reauth returns 202 without a token. Resolve masked target and action presentation before enabling it. Verify deliberate confirmation, action and usableUntil, then require a separate one-use action within ten minutes. Cover daily export limit, typed DELETE, immediate sign-out, restricted 14-day grace, purgeAfter, cancellation and holds. No purge scheduler.
5. **High, staff.** Replace the customer reauth stub with the Access-gated admin/session contract. Refresh CSRF after rotations, bind options and finish to identical intents and targets, and handle denial or audit failure explicitly. Resolve same-origin primary login and Access interruption before enabling it. Implement restricted enrollment, MFA, two independent UV keys with at most one synced, ten single-use codes shown once, replacement, rotation, restart, recovery, deadlines, logout and fresh action/target proofs. No cookie copying, code-only elevation, web bootstrap or transfer. Keep offline recovery audited.
6. **Accessibility and exit blocker.** Use the ten prototype views and staff states. Implement keyboard tabs, headings, skip links, managed focus, trapped dismissible dialogs, announced field errors, loading, empty, unavailable and retry states for the full handoff status matrix. Test in light and dark at 320, 390, 768 and 1280 px, 16 px minimum mobile inputs, zoom, paste, motion, forced colors, contrast and assistive technology. Exercise the actual local Worker in a browser with synthetic sessions, captured mail and virtual authenticators. Record route, network, console, focus and accessibility results per view and distinguish untested physical devices. Add permanent local Worker/browser contract tests including failures and lost responses. Preserve all 652 baseline cases. Run one full Windows check on the corrected freeze, both asset verifications, replay and preview dry run. Deliver the exact base, raw and Git-normalized manifest, contract-to-view matrix, browser and isolation evidence, test results, risks and reviewer handoff. Obtain owner confirmation of reviewer independence. A separate eligible reviewer must decide GO. Repeat owner checkpoint and publication gates for 4I alone.

## Read-only publication baseline

Remote main `5427eab334b8f41efd624ab593e4783bf031b1fd`. GitHub reported zero active repository hooks, Pages off, ci.yml and a dynamic Copilot workflow. The checked-in workflow runs checks and a preview dry run only. Cloudflare returned one linked FiveMDepot production trigger including only main with no exclusions, zero preview triggers and zero matching Pages projects. No develop deployment path found in the reviewed configuration. Trigger enablement, external integrations outside this inventory and dynamic workflow internals are not certified. Renew checks before and after any approved push.

| Worker | Deployment | Version at 100% |
|---|---|---|
| fivemdepot | 5c73b7a3-0c54-47ff-8d94-79f00add2b61 | 06d22f52-572c-4eb1-bc11-a72b89a274d2 |
| fivemdepot-preview | ef470854-7894-418b-b602-e3349597b484 | 317459ca-3207-4e45-9d0b-c43e125b2875 |

Historical intake matched these baselines. For the later authorized 4H-only push see [Windows closure](PHASE4H_IMPLEMENTATION_REPORT.md#windows-closure-verification). The existing production asset override and [Access discrepancy](MANUAL_SETUP.md#read-only-inventory-and-decision-queue) still need review.

## Conditional 4J execution order

Planning only. After 4I acceptance and exact green CI, assign an independent reviewer to the frozen revision. Use the [R1–R11 tests](PHASE4_SECURITY_CORRECTION_PLAN.md), [parity list](MIGRATION_PLAN.md), [owner checklist](MANUAL_SETUP.md) and [browser record](PHASE4_READINESS_CHECKLIST.md). All AUTH IDs remain open.

| Evidence status | Scope | Required disposition |
|---|---|---|
| Complete for isolated engineering | Prior 4C–4H reviews including E3 provenance | Preserve the accepted code and unchanged 0018 restore evidence. Verify the [Windows CI disposition](PHASE4H_IMPLEMENTATION_REPORT.md#windows-closure-verification) and require a new 4I freeze. |
| Locally verified, backend only | R1 verified claimant, R2 atomic effects, R6 bound proofs, R7 Origin/CSRF, R11 envelopes. AUTH-1 signup, 2 throttled login, 3 logout, 4 session, 5 profile | Repeat competing claims, rollback, consent changes, cross-browser recovery, revocation and disabled paths through the integrated candidate. |
| Locally verified, synthetic | R3 bootstrap/quorum, R4 restricted authorization, AUTH-8 immediate status/role enforcement | Recheck stale roles, loss, replacement, denial audit, alert durability and last-owner races. Resolve all-owners locked out, invitation deletion guard and physical factor independence. |
| Externally unverified | R5, AUTH-6 Google and AUTH-7 Discord | Verify exact callbacks, issuer, verified email behavior, cancellation, collision, subject binding, state, PKCE, adoption and no email merge. |
| Externally unverified | R8, AUTH-11 Managed Turnstile and shared admission | Approve placement, hostname/action, replay and outage handling. Measure edge and D1 contention, CPU, writes and free capacity. Fail closed at budget. |
| Blocking | R9 consent, privacy, retention, export, holds, purge. R10 uncertain effects, delivery and reconciliation | Approve D9 identity, legal text and retention schedule. Test Resend with controlled recipients, signed events, deduplication, held notices, unknown sends without automatic retry and recovery reserves per [mail limits](PHASE4_APPROVED_DECISIONS.md#phase-4f-local-mail-limits). |
| Deferred | Password parts of AUTH-1/5, AUTH-10 reset, email change, E4 linking, unlink and last-method handling | Keep disabled. Record formal exclusion of AUTH-9 legacy bcrypt under OD-10 and disposition of all partial IDs. |

1. **Combine local audit and pre-host readiness.** Verify dependency integrity, redaction, headers, immutable audit, accessibility and browser evidence. Require owner-confirmed reviewer independence, offline operator, approved RP/host, Access owner-only coverage including aliases, static paths and legacy dispatch, credential rotation, seed-admin removal, session invalidation, legal approval, free capacity and rollback target. Resolve browser blockers before preview authorization.
2. **Combine protected checks only with separate explicit authorizations.** Use synthetic data and isolated preview bindings. Rehearse D1 backup, populated upgrade, failed batch, replay and restore without reviving proofs or grants. Prove Access denial, expiry and allowed access with no callback exception. Verify real devices, OAuth, mail, Turnstile, MFA and accessibility, monitor quotas and rehearse rollback. Record revision, deployments, redacted outcomes and residual risks. No production data.
3. **Release remains blocking.** Independent final disposition requires zero open critical/high findings, written medium decisions, parity dispositions and owner sign-off. Require verified code, assets and database rollback targets, cutover checks and a separate owner release decision. Never merge or deploy as part of this assignment.

## Phase 5 readiness

**Deferred.** Reuse the [architecture](../design/commerce/PHASE5_COMMERCE_ARCHITECTURE.md), [offline prototype evidence](../design/commerce/prototypes/README.md) and [sequence](../design/implementation-readiness/PHASE5_SEQUENCE.md). Older phase statuses and migration numbers there are historical. No commerce implementation or store verification here.

**Conditional implementation assignment.** Require accepted and published identity, green CI, independent 4J disposition, verified mounted customer and staff controls, [owner decisions](MANUAL_SETUP.md#read-only-inventory-and-decision-queue) and separate phase and step approvals. No early implementation or Access exception. Preserve vanilla JS, Worker/D1 and Tebex Headless. Keep COM-1–11 and DEL open.

1. **S0 private test spike.** Verify FiveM store, rights-cleared test packages, Cfx.re recipient authorization separate from buyer identity, escrow delivery/revocation, retry, refund, coupon order, receipt location and raw event formats. Resolve the proposed opaque `order_ref` versus MASTER_PLAN §4 metadata before coding. Require correlation back to the exact environment, checkout and user. Return sanitized fixtures and unresolved vendor questions. No charges.
2. **S1–S3 ledger, webhooks and catalogue (COM-2/4).** Use the next free migration after rechecking the ledger. Reuse webhook_events. Test pure pricing, order and entitlement transitions with mocked adapters. Sync licensed D1 products to active packages, cache last good listings, block stale or mismatched sales. Parse amounts exactly into minor units. Isolate the Worker-first webhook, bound the raw body, verify documented source IP and signature before processing, support validation and commit event, transition, audit, entitlement and notice outbox atomically. Quarantine conflicting duplicates and unmatched lines. Retry only safe failures.
3. **S4 cart and checkout (COM-1/3/9/10).** Store product IDs only. Quote server-side, reject owned, duplicate, tampered or unavailable lines and restricted buyers. Require active verified session, Origin, CSRF and shared limits. Deduplicate checkout creation. Supply the trusted client IP server-side, bind authorization return to the original buyer, refresh packages, coupons, tax, currency and totals from Tebex for confirmation. Redirect only to approved hosted checkout. Success waits for payment evidence. Cancellation preserves cart and accounts for late settlement. No subscriptions until D4.
4. **S5 reconciliation and library (COM-5/6/8).** Apply the same transitions for verified webhooks and bounded cursor-based reconciliation, or an approved manual comparison if Plugin API access is unsuitable. Recover a missed payment once. Send one notice after commit. Suspend disputed lines, restore only eligible wins, reconcile ambiguous closures and partial refunds, never revive refunded or charged-back grants. Preserve other valid grants. Permit only licensed free claims. Derive library status from active grants. Keep escrow delivery with Tebex/Cfx.re and private signed downloads, version delivery and logging in Phase 6.
5. **S6 history and administration (COM-7/11).** Page owner-scoped orders and detail with line snapshots, masked references, status, resumable/dismissible unpaid checkouts and Tebex receipts/invoices. Return 404 across accounts. Include orders in export and preserve approved anonymized financial records after deletion. Route refund requests, disputes, mapping and reconciliation exceptions to authorized staff with MFA, action-specific step-up, reason and immutable audit. A request alone changes no paid entitlement.
6. **Local exit and S7.** Run fresh and populated upgrades, failed-batch rollback, restore and replay. Test bad signatures/IP, concurrent and shuffled events, unknown response, duplicate checkout, disabled providers, cross-user access, lost webhooks, refunds and overlapping grants. Exercise prototype flows with local fixtures, mobile, keyboard and error states. Require full Windows check, both asset exclusions, dry run, frozen diff, parity matrix and independent review. Only separately authorized protected test-store QA can prove payment through revocation. Keep release closed.

- Infrastructure target $0, no paid tier. [Tebex lists a 15% FiveM platform fee](https://docs.tebex.io/creators/pricing-overview/tebex-fees-and-billing-overview/tebex-platform-fee-explained). Budget separately for gateway and applicable conversion charges. Confirm actual store terms before activation.
