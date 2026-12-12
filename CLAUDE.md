# CLAUDE.md

@AGENTS.md

The shared rules in `AGENTS.md` (imported above) apply in full. Notes specific to Claude Code:

- At the start of a task, read `docs/project/TASK_TRACKER.md` and the relevant section of
  `docs/project/MASTER_PLAN.md`. Do not start a phase the owner has not approved.
- Platform: the owner works on Windows (PowerShell primary, Git Bash available). Use forward-slash
  paths in scripts. Wrangler login is interactive, so ask the owner to run `! npx wrangler login`.
- Before writing code that uses Hono, Wrangler, D1, R2, Workers APIs or Tebex APIs, check the
  current official docs (Context7 or the official sites). Limits and APIs change.
- Never run `wrangler deploy` without `--env preview`, and only when the task asks for it. Never
  run remote D1 commands against production.
- Commit only when the owner asks. Never push to `main`. Use a feature branch and a PR.
- When you find a secret, report the file and line, never the value.
- Ask before any action that costs money, touches the owner's third-party accounts, or changes
  legacy PHP files.
- Keep `docs/project/TASK_TRACKER.md` current in the same change as the work.
- Run `npm run check` before reporting work as done, and paste the real summary lines.
- `wrangler dev` and `wrangler deploy --dry-run --env preview` stay local; anything else that talks to Cloudflare
  needs the owner's login and approval.
