# Hosted authentication: independent acceptance (MP21B)

17 December 2026. **Engineering GO** for the exact candidate below, for local engineering and integration only.
This is not approval to deploy, migrate, activate a provider or use staff access on a hosted preview, and it is
not the Phase 4J audit. The owner accepted it on 17 December 2026.

| Item | Value |
| --- | --- |
| Base | `ee84978a65e6b64a115d0447fd30715dfb2494f9` |
| Git tree | `eefa4edddd4473893e1a32759bfc4ac104a111a2` |
| Patch (29 files) | SHA-256 `f9c91291b86088db3d639804f21735d102571fe10a35b5207119f67453279ede` |

Any change to these files ends this GO.

## Reviewer

A new session with no part in MP13 to MP21. The owner confirmed this and accepted two limits: the reviewer is
the same model family as the implementer, and it loaded project memory that earlier sessions wrote.

## What was checked

All on Windows, Node 22.24.0, in a separate clone rebuilt from the base and the patch.

| Check | Result |
| --- | --- |
| Fingerprints | Patch, tree, 29 changed and 534 total file hashes match. Worktree unchanged after testing |
| `npm run check` | 823/823 in 83 files, then the lab browser suite |
| Other CI steps | Types, asset checks, two local migration runs and both dry-run bundles pass |
| Reviewer's own probe of the Wrangler bundles | 51/51. Staff access without Access, forged assertions, key outages, 13 bad Turnstile answers, webhook signatures, CSRF, foreign origins, log contents, production exclusion |
| Defects put back on purpose | 20 tried, covering A-1 to A-5, B-3, B-4 and C-1, C-3 to C-6. The permanent tests caught each one |
| Combined with commerce, throwaway copy | 988/988 in 90 files. D1 0001 to 0021 |
| Commerce files | 41/41 recorded hashes match |
| Migrations | 0001 to 0018 unchanged since `0441166`. 0019 is new. Empty replay, integrity and foreign keys pass |
| Changed test expectations | Reviewed. None was weakened |

C-2 was checked by reading the code and rerunning its browser tests, not by putting the defect back. A-6 is about the
tests themselves: they now run the real bundle in workerd. Staff API calls without Access are caught by the
browser suite and a unit test, but not by `hosted-workerd.test.ts`.

### The seven `inputGateBroken` lines

Not a defect in this candidate. Three older test files break a deferred foreign key on purpose, and local D1
reports that at commit as an internal error. The reviewer reproduced it with two plain tables: the data rolled
back and the next write worked. All 67 hosted tests print none. How hosted D1 words this error was not tested, so check
it in the first hosted run.

## Findings

None blocks local engineering acceptance. H-1 to H-4 must be closed before the hosted step named.

| ID | Blocks | Finding |
| --- | --- | --- |
| H-1 | Hosted staff access | There is no approved way to create the first owner. See below |
| H-2 | Hosted sign-up | Onboarding cannot finish until Terms and Privacy versions are in `consent_documents`. Only test fixtures insert them. With none, registration and email verification succeed and the account then stays unfinished |
| H-3 | Hosted activation | Every refused staff API request writes two D1 rows, with no limit: 100 requests wrote 200 rows. It also happens on the workers.dev address. Enough requests would use up the free daily D1 writes and stop sign-in. Keep Access in front of every address, and stop writing rows for requests that carry no assertion, or limit them |
| H-4 | Hosted email status | If Access covers the whole host, Resend cannot reach `/api/v2/webhooks/resend`. It needs an Access exception for that exact path only. The Worker still checks the signature. `MANUAL_SETUP` currently says to cover everything and never add a callback bypass, so the owner must approve this one exception |
| H-5 | Nothing | Discord publishes `discord.com/api/oauth2/authorize`; the code uses `discord.com/oauth2/authorize`. Confirm in the live test |

Not testable locally: real Access, Google, Discord, Resend and Turnstile, including whether the Turnstile widget
works under the page's `no-referrer` policy.

### Status after 22B (17 December 2026)

Local fixes in the [uncommitted candidate](COMMERCE_CANDIDATE.md), not independently reviewed. The GO above does not cover them.

| ID | Now |
| --- | --- |
| H-1 | `scripts/owner-provision.mjs invite` and `bootstrap`. Tested with a local database only |
| H-2 | The same script publishes Terms and Privacy. Registration is closed until both are in force |
| H-3 | Refused staff requests stop writing rows at a limit and answer 429 |
| H-4 | Open. The owner decides on two exact-path exceptions, step 7 of the [handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) |

## First owner on the hosted preview

**Status.** Does not block local engineering acceptance. Blocks hosted staff activation.

**Recommendation: the existing offline operator plan, run once by the owner from their own machine against the
preview database.** It matches the approved decision (offline first-owner bootstrap, audited recovery, no HTTP
route). The database already enforces most of it: a one-time marker that cannot be reset, verified user,
ten recovery codes, and an audit row in the same transaction.

What to build, as a separate reviewed change:

1. Let `operatorPlan` accept `preview` for `invite` and `bootstrap` only. Keep `production` refused, and keep
   the transfer actions on `development` until their own runbook is reviewed.
2. A local script that opens `fivemdepot-dev` through a Wrangler remote binding and calls `db.batch()`, which
   Cloudflare documents as [one transaction](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch).
   Pin the database ID, refuse `fivemdepot-db`, and put no operator code in either Worker bundle.
