# Phase 4 manual owner setup guide

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Local 4B awaits the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

**Prepared 14 December 2026 · not yet authorised.** These are owner-only steps for after the Phase 4
decisions in [PHASE4_OWNER_DECISIONS](PHASE4_OWNER_DECISIONS.md) are approved. Nothing here has been
done. It refines [MANUAL_SETUP §E–F](MANUAL_SETUP.md#e-sign-in-providers-phase-4) and
[PHASE4_PREREQUISITES §3](PHASE4_PREREQUISITES.md#3-owner-setup-after-decisions-and-authorization).

Rules for every step:

- **Never paste a secret value into chat, an issue, a commit, a document or a screenshot.** Agents
  only ever see variable **names**.
- Secrets live in Worker secrets (hosted) or the git-ignored `.dev.vars` (local).
- Development, preview and production each get their **own** clients, keys and secrets. Never reuse
  a production value anywhere else.
- Record only completion date, environment and variable names in [MANUAL_SETUP](MANUAL_SETUP.md).
- Stop if any console asks for payment, billing or a plan upgrade.

## 0. Variable names

| Name | Kind | Local `.dev.vars` | Preview (`fivemdepot-preview`) | Production (later) |
|---|---|---|---|---|
| `SESSION_SECRET` | secret | random, local only | random, preview only | random, production only |
| `MFA_ENCRYPTION_KEY` | secret | random | random | random |
| `GOOGLE_CLIENT_ID` | var | local client | preview client | production client |
| `GOOGLE_CLIENT_SECRET` | secret | local client | preview client | production client |
| `DISCORD_CLIENT_ID` | var | local app | preview app | production app |
| `DISCORD_CLIENT_SECRET` | secret | local app | preview app | production app |
| `TURNSTILE_SITE_KEY` | var | test key `1x00000000000000000000AA` | preview widget | production widget |
| `TURNSTILE_SECRET_KEY` | secret | test key `1x0000000000000000000000000000000AA` | preview widget | production widget |
| `EMAIL_PROVIDER` | var | `capture` | `resend` | per D6 |
| `EMAIL_API_KEY` | secret | not needed | development domain key | production domain key |
| `EMAIL_FROM` | var | `no-reply@localhost.test` | `no-reply@dev-mail.fivemdepot.com` (proposal) | `no-reply@mail.fivemdepot.com` (proposal) |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | var | not used | optional | admin Access layer |

`var` values are public and are added to `wrangler.jsonc` per environment by an agent after the owner
supplies them. `secret` values are entered by the owner only. Turnstile test keys are published by
Cloudflare ([testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)).
`SESSION_SECRET` keeps its planned name from [ENVIRONMENT_VARIABLES](ENVIRONMENT_VARIABLES.md);
`MFA_ENCRYPTION_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` are new
proposals to add there when the code reads them.

## 1. Google OAuth application

Official guides: [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect),
[web server apps](https://developers.google.com/identity/protocols/oauth2/web-server).

1. In Google Cloud console create a **new project** named `fivemdepot-auth-dev`. Do not reuse the
   legacy project (its secret was stored on the old server and must be rotated separately, MANUAL_SETUP E23).
2. Open **Google Auth Platform → Branding**. App name `FiveMDepot (Development)`. Choose a support
   email you are willing to show to testers. Leave the logo empty (a logo can trigger brand review).
3. **Audience** → User type **External** → keep publishing status **Testing** → add only your own
   test Google accounts as test users.
4. **Data Access** → add scopes `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`
   only. No other scopes.
5. **Clients → Create client → Web application**:
   - Client A, name `fivemdepot-local`: Authorized redirect URI `http://localhost:8787/auth/google/callback`.
   - Client B, name `fivemdepot-preview`: Authorized redirect URI
     `https://fivemdepot-preview.taneon88.workers.dev/auth/google/callback`.
   - No JavaScript origins are needed (server-side flow).
6. Copy each client secret **directly** into its destination (§7 local, §8 preview). Do not save it in
   a notes file. The client ID may be shared with the agent.
7. **Possible blocker (Unverified):** Google may require the redirect host to belong to an authorized
   domain you own. If it rejects the `workers.dev` host, stop and record the message. The fallback is a
   protected preview hostname under `fivemdepot.com`, which needs separate DNS and Access approval.

Notes: **Confirmed** that `sub` is the stable identifier and `email_verified` the verification claim;
refresh tokens are not used. The 100 test-user limit for Testing status is commonly cited but was
**not** confirmed in the pages read.

## 2. Discord OAuth application

Official guide: [Discord OAuth2](https://docs.discord.com/developers/topics/oauth2).

1. [Developer Portal](https://discord.com/developers/applications) → **New Application** →
   name `FiveMDepot Dev Local`. Repeat for `FiveMDepot Dev Preview`.
2. **OAuth2 → Redirects → Add Redirect**:
   - Local app: `http://localhost:8787/auth/discord/callback`
   - Preview app: `https://fivemdepot-preview.taneon88.workers.dev/auth/discord/callback`
   - **Save Changes**.
3. Do not add a bot, do not use the URL generator for bot permissions, and do not enable any scope
   beyond `identify` and `email` (the application requests these at runtime).
4. **OAuth2 → Client information**: the Client ID may be shared with the agent; **Reset Secret** and
   copy the secret directly into its destination.
5. Discord supports PKCE (S256) and returns the `iss` parameter (**Confirmed** in the OAuth2 page).
   The application will use both.

## 3. Cloudflare Turnstile

Official guides: [widget management](https://developers.cloudflare.com/turnstile/get-started/widget-management/dashboard/),
[hostname management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/).

1. Local development uses the published **test keys**; no widget is needed.
2. Cloudflare dashboard → **Turnstile → Add widget**. Name `fivemdepot-preview-auth`. Hostname
   `fivemdepot-preview.taneon88.workers.dev` (no scheme, port or path). Widget mode **Managed**.
   Pre-clearance **off**.
3. Copy the **site key** for the agent (public). Put the **secret key** directly into the preview
   secret (§8).
4. Production later: a separate widget `fivemdepot-production-auth` for `fivemdepot.com` only.

## 4. Transactional email provider (Resend, if D6 approves it)

Official guides: [domains](https://resend.com/docs/dashboard/domains/introduction),
[API keys](https://resend.com/docs/dashboard/api-keys/introduction).

1. Create the account yourself. Review the terms and acceptable-use policy and confirm your payment
   card would be accepted for a future paid tier, without entering it now.
2. **Domains → Add Domain** → `dev-mail.fivemdepot.com` (proposal). Select the region the console
   offers closest to your users.
3. The console shows SPF and DKIM records (and an optional return-path). **Stop and ask for DNS
   approval** before adding them in Cloudflare DNS. Add `_dmarc.dev-mail.fivemdepot.com` TXT
   `v=DMARC1; p=none; rua=mailto:<reporting address you control>` with the same approval.
4. After the domain verifies: **API Keys → Create API Key**, permission **Sending access**, domain
   `dev-mail.fivemdepot.com` only. Put it directly into the preview secret `EMAIL_API_KEY`.
5. Agree one or two test recipient inboxes you own. Only those receive preview mail.

## 5. Development callback URLs

| Provider | Local | Preview |
|---|---|---|
| Google | `http://localhost:8787/auth/google/callback` | `https://fivemdepot-preview.taneon88.workers.dev/auth/google/callback` |
| Discord | `http://localhost:8787/auth/discord/callback` | `https://fivemdepot-preview.taneon88.workers.dev/auth/discord/callback` |

Preview callbacks pass through owner-only Cloudflare Access, so only the owner's browser (already
signed in to Access) can complete them. Keep Access on. Do not register version URLs; they stay
disabled.

## 6. Future production callback URLs (do not create yet)

| Provider | Production |
|---|---|
| Google | `https://fivemdepot.com/auth/google/callback` |
| Discord | `https://fivemdepot.com/auth/discord/callback` |

Create these in a **separate** Google project (`fivemdepot-auth-prod`) and separate Discord
application only at the Phase 10 cutover. The Google app then needs Branding with the public
business identity (D9), a privacy policy URL and, if requested, brand verification. Never add a
production URI to a development client.

## 7. Local development secrets

```powershell
Copy-Item .dev.vars.example .dev.vars
```

Edit `.dev.vars` in your editor and fill only what Phase 4 code reads:

- `SESSION_SECRET` and `MFA_ENCRYPTION_KEY`: generate each with
  `node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))"` and paste
  into the file yourself. Do not run this where the terminal is being recorded or shared.
- Turnstile: the two test keys from §0.
- Google and Discord: the **local** clients only. Optional: tests use mocked providers and need none.
- `EMAIL_PROVIDER=capture`: emails are captured locally, nothing is sent.

`.dev.vars` is git-ignored. Confirm with `git status` that it never appears.

## 8. Cloudflare preview secrets (after explicit approval)

Run in the project directory, one name at a time. Wrangler prompts for the value without echoing it:

```powershell
npx wrangler secret put SESSION_SECRET --env preview
npx wrangler secret put MFA_ENCRYPTION_KEY --env preview
npx wrangler secret put GOOGLE_CLIENT_SECRET --env preview
npx wrangler secret put DISCORD_CLIENT_SECRET --env preview
npx wrangler secret put TURNSTILE_SECRET_KEY --env preview
npx wrangler secret put EMAIL_API_KEY --env preview
```

For the two random secrets, pipe the generator straight into Wrangler so the value never appears on
screen:

```powershell
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" | npx wrangler secret put SESSION_SECRET --env preview
```

Alternatively use the dashboard: **Workers & Pages → fivemdepot-preview → Settings → Variables and
Secrets → Add → Type: Secret**. Check that you are on `fivemdepot-preview`, never `fivemdepot`.

Caution: putting a secret can create a new deployment of the current preview version. Do it only when
a preview deployment is approved, then run the anonymous Access checks again. Verify names afterwards
with `npx wrangler secret list --env preview` (names only).

## 9. Future production secrets (owner only, at cutover)

Same names, generated fresh, entered with `npx wrangler secret put NAME` without `--env` (the
production Worker `fivemdepot`) or through the dashboard on `fivemdepot`. Agents never run these.
Production uses its own Google project, Discord application, Turnstile widget and email domain key.
Record the date and names in MANUAL_SETUP, never values.

## 10. Administrator MFA setup (after Phase 4H is on the protected preview)

1. Sign in on the preview with your own account and verify the email.
2. **Account → Security → Add passkey** on your main device (for example Windows Hello). Add a
   **second** passkey on a different device (phone or hardware security key).
3. **Set up authenticator app** (TOTP) as a backup in an authenticator you control. Enter the first
   code to confirm.
4. Save the 10 recovery codes **offline** (password manager entry or printed and stored safely). They
   are shown once.
5. Copy your user ID from the account page and give it to the agent; the agent prepares the one-time
   bootstrap command described in [threat model §7](AUTH_SECURITY_THREAT_MODEL.md#7-administrator-security).
   You review and run it against the approved database. A second run changes nothing.
6. Sign out, sign in again, confirm the staff session asks for the passkey, and confirm a role change
   asks for step-up.
7. Test recovery with a synthetic second staff account, never by disabling your own factors.
