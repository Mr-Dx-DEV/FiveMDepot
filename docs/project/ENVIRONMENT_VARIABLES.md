# Environment Variables and Secrets

Last updated: 2026-12-13

Where values live:
- **Vars** (not secret): `vars` in `wrangler.jsonc`, per environment. Committed.
- **Secrets**: `npx wrangler secret put NAME --env preview` for the preview Worker, and
  `npx wrangler secret put NAME` (owner only) for production, or the dashboard → Worker → Settings →
  Variables and Secrets. Locally: `.dev.vars` (git-ignored; template `.dev.vars.example`).
- Never paste secret values into chat, issues, commits, docs or logs. Agents never print secret
  values; `wrangler secret list` shows names only.

The config is validated at startup (`worker/src/lib/config.ts`); errors name the key, never the
value. New variables are added there with a schema when the code first needs them.

## Used today

| Name | Kind | development | preview | production | Notes |
|---|---|---|---|---|---|
| `ENVIRONMENT` | var | `development` | `preview` | `production` | the proposed `APP_ENV`; not duplicated |
| `LOG_LEVEL` | var | `debug` | `debug` | `info` | |
| `SITE_ORIGIN` | var | `http://localhost:8787` | empty | `https://fivemdepot.com` | the proposed `APP_URL`; required and https in production |

Production has **no secrets** set today (`wrangler secret list --name fivemdepot` → `[]`).
Local development needs no `.dev.vars` file.

## Planned (not read by code yet, not configured anywhere)

| Name | Kind | Phase | Set by | Notes |
|---|---|---|---|---|
| `SESSION_SECRET` | secret | 4 | owner | 32+ random bytes; HMAC key (CSRF, IP hashing). Generate locally, e.g. `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` and pipe into `wrangler secret put` |
| `GOOGLE_CLIENT_ID` | var | 4 | agent (value from owner) | public identifier; can live in `vars` |
| `GOOGLE_CLIENT_SECRET` | secret | 4 | owner | rotate the old one (MANUAL_SETUP E23) |
| `DISCORD_CLIENT_ID` | var | 4 | agent (value from owner) | public identifier |
| `DISCORD_CLIENT_SECRET` | secret | 4 | owner | rotate the old one |
| `TURNSTILE_SITE_KEY` | var | 4 | agent (value from owner) | public. Local test key `1x00000000000000000000AA` |
| `TURNSTILE_SECRET_KEY` | secret | 4 | owner | local test key `1x0000000000000000000000000000000AA` (replaces the older name `TURNSTILE_SECRET`) |
| `EMAIL_API_KEY` | secret | 4/8 | owner | provider per decision D6 |
| `TEBEX_PUBLIC_TOKEN` | secret | 5 | owner | Headless public token (not highly sensitive, kept as a secret anyway) |
| `TEBEX_PRIVATE_KEY` | secret | 5 | owner | needed to create baskets with the customer IP |
| `TEBEX_WEBHOOK_SECRET` | secret | 5 | owner | webhook signature key |

Use separate values per environment (preview vs production), especially for OAuth clients and
Tebex webhooks.

## Not configured (deliberately)

| Name | Why |
|---|---|
| `APP_URL`, `APP_ENV` | Already covered by `SITE_ORIGIN` and `ENVIRONMENT`. Two names for one value drift apart |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | No Stripe integration is planned. FiveM products are sold **only through Tebex** (AGENTS.md §2.8). Any other provider could only ever be used for non-FiveM services after the legal review in decision D3, and needs written owner approval first |
| Legacy PHP settings (`DB_*`, Lemon Squeezy keys, `config.local.php`) | The Worker does not use MariaDB or Lemon Squeezy. Rotate the old values (MANUAL_SETUP A1, G26) |

## Local `.dev.vars`

```
copy .dev.vars.example .dev.vars        (CMD)
Copy-Item .dev.vars.example .dev.vars   (PowerShell)
```

Then uncomment only what you need, with throwaway test values. `.dev.vars` and `.dev.vars.*`
(except the example) are git-ignored.