3. Dry run by default. It prints the action, database and user ID. The real run needs the user ID typed again.
4. The same script publishes the approved Terms and Privacy versions (H-2), with an audit row.
5. Tests: wrong environment, wrong database, unverified user, missing codes, second run, two runs at once, audit
   failure, and a check that neither bundle contains it.

Owner's order on the day: back up D1, sign up and verify on the preview, read the user ID from D1, run
`invite`, enrol two passkeys and save ten codes behind Access, run `bootstrap`, confirm that a second run is
refused, sign in as staff, then review the audit rows.

Never add default credentials, a public bootstrap route or a "first user becomes owner" rule. The remote-write guard stays on
for agents. Only the owner runs this script.

## Integration and publication

| Step | State |
| --- | --- |
| Owner acceptance of this candidate | Given in the review session, 17 December 2026 |
| Local commit of the 29 files on `auth-21a` | Done with owner approval: `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`, same tree |
| Integration into local `develop` | Done 17 December 2026 with owner approval: fast-forward from `ee84978` to `dc6c14d`, same tree |
| Push to `origin/develop` | Done 17 December 2026. The owner authorized `dc6c14d` and its ancestor `ee84978` only, on condition that builds for other branches are off (confirmed), and an agent verified the result. Agents are still blocked from pushing. This does not approve the earlier authorization gaps afterwards; they stay on record |
| CI on the exact revision | Green, first attempt, no retry. See below |

`worker/src/index.ts` was the only file that commerce also changed. It now holds the authentication version. The
five commerce lines moved to `preview.ts`, uncommitted with the rest of commerce. The other 40 commerce files
still match their recorded hashes. All earlier uncommitted work is backed up in the git-ignored
`.wrangler/integrate-dc6c14d/`.

Checks after integration, Windows, Node 22.24.0:

| Check | Result |
| --- | --- |
| Exact commit | Patch hash and all 534 file hashes match the accepted manifests |
| Exact commit, clean `auth-21a` worktree | Types, lint and build pass. `hosted-workerd.test.ts` 58/58. The full 823/823 run was reused, not repeated |
| `npm run check`, integrated workspace | Exit 0. 988/988 in 90 files, then both browser suites. Seven `inputGateBroken` lines, as before |
| Production dry-run bundle, integrated workspace | 890.59 KiB. No commerce, Tebex or hosted identity source or marker. Checked by hand, not by a permanent test |

Publishing also publishes `ee84978`, which is not on GitHub yet. The owner could not confirm every past
authorization for `0441166` and `ee84978`, so the publication approval should name `ee84978` explicitly.

Remote state read on 17 December 2026, read-only: `origin/develop` `0441166` with green push and PR checks,
`origin/main` `5427eab`, production version `06d22f52-572c-4eb1-bc11-a72b89a274d2`, preview version
`02bbab84-93cb-41f1-845c-4ffb53f589f3`, no Worker secrets. The last two `develop` commits checked had only the GitHub check and no
Cloudflare build; `main` had one.

Trigger isolation, read after integration on 17 December 2026 without changing anything. GitHub: the CI workflow is
the only one that runs on these branches, it deploys nothing, there are no repository webhooks, and PR #1 has no
auto-merge. Cloudflare dashboard: `fivemdepot` has production branch `main`, "Disable builds" on and no deploy hooks.
`fivemdepot-preview` has no Git connection. The "Previews Base" tab of the `fivemdepot` build settings could not
be opened then. **Read later on 17 December 2026 in the dashboard, before publication:** "Builds for Preview branches" is off,
and "Disable builds" is still on for production.

### After publication, 17 December 2026

`origin/develop` and the head of PR #1 are `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`. Only the two authorized commits were added. The commerce
candidate is not part of them.

| Check | Result |
| --- | --- |
| [Push run](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49936429017) | 15/15 steps, 823/823 tests in 83 files, Windows, Node 22.23.5 |
| [PR #1 run](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49936439359) | 15/15 steps, 823/823 tests in 83 files, Windows, Node 22.24.0, on the merge of `dc6c14d` into `main` |
| Cloudflare builds | None. GitHub Actions is the only check on the commit, and GitHub lists no deployment for it |
| `main` | Unchanged, `5427eab` |
| Production and preview Workers | Unchanged: `06d22f52-572c-4eb1-bc11-a72b89a274d2` and `02bbab84-93cb-41f1-845c-4ffb53f589f3`. Both secret lists are empty |
| PR #1 | Open, not merged, no auto-merge |

Each log has the seven known `inputGateBroken` lines. This is CI for the sign-in code only. No hosted function is active.

### MP22A closure, 17 December 2026

**Closed.** Scope: integrate, publish and verify the accepted sign-in commit. Live state was read again at closure and matches the table above.

| Part | State |
| --- | --- |
| Independent engineering review (MP21B) | GO, accepted by the owner |
| Integration into local `develop` | Done, fast-forward |
| Publication to `origin/develop` | Done, authorized for these two commits only |
| CI on the exact revision | Push and PR green |
| `main`, production, preview, PR #1 | Unchanged, not merged |

Not closed by this: the authorization gaps for `0441166` and `ee84978` in the [handoff](NEXT_PHASE_HANDOFF.md), findings H-1 to H-5, hosted checks
with real providers, Phase 4J, and production. The local fixes for H-1 to H-3 belong to the separate MP22B candidate, which is on HOLD, uncommitted
and unchanged by this closure.

Next work: [independent review of the MP22B candidate](COMMERCE_CANDIDATE.md#independent-review-assignment), then the
[MVP launch assignment](MVP_LAUNCH_ASSIGNMENT.md).
