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

## Transition completed on 13 December 2026

The owner authorized the feature publication and a local fast-forward to `develop`.
GitHub Desktop had stored the 36 remediation files in a stash. They were restored onto the
matching clean base, compared with that snapshot, verified and committed. The original stash
was retained as a backup. Do not apply it again over the integrated work.

Local `develop` started at the confirmed `main` tip `5427eab`. After successful hosted feature
CI, `git merge --ff-only feat/phase3-cloudflare-infra` advanced it to `13d899e` and a normal
push created the remote branch. No merge commit or release PR was needed for that transition.
See [hosted verification](HOSTED_VERIFICATION_REPORT.md) for the application checkpoint.

## Routine use

1. Start on a clean `develop`. Check local and remote changes before updating. If authorized,
   update with `git pull --ff-only origin develop`. Stop on divergence and review both histories.
2. Use an optional feature branch only for work needing isolation. Verify with `npm ci` and
   `npm run check`. Review the exact outgoing paths, exclude credentials and media and get
   authorization before committing or publishing. Feature pushes now run the same Windows job.
3. For a feature PR, target `develop`. Verify the current SHA and check the diff before an
   approved merge. Keep branch deletion, history edits and forced updates out of automation.
4. Release only by an owner-approved PR from `develop` to `main` after hosted preview,
   asset rights, credential containment, backup and recovery checks. Include parity IDs,
   verification, remaining risks and manual steps. The production hold remains active.

## GitHub settings for one owner

[Protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
are available even on GitHub Free for public repositories. This repository is public. The paid
plan was not queried. No upgrade is needed for the recommended baseline.

- Protect `main` now. Require a pull request, block force pushes and deletions, resolve
  conversations and apply restrictions to administrators. Keep required approvals at zero
  while the owner is the only reviewer. The owner reviews the diff before merging. Agents
  cannot supply an independent GitHub approval. Require one approval if another maintainer joins.
- Select the actual **Windows verification** status from
  GitHub Actions, require it on `main` and require an up-to-date base. Check that direct updates
  are blocked in the effective rules. Restrict releases to `develop` in review.
- On `develop`, block deletion and force pushes, keep owner-directed updates possible and
  run CI on pushes and PRs. Fix a failed push before further integration. No extra permanent
  staging or agent-specific branches. Keep secret scanning and push protection enabled.
- The local workflow uses a standard Windows runner, read-only contents, no persisted Git
  credentials or deploy secrets and pinned actions. It packages preview locally. Keep Actions
  and Cloudflare build permissions separate. Do not expose provider tokens to PR code.

## Owner dashboard steps

1. Open [repository branch settings](https://github.com/Mr-Dx-DEV/FiveMDepot/settings/branches)
   as an administrator. Under Branch protection rules select **Add classic branch protection rule**.
   Enter exactly `main` in Branch name pattern. If a rule now exists, edit it instead.
2. Select **Require a pull request before merging**. Leave **Require approvals** unchecked
   for the one-person team. Select **Require conversation resolution before merging**.
3. Select **Require status checks to pass before merging** and **Require branches to be up
   to date before merging**. Search for **Windows verification** and select the GitHub Actions
   check from the successful run. Do not select a similarly named external status.
4. Select **Do not allow bypassing the above settings**. Keep **Allow force pushes** and
   **Allow deletions** unchecked. Save the rule. If a required check is unavailable, leave
   the release hold in place until a trusted check can be selected and verified.
5. Add a separate rule matching `develop`. Block deletion and force pushes, leaving routine
   owner-authorized development pushes available. Check Settings → Rules → Rulesets for
   overlapping rules. Keep source review on release PRs since a classic target rule alone
   does not enforce the head branch.
6. Verify with `gh api repos/Mr-Dx-DEV/FiveMDepot/branches/main --jq .protected` and inspect
   the required check and bypass settings in the UI. Never test by pushing to main.
   Keep secret scanning and push protection enabled. See [GitHub instructions](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/managing-a-branch-protection-rule).
