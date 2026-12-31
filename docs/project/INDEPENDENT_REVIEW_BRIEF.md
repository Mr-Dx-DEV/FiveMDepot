# Independent review brief: hosted authentication (`ee84978`)

Written 16 December 2026 by the session that implemented the candidate. Treat everything here as
pointers and claims from the implementer, not as evidence.

| Item | Value |
| --- | --- |
| Candidate | `ee84978a65e6b64a115d0447fd30715dfb2494f9` (local commit on `develop`, not pushed) |
| Base | `044116682c812b0a9e9c25760299b908779f20fe` (`origin/develop`) |
| Scope | The 44 files in `git diff --name-only 0441166 ee84978` |
| Authorized | Independent review |
| Not authorized | Commit, push, merge, deployment, remote migration, secrets, provider activation |
| Out of scope | The commerce candidate (uncommitted files in the main working tree). It gets its own review |

## Step 1: confirm eligibility, or stop

The owner's appointment of a fresh Claude Opus session is a proposal. It takes effect only if the
session can truthfully confirm all of these and records the answers in its report:

1. It is a new session, not resumed, continued or forked from session
   `46636dea-abe8-4bf6-877a-2173bef887d1` (the implementer), and not a subagent of it.
2. It did not write, remediate, coordinate or commit any MP13 to MP18 work.
3. The owner started it directly.
4. It meets OD-18 and OQ18 (`PHASE4_OWNER_DECISIONS.md`) and the independence rows in
   `MANUAL_SETUP.md`.

If any answer is no or unknown, stop and tell the owner. State this limitation in the report: the
reviewer and the implementer are the same model family, and the project's auto-memory loads into both.

## Step 2: review a clean copy

The main working tree holds uncommitted commerce changes to files that are also in this diff. Review
from a separate worktree at the exact commit:

- `git worktree add --detach <empty folder outside the repository> ee84978`
- Node 22.19 or later in the 22 line, then `npm ci`
- `npm run check`, which includes the browser test (it needs a local Chrome)

Do not edit implementation files. Report defects. Someone else fixes them.

## Step 3: do not rely on these as evidence

- The "15C GO" in `NEXT_PHASE_HANDOFF.md`. The implementer issued it, so it is not independent.
- `PHASE4I_*.md` and `MP18B_FROZEN_CANDIDATE.md` in the repository root.
- Auto-memory notes about a 4I or 12A GO.
- Test counts reported by the implementer.

The earlier Codex GOs (12A and 13D) cover `0441166` and before. They do not cover this diff.

## Step 4: what to decide

| Area | Questions |
| --- | --- |
| Activation | Does hosted identity stay unavailable unless every gate and secret is present? Can a partial configuration open any route? Does production stay off? |
| OAuth | State, PKCE, redirect URI and provider identity checks with the live transport, not only the mock. Was the BF-1 fix applied at every site? |
| Sessions and CSRF | Cookie attributes, rotation, revocation, Origin and token checks on every state change |
| Staff access | Access JWT issuer, audience, algorithm, key rotation and fetch failure. MFA and step-up cannot be skipped |
| Mail and webhooks | Resend signature, replay, timestamps, and no account enumeration |
| Abuse limits | Fail closed when the limiter or Turnstile is unavailable |
| Scheduler and migration 0019 | Retention jobs, audit rows, upgrade of a populated database, no edit to applied migrations |
| Logs and errors | No tokens, addresses or stack traces |
| Tests | Do they exercise the real hosted path? Were assertions weakened or removed relative to `0441166`? |

Also look at the workerd "internal error" lines (`inputGateBroken`) in the test log. The implementer
saw them in a passing run. Decide whether they belong to this candidate.

## Step 5: report

Give one result, **GO** or **HOLD**, for `ee84978` only. Include the eligibility answers, exact
commands with exit codes, and findings with file and line. Say what you could not verify.

A GO does not authorize publication. The owner must then approve the push explicitly. The gaps in the
historical authorization record (`NEXT_PHASE_HANDOFF.md`) stay recorded as gaps either way.

## Prompt for the owner to paste into a new session

```text
You are proposed as the independent reviewer for FiveMDepot commit ee84978. Read
docs/project/INDEPENDENT_REVIEW_BRIEF.md. First answer its Step 1 eligibility questions and stop if any
answer is no or unknown. If eligible, do the review in a separate worktree as described. Do not edit
implementation files, commit, push, deploy, run remote migrations or change any provider. Finish with
one GO or HOLD for ee84978 only. A GO does not authorize publication.
```
