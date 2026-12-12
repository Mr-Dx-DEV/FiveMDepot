# CLAUDE.md

@AGENTS.md

The shared rules in `AGENTS.md` (imported above) apply in full. Notes specific to Claude Code:

- At the start of a task, read `docs/project/TASK_TRACKER.md` and the relevant section of
  `docs/project/MASTER_PLAN.md`. Do not start a phase the owner has not approved.
- Platform (confirmed 2026-12-13): Windows 11, PowerShell primary, CMD supported, Git Bash
  available to Claude Code. No WSL. Use forward-slash paths in scripts. Wrangler is already logged
  in (OAuth); if a login is needed again, ask the owner to run `! npx wrangler login`.
- `wrangler dev` leaves `workerd`/`esbuild` child processes running after its task is stopped, and
  they lock `node_modules` on Windows (`npm ci` fails with EPERM). Stop the processes you started,
  by PID, before reinstalling.
- The Cloudflare Claude Code plugin (`cloudflare@cloudflare`) is installed; use its skills
  (`wrangler`, `workers-best-practices`, …) alongside the official docs.
- Before writing code that uses Hono, Wrangler, D1, R2, Workers APIs or Tebex APIs, check the
  current official docs (Context7 or the official sites). Limits and APIs change.
- Never run `wrangler deploy` without `--env preview`, and only when the task asks for it. Never
  run remote D1 commands against production.
- Commit only when the owner asks. Never push to `main`. Read `docs/project/GIT_WORKFLOW.md`.
  Use `develop` for everyday work once approved and created. Temporary `feat/*` branches are
  optional. Keep the existing branch during remediation. Get approval before any remote changes.
- Run the allowlist build before Wrangler packaging. Keep the manifest outside `dist/public`.
  Check `docs/project/ROLLBACK_PLAN.md` before proposing any release or recovery operation.
- When you find a secret, report the file and line, never the value.
- Ask before any action that costs money, touches the owner's third-party accounts, or changes
  legacy PHP files.
- Keep `docs/project/TASK_TRACKER.md` current in the same change as the work.
- Run `npm run check` before reporting work as done, and paste the real summary lines.
- `wrangler dev` and `wrangler deploy --dry-run --env preview` stay local; anything else that talks to Cloudflare
  needs the owner's login and approval.
