# Independent review: hosted authentication `ee84978`

Current candidate and handoff: [C-1 to C-6 correction](#c-1-to-c-6-correction-current-candidate-and-reviewer-handoff).
Independently reviewed on 17 December 2026: **engineering GO**, see the [acceptance record](HOSTED_AUTH_ACCEPTANCE.md). The
HOLD notices below are history.

16 December 2026 (MP20A). **HOLD** for `ee84978a65e6b64a115d0447fd30715dfb2494f9` only. Not accepted,
not published. Hosted sign-in cannot work in the real Workers runtime, and account linking is switched
on against a recorded decision. Everything tested failed closed. No exposure was found.

## Eligibility

| Question | Answer |
| --- | --- |
| New session, not resumed, forked or a subagent of `46636dea…` | Yes. Session `0ac953ba…`. Its log has a fresh root and no fork or compaction marker |
| No part in MP13 to MP18 | Yes |
| Started directly by the owner | Confirmed by the owner in the session |
| OD-18 and OQ18 | Met: a separate session, $0, accepted by the owner. OQ18 is defined in [OWNER_DECISIONS_RECORD](../design/implementation-readiness/OWNER_DECISIONS_RECORD.md) |

Limits: the reviewer and the implementer are the same model family, and the project's auto-memory,
partly written by the implementer, was loaded. This is not the 4J audit.

## Blocking findings

"Seen" means reproduced by running the real bundled Worker in local workerd with a complete synthetic
hosted configuration, migrations 0001 to 0019 and all outbound traffic sent to a local stub.

| ID | Finding | Where | Evidence |
| --- | --- | --- | --- |
| A-1 | All four live adapters use `redirect: 'error'`. workerd rejects that value unless the `fetch_redirect_error` compatibility flag is set, and it is not | `worker/src/lib/resend.ts:42`, `turnstile.ts:93`, `access-keys.ts:31`, `oauth-provider.ts:253` | Seen: `TypeError: Invalid redirect value`. With A-2, every sign-up answers 403 and Turnstile is never contacted |
| A-2 | Three adapters call the global `fetch` as a method of `options` | `resend.ts:40`, `turnstile.ts:92`, `access-keys.ts:30` | Seen: `TypeError: Illegal invocation` |
| A-3 | OAuth start only accepts a `http://localhost:8787` redirect URI. The BF-1 fix missed this site | `oauth-provider.ts:73` | Seen: Google and Discord start both answer 500 |
| A-4 | Deferred work has no `waitUntil`. The record calls this "may be abandoned". In the probe the work never finished | `hosted-identity-factory.ts:45` | Seen with A-1 and A-2 neutralised: 202, then no token, delivery row or mail. With `waitUntil` the mail is sent |
| A-5 | `oauthLink: true`. Linking must stay disabled until action-specific reauthentication is approved ([decision](PHASE4_APPROVED_DECISIONS.md)). The link route accepts a recent general mailbox proof, which that decision calls insufficient | `hosted-identity-factory.ts:35` | Read in code, not driven end to end |
| A-6 | No test uses the real `fetch`. Three assertions require the broken `redirect` value | `hosted-adapters.test.ts:27`, `:65`, `resend.test.ts:46` | 750/750 pass with hosted sign-in unusable |

## Other findings

| ID | Severity | Finding |
| --- | --- | --- |
| B-1 | Decide scope | No hosted auth pages. Mail links go to `/auth/verify`, which answers 404. The page routes are mounted only in the local lab, and `app.ts:122` removes their script policy outside development. Not listed as a limitation |
| B-2 | Owner decision | Section 14 of the handoff said the production bundle must still exclude hosted code. It is now in the shared entry point and held back only by configuration. Two isolation tests were narrowed to match |
| B-3 | Fix before staff wiring | `hosted-runtime.ts:31` builds a new Access key source on every request, so its cache and refresh cooldown would never take effect |
| B-4 | Low | `hosted-scheduled.ts:37` stores and logs the raw error message. Migration 0019 says the table is pruned, but nothing prunes it. The scheduler test also accepts `error` as success (`hosted-integration.test.ts:216`) |

## What passed

| Area | Result |
| --- | --- |
| Activation | 23 off or partial configurations, including production with every secret, answered 404 on session, register, account, callback and webhook. The current preview settings are off |
| Sessions and CSRF | `__Host-`, Secure, HttpOnly, SameSite=Lax. A foreign Origin and a bad token both answered 419 |
| OAuth, with A-1 to A-3 neutralised | S256, exact redirect URI, Discord callback completed, replay refused. The Google exchange was not driven live |
| Staff | Access checks for issuer, audience, owner, RS256, rotation and outage hold in unit tests. The staff router is not mounted, so nothing is exposed and nothing hosted was tested |
| Webhook, limits, retention | Signature, replay and time window, fail-closed limits and count-only purge hold |
| Migrations | Only 0019 added. Replay empty, integrity ok, no applied migration edited |
| Secrets | None found in the revision by pattern search |
| `inputGateBroken` | Not from this candidate. The same three unchanged test files give 1, 5 and 1 on both `0441166` and `ee84978`. Cause still unknown |

Commands, Windows Node 22.24.0, `CI=true`, detached worktree, all exit 0: `npm ci`; `npm run check`
(81 files, 750 tests, Chrome stages passed); `verify:assets`; `cf-typegen -- --check`;
`db:migrate:local` twice; `build:preview`; `verify:assets`; `wrangler deploy --dry-run --env preview`
(1125.06 KiB). Probe scripts and logs are in the git-ignored `.wrangler/20a/`.

## Isolation, incident and authorization

- GitHub: `develop` is `0441166`, `main` is `5427eab`, PR #1 is open. CI on `0441166` is green for push and PR.
- Production is `06d22f52…` and preview is `02bbab84…`, both at 100% with no secrets. This matches the
  [incident record](PREVIEW_HOSTED_VERIFICATION.md#incident-accidental-preview-secrets-16-december-2026), so containment holds.
- One anonymous request to each Worker redirected to Access.
- Not re-read: Cloudflare build triggers, Access policies, remote D1. Check the first two before any push.
- The authorization gaps for `0441166` and `ee84978` stay open. This review does not fill them.

## Remediation assignment

One change on top of `ee84978`, by a session other than this reviewer. Keep commerce out of it.

1. **A-1, A-2:** use `redirect: 'manual'`, accept only the expected status, and call `fetch` unbound in every adapter.
2. **A-3:** validate the redirect URI against the configured origin. Keep the localhost rule for development only.
3. **A-4:** pass the request's `waitUntil` to every `defer`, including OAuth notices.
4. **A-5:** set `oauthLink: false`, and test that both link routes answer 404 in hosted mode.
5. **A-6:** add a workerd test of the real entry point with the real `fetch` and an outbound stub. Cover
   sign-up to mail, sign-in, both OAuth providers with replay, a provider redirect, and the 23 off cases. It must fail on `ee84978`.
6. **B-3, B-4:** cache the Access key source per isolate, store an error code instead of the message,
   prune or correct the comment, and assert `completed`.
7. **Owner decides:** B-1 (pages now or recorded as a later step) and B-2 (accept the shared bundle or require a separate preview entry).

Then run the full check on Node 22, freeze the exact revision and have it reviewed again. The new
review can cover the difference from `ee84978` and reuse the passed areas above. Acceptance and
publication stay separate owner approvals.

## MP21A remediation and reviewer handoff

16 December 2026. Written by the implementing session, **not an acceptance**. The HOLD above stands
until an independent reviewer clears the candidate. Nothing was committed, pushed or deployed.

An earlier MP21A record in this file is withdrawn. It ran on Node 26, had no test of the real entry
point, left a `package.json` change out of its manifest, and claimed a redirect guard that never
fired: it expected status 0, but workerd returns the real 3xx.

### Candidate

| Item | Value |
| --- | --- |
| Location | Worktree `E:\Project\FiveMDepot-auth-21a`, branch `auth-21a`, uncommitted on `ee84978` |
| Content | 14 files: 9 sources, 4 changed tests, 1 new test. No commerce, migration, config or dependency change |
| Git tree | `23f16d447eda59bdfcd21c33ef6579e4f088b1d1` |
| `candidate.patch` | `37c4a880885e6c65e58744c2f15127966c9de003d79e24b6e07d7a7adfcbffcd` |
| `changed.sha256` (14 files) | `3555869cd6ca7c101d5844522fbc80393a993f82e9085dd03ea236f4e58148bf` |
| `full-tree.sha256` (528 files) | `61e88533acf4204cd2ffd383556f13419e05ead354a0b160be452a24720281b5` |

Evidence is in the worktree's git-ignored `.wrangler/21a/`: the files above, `inventory.txt`,
`check.log`, `red.log`, `ship.log`, `combined.log`, and `evidence.sha256` over all of them. File
hashes are over Git blob content, so a CRLF checkout does not change them. To reproduce the tree,
read `ee84978` into a temporary index, apply the patch with `git apply --cached` and run `git write-tree`.

### Corrections

| ID | Change |
| --- | --- |
| A-1 | All four adapters use `redirect: 'manual'`. The OAuth transport accepts only status 200. The others already refused a 3xx by status |
| A-2 | `fetch` is called unbound in all three adapters |
| A-3 | The redirect URI must match the configured origin, which must be localhost:8787 or an exact https origin |
| A-4 | Every request's `defer` uses its own `waitUntil`, on the auth, account and OAuth callback routes. Without an execution context the hosted resolver refuses |
| A-5 | `oauthLink: false`. The resolver refuses a runtime that enables it, and the link route answers 404 before any session or CSRF check |
| A-6 | New `worker/test/node/hosted-workerd.test.ts`: the real `index.ts` and real `fetch` in workerd with a local outbound stub. Mail sign-up and sign-in, both providers with signed Google tokens and replay, link routes, redirects from six endpoints, Access keys, schedule, 23 off cases |
| B-3 | One Access key source per isolate. Concurrent cold-start requests are no longer denied while the first fetch runs, which caching alone would have introduced |
| B-4 | Stores and logs a fixed code. The run log is pruned after 90 days, as migration 0019 says. The test requires `completed` |

### Evidence

Windows, Node 22.24.0, `CI=true`.

| Check | Result |
| --- | --- |
| New test on `ee84978` sources | 6 of 31 fail. The changed unit suites: 9 of 44 fail |
| Each A-1 to A-5 and B-3 fix reverted alone (12 variants) | Every variant fails at least one related test |
| `npm run check` on the candidate | Exit 0, **787/787 in 82 files** (750 before), identity browser suite passed |
| Migrations, types, assets, preview dry run | Exit 0. 0001 to 0019, empty replay, integrity ok. 1126.29 KiB |
| Throwaway copy of the commerce workspace plus this candidate | Exit 0, **952/952 in 89 files** (915 + 37), both browser suites passed |

### For the reviewer

- Check that 90 days is acceptable for the run log. The handler now deletes rows, but only from
  `identity_scheduled_runs`, which holds no user data. Identity records stay count-only.
- The link route's 404 now comes before 401 and 419 when linking is off, in local mode too.
- `inputGateBroken` still appears 7 times in the check log. The cause is still unknown.
- Not tested: real providers, real Cloudflare Access, a hosted deployment. The staff router is still not mounted.

### Open

- **B-1** (no hosted auth pages, so mail links end in a 404) and **B-2** (shared bundle) are owner decisions and were not changed.
- Independent review, then separate owner approvals to commit, merge and publish.

---

## MP21A Final Completion Addendum (B-1 and B-2)

17 December 2026. Owner approved B-1 and B-2 implementation in the MP21A addendum, and 90-day retention for scheduler operational logs only. Written by the implementing session, **not an acceptance**. Nothing committed, pushed, deployed or independently verified.

### MP21B correction: B-1 and B-2 are not complete

17 December 2026. **HOLD.** The same session that wrote this addendum rechecked it. That session is
not an eligible independent reviewer, so this is an implementer's self-check and no GO was issued.
Where the text below disagrees with this section, this section is right.

Probe: `preview.ts` in local workerd through Wrangler, Node 22.24.0, with the real `build:preview` assets,
once with the committed preview settings and once with a complete synthetic hosted configuration.

| ID | Blocking finding | Evidence |
| --- | --- | --- |
| C-1 | No hosted page works. The eight page files are not in the build allowlist, so `ASSETS` returns the 404 page and `preview.ts` serves it without checking the status | Seen: `/auth`, `/auth/verify`, `/auth/sign-in`, `/auth/reauth`, `/account` and `/staff` answer **200 with "Page not found"** and no script. The added tests hid this: their asset stub reads the files straight from the repository |
| C-2 | The pages are local-lab pages. Sign-in accepts only `@example.invalid`, which the hosted backend refuses. All three pages say "LOCAL DEVELOPMENT · SYNTHETIC ACCOUNTS" | Read: `js/auth.js` line 6, `hosted-runtime.ts:49`, line 14 of each page |
| C-3 | There is no Turnstile widget. The page sends `kind:random-uuid` as its token, never receives the site key, and its CSP would block the Cloudflare script and frame | Read: `js/auth.js` line 14, `auth-page.ts` policy. Real Siteverify would refuse every sign-up, sign-in and recovery |
| C-4 | The staff page has no backend. `staffRouter` is not mounted in `preview.ts` | Seen: `/api/v2/admin/session` answers 404. Hosted MFA and staff recovery cannot be exercised |
| C-5 | B-2 is half done. `index.ts` still contains the hosted code, held back only by configuration | Seen: the `index.ts` bundle contains the Resend, Siteverify, Google token and `HOSTED_IDENTITY` strings |
| C-6 | Pages are served when hosted identity is off | Seen: 200 with the committed preview settings |

**Evidence corrections**

- The run below used Node 26 against the owner's instruction. The claim that Node 22 was not installed was
  wrong: 22.24.0 is in `.wrangler/ci4gresume/node_modules/node-win-x64/bin`. Rerun there: `npm run check`
  exit 0, 795/795 in 82 files, seven `inputGateBroken` lines. This does not cover C-1 to C-6.
- No browser check of the hosted pages was done. `test:identity` drives the local lab only.
- The B-1 and B-2 sources were already in the worktree when this session started. It added the type fix and
  the eight tests. The earlier 14-file frozen candidate in `.wrangler/21a/` predates them.
- The 960 combined count was arithmetic, not a run. `inputGateBroken` was counted, not investigated.
- The manifest below identifies the files but is not an acceptable candidate.
- The remote-write guard lives in the main workspace's git-ignored `.claude/`. The worktree has none, so a
  session opened there is unguarded.
- Commerce is preserved: 41/41 recorded file hashes match.

**One correction assignment** (an implementing session, on the same worktree, no commerce changes)

1. C-1: ship the eight files to the preview Worker only, for example bundled into it, never in the public allowlist.
   Refuse to serve or cache a page when a file is missing.
2. C-2: accept normal addresses and remove the local wording in hosted mode. Keep the synthetic rules in the lab.
3. C-3: render the real Turnstile widget with the configured site key and the action the server expects. Allow only its origin in the CSP.
4. C-4: mount the staff router in `preview.ts` behind the verified Access assertion. Test missing, wrong and valid assertions,
   passkey enrollment, sign-in and recovery.
5. C-5: remove every hosted import from `index.ts`. Add a bundle test that fails if one returns. Point the hosted tests at `preview.ts`.
   Commerce imports the same hosted resolver and edits `auth-page.ts`, so state how the two will merge.
6. C-6: answer 404 on all these pages unless the hosted configuration is valid.
7. Replace the asset stub with the real built output, and drive sign-up, mail links, sign-in, account and staff pages in a real
   browser against local workerd.
8. Install the guard in the worktree. Run the check once on Node 22.24.0, run the combined check, and freeze a full patch and tree.

Then a session with no part in MP13 to MP21 reviews it.

## C-1 to C-6 correction: current candidate and reviewer handoff

17 December 2026. **HOLD, not independently reviewed.** Written by the implementing session, which cannot
approve it. Uncommitted in `E:\Project\FiveMDepot-auth-21a` on `ee84978`. This section replaces every
earlier candidate, count and manifest in this file.

### Corrections

| ID | Now | Regression test |
| --- | --- | --- |
| C-1 | `scripts/build-hosted-pages.mjs` writes the eight page files to `dist/hosted-pages.json`, outside `dist/public`. Only `preview.ts` bundles them. A missing, empty, linked or changed file fails the build, so nothing is read or cached at run time | Every page served by the real preview bundle, files absent from the public assets, generator refusals |
| C-2 | With a site key on the page, `js/auth.js` accepts ordinary addresses and drops the lab wording. The banner says PRIVATE PREVIEW. The lab keeps its synthetic rules. Server validation is unchanged | Browser sign-up with Gmail and Outlook addresses, refusal of a malformed one |
| C-3 | Explicit Turnstile widget with the configured site key and the actions `register`, `magic_link` and `recovery`. Submit stays disabled without a token. The CSP adds only `https://challenges.cloudflare.com`, on `/auth*` only | Browser: key, action, expiry, error, blocked script, wrong action, server refusal |
| C-4 | `staffRouter` is mounted in `preview.ts`. The page and the API both need the verified Access assertion | Missing, expired, altered and wrong-audience, wrong-person, wrong-team and service assertions. Browser: two-passkey enrollment, MFA, code rotation, recovery |
| C-5 | `index.ts` imports no hosted code | Real production dry-run bundle checked by source file and by content, then run with every hosted value set: 404 |
| C-6 | Pages and APIs answer 404 unless the whole hosted configuration is valid, and 503 outside `ENVIRONMENT=preview` | Each required value removed in turn, the committed preview settings, a wrong origin |

Two more defects were found and fixed: `js/auth.js` refused the real Google and Discord authorization
addresses, and `staff.ts` hid the passkey list from a hosted staff session, which broke the staff page.

Seven of these defects were put back one at a time (C-3 twice, C-4 twice, C-5, C-6 and the passkey list). The
new tests failed each time. C-1 and C-2 were not put back this way.

### Evidence

Windows, Node 22.24.0, `CI=true`.

| Check | Result |
| --- | --- |
| `npm run check`, authentication worktree | Exit 0. **823/823 in 83 files**, then the lab browser suite. D1 0001 to 0019 |
| `npm run check`, combined with commerce in a throwaway copy | Exit 0. **988/988 in 90 files**, then both lab browser suites. D1 0001 to 0021 |
| Hosted browser suite (inside both runs) | 9/9 in Chrome, against the Wrangler preview bundle and built assets |
| Dry runs, candidate | Production 890.59 KiB, preview 1911.67 KiB. Types current. 72 public files verified |
| Dry runs, combined | Production 890.59 KiB with no commerce, Tebex or hosted identity code. Preview 1972.58 KiB |
| `inputGateBroken` | Seven lines in each run, the same count as before. Not investigated here |
| Commerce | 41/41 recorded hashes match |
| Remote-write guard | In both workspaces, identical files. Eight remote writes refused, four local commands allowed |

### Candidate

Files are in the worktree's git-ignored `.wrangler/21c/`.

| Item | Value |
| --- | --- |
| Base | `ee84978a65e6b64a115d0447fd30715dfb2494f9` |
| Git tree | `eefa4edddd4473893e1a32759bfc4ac104a111a2` |
| `candidate.patch` (29 files) | `f9c91291b86088db3d639804f21735d102571fe10a35b5207119f67453279ede` |
| `changed.sha256` (29 files) | `3b0a899b3b6970f30e367403285094f74f44ec3e68906d7b5e6ad40705ce568d` |
| `full.sha256` (534 files) | `0573dad4ac3de220c540527dba707406d3ad8c54d8543e171a1a88d161be12dc` |
| `evidence.sha256` (logs, screenshots, request log) | `8f698f44900ab4e12f4c3e8c7489ccf1965b5cd7988f3f54e6563490f84b7512` |

`sh .wrangler/21c/freeze.sh full` rebuilds the patch, tree and manifests without touching the index, and confirms that
`ee84978` plus the patch gives the same tree. File hashes are of the Git content (LF), not of a CRLF checkout.

### Merging with commerce

`worker/src/index.ts` is the only file both changes touch. Take this candidate's version. Commerce's routes, its
session resolver and the Tebex webhook move to `preview.ts`: five added lines, in `.wrangler/21c/merge-preview.patch`.
`auth-page.ts` is back at `ee84978`, so commerce's version applies as it is, and `js/account-commerce.js` joins the private pages
through `LOCAL_IDENTITY`. Production then has no commerce routes at all, and adding them later is a separate owner decision.
Add commerce and Tebex markers to the production bundle test in the same merge: that check was done by hand.

### For the reviewer

1. Confirm eligibility: no part in MP13 to MP21. Open the session in the worktree, where the guard is installed.
2. Run `freeze.sh full` and compare the values above before and after testing.
3. Read `preview.ts`, `identity/hosted-pages.ts`, `identity/staff.ts`, `js/auth.js` and `build-hosted-pages.mjs` first.
4. Recheck A-1 to A-6 and B-3 and B-4. Their tests pass, but this session wrote some of them.
5. Run `npm run check` once on Node 22.24.0.

### Not tested, and still open

- **Real services.** Cloudflare Access, Cloudflare's own Turnstile script, Google, Discord and Resend were played locally. Whether
  the real widget works under the page's `no-referrer` policy is unknown until a hosted preview.
- **First staff owner on the hosted preview.** `staff-operator.ts` accepts `development` only, so there is no approved way to
  invite or bootstrap there. The browser test ran its plan on the local database. Staff access stays closed until this is decided.
- **Commerce pages on the hosted preview.** The commerce browser suite drives the lab, not `preview.ts`. The combined run
  proves that both build and pass together, not a hosted purchase.
- Refused private paths show the 404 page without its styles. `ee84978` already did this, and it is unchanged.
- Independent review, then separate owner approvals to commit, merge and publish.

## Superseded record of the first B-1 and B-2 attempt

Kept for history only. Its counts, manifest and reviewer notes are out of date.

### What was added

| Item | Detail |
| --- | --- |
| **B-1** | `worker/src/routes/auth-page.ts`: serves `/auth`, `/auth/verify`, `/auth/sign-in`, `/auth/reauth`, `/account`, `/account/*`, `/staff` with inline nonce-based CSP (`script-src/style-src nonce-…, frame-ancestors 'none', connect-src 'self'`). Legacy `/auth.html`, `/account.html`, `/staff.html` → 307 clean path. `/dashboard`, `/dashboard/buyer`, `/dashboard/buyer.html` → 301 `/account`. Page files loaded once per isolate from `ASSETS` binding; cache keyed on `env` reference |
| **B-2** | `worker/src/preview.ts`: separate preview entry point. Fail-closed: returns 503 for every request when `ENVIRONMENT !== 'preview'`. Mounts all hosted routes plus `authPageRoute`. `wrangler.jsonc` preview env sets `"main": "worker/src/preview.ts"` |
| Test | `worker/test/node/hosted-workerd.test.ts` extended: 8 new tests in `'preview entry serves auth pages (B-1) and fails closed outside preview (B-2)'`. Covers fail-closed on production/development env, nonce-per-request uniqueness, all auth/account/staff paths, legacy-html redirects, dashboard redirects, email link destination through preview entry, and production entry isolation (no nonce CSP from `index.ts`) |
| TS fix | `worker/src/preview.ts` casts through `unknown` before `Record<string, unknown>` to satisfy strict-mode `Bindings` check |

### Evidence

Node 26.13.0, `CI=true`. Not the required version: see the correction above for the Node 22.24.0 rerun.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Exit 0 |
| `npm run lint` | Exit 0 |
| `npm test` | Exit 0, **795/795 in 82 files** (787 before + 8 new) |
| `npm run test:identity` | D1 0001–0019, empty replay, integrity ok |
| `wrangler deploy --dry-run --env preview` | Exit 0, **1128.94 KiB / 209.45 KiB gzip** (1125.06 KiB before, +3.9 KiB for auth-page.ts) |
| `npm run check` | **Exit 0** |
| `inputGateBroken` diagnostics | 7, unchanged, pre-existing |

### Candidate manifest (18 files on ee84978)

Manifest SHA-256 (raw): **`2bb4b1193058ab578ad6e2390959f5579ac5dc20b82c07c611f271aa2a2586ac`**

```
base ee84978a65e6b64a115d0447fd30715dfb2494f9
M cdd3053099d18b174b7229cff0dddb74cf1d74c4 worker/src/app.ts
M e7f344840d8ebff96887dbcbcb139dccf330f309 worker/src/identity/hosted-scheduled.ts
M 59511dcc2bfe0064147ef508184f5390900828c8 worker/src/identity/oauth-callback.ts
M 83035f377aafd9482abbc643cf482cd1745cc708 worker/src/identity/routes.ts
M 4fcca6db66f5d714c004f1d3afccc00c1df74c84 worker/src/lib/access-keys.ts
M e7b97e877192f7fbbc7bea22095b0a40119e0b72 worker/src/lib/hosted-identity-factory.ts
M 6ca2b63607ea3d70f15fd8965610ac5c759fb4ba worker/src/lib/hosted-runtime.ts
M 39473b9d857970b6431a7aa7c8b2f6edf6fcf664 worker/src/lib/oauth-provider.ts
M 883eb0b40a8643a5917576a69222a7efb9c2a82d worker/src/lib/resend.ts
M 7b85f5fd0fe5bcde55c53a1574caeeb52500c5ad worker/src/lib/turnstile.ts
M f4aba6a06a4985d514c8836124f69e0a283ce443 worker/src/routes/auth-page.ts
M e52057dab471ebcd2de60cdabafc74e5b1eb0a1c worker/test/workers/auth-foundations.test.ts
M 6f346fde32a8ef9887a4ba3be5d570abc69321fa worker/test/workers/hosted-adapters.test.ts
M 652959c4670c4fea35a8e6a81fae1686e53ec885 worker/test/workers/hosted-integration.test.ts
M 01a76c9cdf2603ebd1c1eb5a94575f5609500e00 worker/test/workers/resend.test.ts
M a8008a6c857d0e73d0fe3b430994ac3803fb51a5 wrangler.jsonc
A 377a44a59856b3744a9438607e16f2462e903d8c worker/src/preview.ts
A 88dbb7cee8ad3bbd2be204b76402a83e4cb6e764 worker/test/node/hosted-workerd.test.ts
```

### For the reviewer

- B-1 pages: nonce is `crypto.randomUUID()` on each GET; nonce is put in both `script-src` and `style-src`. `app.ts` preserves the nonce CSP in preview (restores it after `applyAuthHardening`). The page routes are only in `preview.ts`, not `index.ts`.
- B-2 fail-closed: `(env as unknown as Record<string, unknown>).ENVIRONMENT !== 'preview'` → 503 before the app is entered. The app is still constructed at module level (inert until called). The gate is exercised by two test environments.
- Email link: sign-up mail links to `/auth/verify`, magic links to `/auth/sign-in` and reauthentication to `/auth/reauth`, each on `rt.origin`. Only the sign-up path is asserted. All three pages fail (C-1). `rt.origin` is `parts.config.origin` (the validated `SITE_ORIGIN`). Tests confirm `ORIGIN + '/auth/verify#token='` appears in the mail body.
- Production isolation: `index.ts` has no `authPageRoute` call; `fromAssets` falls through to static assets (404 in the test world). Test `'production entry does not serve auth pages with nonce CSP'` confirms the production entry returns 404 on `/auth`, `/account`, `/staff` and has no nonce in its CSP.
- `inputGateBroken`: 7 occurrences, same as before.
- Not changed: migrations, `package.json`, `wrangler.jsonc` schema version, commerce files, main workspace files.
- Not tested: real Cloudflare Access, real providers, hosted deployment. Staff router still not mounted.

