# Owner setup checklist

14 December 2026 · Ordered by when you need it. Step detail stays in the
[provider guide](../../project/PHASE4_PROVIDER_SETUP_GUIDE.md) and [manual setup](../../project/MANUAL_SETUP.md).
Never paste secrets into chat, commands or documents.

## Now

**No provider, DNS, secret or Cloudflare setup is needed now.** Only:

- [ ] Assign an independent reviewer for Phase 4E and record the verdict
- [ ] Decide the items marked "before 4F" in [OWNER_DECISIONS](OWNER_DECISIONS.md)
- [ ] Keep a second copy of `.wrangler/review-4e-9334ec2/` (it is git-ignored and could be lost with caches)
- [ ] Still open from Phase 1, independent of this roadmap: rotate exposed credentials, verify or disable the seeded
      admin, confirm media containment (MANUAL_SETUP A and J)

## Later, each with its own approval

| When | Step | Detail | Cost |
|---|---|---|---|
| After 4E acceptance | Approve the Git checkpoint, then the `develop` push | [checkpoint plan](../../project/PHASE4E_CHECKPOINT.md#safe-git-checkpoint-plan) | $0 |
| Before 4H | Approve SimpleWebAuthn installation; choose two authenticators | platform passkeys work; hardware keys optional | $0, keys extra |
| Before hosted preview (after 4I + pre-host review) | **Preview domain**: keep the protected `workers.dev` preview for OAuth, or approve `auth-preview.fivemdepot.com`; freeze it before any passkey enrollment | guide §2 | $0 |
| same | Complete the authenticated browser record | [checklist](../../project/PHASE4_READINESS_CHECKLIST.md#owner-browser-record) | $0 |
| same | **Turnstile**: Managed widget for the preview hostname; `TURNSTILE_SITE_KEY` var, `TURNSTILE_SECRET_KEY` secret | guide §5 | $0 |
| same | **Google OAuth**: separate dev project, `openid email` only, exact callback | guide §3 | $0 |
| same, only if S256 PKCE is confirmed | **Discord OAuth**: `identify email`, exact callback | guide §4 | $0 |
| same, last | **Resend**: `dev-mail.fivemdepot.com`, DKIM/SPF/DMARC, sending-only key, tracking off, allowlisted recipients | guide §6 | $0 within free quota |
| Tebex spike (S0) | Confirm FiveM store, D3 legal check; create a **test** store and test packages with no real assets. Never enable Test Mode on the live store | [architecture §13](../commerce/PHASE5_COMMERCE_ARCHITECTURE.md#13-costs-and-owner-requirements) | $0 if a second free store is allowed (unverified) |
| Tebex preview (S7) | Set the four Tebex secrets, register the webhook, approve the scoped Access bypass | MANUAL_SETUP D | transaction fees apply to live sales only |
| After 4H, on preview | **Administrator passkeys**: enroll two, store ten codes offline, rehearse recovery, run bootstrap once | [4H checklist](PHASE4H_CHECKLIST.md) | $0 |
| Production cutover | Production OAuth clients, sender, widget, Tebex webhook, `fivemdepot-db`, Access policy on admin paths, legal pages | separate release decision | decide then |

## Environment-specific configuration

Use separate values per environment. Add no binding without its real id.

| Name | Kind | Local development | Preview | Production |
|---|---|---|---|---|
| `ENVIRONMENT`, `SITE_ORIGIN`, `LOG_LEVEL` | var | set in `wrangler.jsonc` | set `SITE_ORIGIN` to the frozen host | exists |
| `SESSION_SECRET` / identity root key | secret | `.dev.vars` fake value | owner | owner, distinct |
| `GOOGLE_CLIENT_ID`, `DISCORD_CLIENT_ID`, `TURNSTILE_SITE_KEY` | var | mock / test keys | new | new |
| `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY` | secret | mock / test keys | owner | owner |
| `EMAIL_PROVIDER`, `EMAIL_FROM` | var | capture | `resend`, dev sender | production sender |
| `EMAIL_API_KEY` | secret | none | owner | owner |
| `TEBEX_*` | secret | fake | test store | live store |
| Feature flags (signup, magic link, providers, commerce) | var | off | enabled one at a time | off until release |

Code does not read most of these yet; wiring them is itself a gated change.
