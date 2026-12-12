# FiveMDepot Git workflow

Owner decision, 13 December 2026. Applies equally to Claude Code, Codex CLI and Antigravity CLI.

| Branch | Purpose | How changes enter |
|---|---|---|
| `main` | Stable production, connected to Cloudflare | Owner-approved release PR from `develop` after all gates pass |
| `develop` | Daily integration and local development | Small tested commits authorized by the owner, or a PR for isolated changes |
| `feat/*` | Optional temporary isolation | Start from updated `develop`, return by PR to `develop` |

Only one tool should edit a given file at a time. Inspect `git status --short --branch`,
`git branch -avv` and `git diff --stat` before starting. Keep unfinished work in place.
Avoid raw diffs of credential removals, stashing other tools' changes and automated resets.

## One-time transition

GitHub currently has `main` and `feat/phase3-cloudflare-infra`. The local and cached remote
tips were `5427eab`. The 19 worktree entries present before remediation included untracked
migrations, tests and docs. The remote feature branch alone does not contain that work.

1. Stay on the feature branch. Review tracked and untracked files, especially 0001, 0002,
   tests, generated bindings, workflow and docs. Review credential removals privately.
   Run `npm ci` and `npm run check`. Confirm the dashboard cannot deploy non-production
   branches to production and that PRs have no build secrets.
2. After approval, refresh remote refs and verify the feature base against current `main`.
   If either tip moved, review divergence first. On approval create **one** remote `develop`
   from the verified `main` tip in GitHub. No need to switch the dirty worktree.
3. Obtain permission to commit reviewed paths and publish the current feature branch.
   Include all dependencies of the infrastructure change. Avoid blanket staging. Verify the
   outgoing diff for secrets and generated state. Never force-push.
4. With approval open the feature PR **to develop**. Require a green Windows verification
   result on its current SHA, inspect the PR and merge only on owner authorization. Preserve
   the branch. Once the worktree is clean and the remote is refreshed, track `origin/develop`
   locally. Use fast-forward-only updates for routine sync.
5. Subsequent releases go through a separate `develop` → `main` PR. Include parity IDs,
   hosted preview evidence, migration and backup checks, manual steps and a verified rollback
   target. Treat a merge as a deployment. The current release remains on hold.

## GitHub settings for one owner

[Protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
are available even on GitHub Free for public repositories. This repository is public. The paid
plan was not queried. No upgrade is needed for the recommended baseline.

- Protect `main` now. Require a pull request, block force pushes and deletions, resolve
  conversations and apply restrictions to administrators. Keep required approvals at zero
  while the owner is the only reviewer. The owner reviews the diff before merging. Agents
  cannot supply an independent GitHub approval. Require one approval if another maintainer joins.
- After the first successful workflow, select the actual **Windows verification** status from
  GitHub Actions, require it on `main` and require an up-to-date base. Check that direct updates
  are blocked in the effective rules. Restrict releases to `develop` in review.
- On `develop`, block deletion and force pushes, keep owner-directed updates possible and
  run CI on pushes and PRs. Fix a failed push before further integration. No extra permanent
  staging or agent-specific branches. Keep secret scanning and push protection enabled.
- The local workflow uses a standard Windows runner, read-only contents, no persisted Git
  credentials or deploy secrets and pinned actions. It packages preview locally. Keep Actions
  and Cloudflare build permissions separate. Do not expose provider tokens to PR code.
