# Implementation readiness: Phase 4F to Phase 5

14 December 2026 · **Planning only. Nothing here authorizes implementation.** 4E awaits independent security approval;
4F is on HOLD; production HOLD. No source, test, dependency, shipping or Cloudflare change was made.

| Document | Covers |
|---|---|
| [ROADMAP](ROADMAP.md) | Batches, dependencies, approvals, acceptance, costs |
| [OWNER_DECISIONS](OWNER_DECISIONS.md) | The single open-decision list |
| [OWNER_SETUP_CHECKLIST](OWNER_SETUP_CHECKLIST.md) | What to set up, now and later |
| [PHASE4F_SPEC](PHASE4F_SPEC.md) | Email, magic links, recovery, capture, reconciliation, budgets |
| [PHASE4G_SPEC](PHASE4G_SPEC.md) | Account, sessions, email change, export, deletion |
| [PHASE4H_CHECKLIST](PHASE4H_CHECKLIST.md) | Staff RBAC, MFA, passkeys, recovery, audit |
| [PHASE4I_FRONTEND_SEQUENCE](PHASE4I_FRONTEND_SEQUENCE.md) | Frontend integration order and states |
| [PHASE5_SEQUENCE](PHASE5_SEQUENCE.md) | Commerce integration order |

## Phase 4E candidate check (14 December 2026, before these files were added)

Base `9334ec2`, index empty. `fingerprint.mjs` without `--write` reproduced the manifest: 53-path candidate
`6e07493a…3b83ceb`, 34-path code set `c18af977…167409`, commerce set `95dffb51…dee6b6`. All 58 entries in
`SHA256SUMS.txt` matched. No test run.

**Re-checking later:** `fingerprint.mjs` counts every untracked file outside `docs/design/commerce/`, so this folder now
appears as `UNCLASSIFIED` and changes its `candidate` and `code` digests. That is not candidate drift. Verify with:

```bash
sha256sum -c .wrangler/review-4e-9334ec2/SHA256SUMS.txt
```

Do not run it with `--write`, and exclude this folder from any 4E commit.

## Status of these specifications

Statements about existing behaviour come from reading the current source and migrations. Designs for new work are
proposals that were not executed; in particular, the schema-free resume path in 4F §4 must be proved by a failing test
first. `TASK_TRACKER.md` was not updated because it is part of the frozen candidate.
