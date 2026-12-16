# Phase 4 owner decisions

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Local 4B awaits the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

**For owner review · 14 December 2026.** Each decision has a recommendation; none is recorded as
decided. Reply with the decision ID and your choice (for example "OD-1 approve, OD-2 defer"). Never
include secret values. Existing plan decisions are referenced by their D-number in
[MASTER_PLAN §6](MASTER_PLAN.md#6-owner-decisions-required-before-or-during-implementation).

## Owner status · 14 December 2026

Phase 4A research accepted **for independent review** (Codex). Codex also reviews the security
recommendations, cost estimates, database design, these decisions and the separate UI/UX plan.
Further implementation needs owner approval after that review.

| Item | Owner position |
|---|---|
| OD-0 to OD-18 | **Pending independent review.** None decided |
| OD-4 hash benchmark | To be performed by **Codex**, not by this session |
| Phase 4C database foundation | **Do not start** |
| OD-2 / D2 Workers Paid | **Not approved** |
| Google and Discord OAuth | Preferred |
| OD-5 / D6 email | Resend preferred |
| Turnstile | Preferred |
| OD-8 administrator MFA | **Mandatory** (direction confirmed; factor and recovery details still pending review) |

Restrictions in force: no application source changes, dependency installs, migrations, commits,
pushes, deployments or paid activation.

## Decisions needed before Phase 4 starts

| ID | Decision | Options | Recommendation | Blocks |
|---|---|---|---|---|
| **OD-0** | Authorise Phase 4 implementation | Start 4B–4C now · wait | Start with 4B local-only work and 4C after the remaining Phase 3 owner check is recorded | Everything |
| **OD-1** | Identity architecture and library | First-party module on Hono and D1 with oauth4webapi, SimpleWebAuthn, `@oslojs/otp` · Better Auth (hardened) · managed provider | **First-party module** ([comparison](AUTH_PROVIDER_COMPARISON.md#4-selection)). Better Auth is the runner-up if delivery speed matters more than direct control | 4C |
| **OD-2** | Workers plan (existing **D2**) | Paid now (USD 5/month minimum) · Paid before password launch · stay Free | **Approve Paid before any hosted password use.** Until then build passwords but keep them disabled ([cost analysis](AUTH_COST_ANALYSIS.md#4-option-comparison)) | Hosted passwords, Cloudflare email |
| **OD-3** | Sign-in methods at launch | Google + Discord + magic link · plus email and password · plus customer passkeys | **Google, Discord, magic link at first; email and password after OD-2 and OD-4; customer passkeys later** | 4D–4F scope |
| **OD-4** | Authorise the isolated hash benchmark and the CPU budget | Local only · local and hosted · none | **Local now; hosted on an isolated benchmark Worker after OD-2.** Budget proposal: p95 ≤ 500 ms CPU per hash. Parameters are never lowered to meet a budget | Password hashing |
| **OD-5** | Email provider and sender (existing **D6**) | Resend · Cloudflare Email Service · Postmark · Amazon SES | **Resend primary, Cloudflare Email Service fallback after Paid**; sender subdomain `dev-mail.fivemdepot.com` for development ([email comparison](EMAIL_PROVIDER_COMPARISON.md#3-recommendation)) | 4F |
| **OD-10** | Legacy accounts (existing **D7**) | Fresh start · migrate with forced reset · migrate with bcrypt verify | **Fresh start.** If real customers must move, migrate profiles without password hashes and require a reset email; never import staff roles or sessions | Any import |

## Decisions needed during Phase 4

| ID | Decision | Recommendation | Needed by |
|---|---|---|---|
| **OD-6** | Session lifetimes | Customer 24 h idle / 7 d absolute; remember me 30 d idle / 60 d absolute; staff 30 min idle / 8 h absolute, no remember me | 4C |
| **OD-7** | Password policy | Minimum 15 characters without MFA (8 with MFA enabled), maximum 128 characters, no composition rules, block the 1,000 most common passwords locally; **optional** breached-password check through the Have I Been Pwned range API (sends only a 5-character hash prefix to a third party; needs your privacy approval) | 4D |
| **OD-8** | Staff MFA and recovery | Mandatory for every staff role: two passkeys, or one passkey plus TOTP; 10 recovery codes; recovery of a staff member by another owner with an audit entry; no support-chat recovery | 4H |
| **OD-9** | Cloudflare Access on production admin paths | Yes: owner-only Access application on `/admin*` and `/api/v2/admin/*` of `fivemdepot.com` at cutover, plus Worker-side JWT check. Customer paths never behind Access | Phase 10 (designed in 4H) |
| **OD-11** | Usernames | Optional public username (unique, 3–24 characters, reserved words blocked) plus required display name | 4D |
| **OD-12** | Account deletion | Request after reauthentication, 14-day grace period, then anonymise; keep order, entitlement, consent and audit records pseudonymously for the legal period you confirm | 4G (execution after legal advice) |
| **OD-13** | Terms and Privacy versions | Version identifiers for the current documents, accepted at registration and recorded in `consent_records`; legal text depends on **D9** | 4D |
| **OD-14** | Retention periods | Security events 180 days; audit log at least 2 years; ended sessions 30 days; tokens 7 days after use ([database §5](AUTH_DATABASE_DESIGN.md#5-expiration-handling-and-retention)) | 4G |
| **OD-15** | Turnstile placement and limit thresholds | Turnstile on register, password login, forgot password, magic link and resend; thresholds from [threat model §6](AUTH_SECURITY_THREAT_MODEL.md#6-rate-limiting-and-turnstile) | 4D |
| **OD-16** | Avatars | Generated initials only until R2 (Phase 6); do not display provider avatar URLs | 4G |
| **OD-17** | New sign-in notifications | On by default for new device or country; customer may turn off; always on for staff | 4G |
| **OD-18** | Independent audit in 4J | Separate agent review session at no cost, plus an external reviewer before public launch if budget allows | 4J |

## Documents to update once decisions are recorded

| Document | Change |
|---|---|
| [MASTER_PLAN §5](MASTER_PLAN.md#5-security-baseline-non-negotiable-for-every-phase) | Replace "PBKDF2 at the highest iteration count Workers supports" with the benchmarked scrypt decision; make staff MFA mandatory |
| [MIGRATION_PLAN §4.2 and §7](MIGRATION_PLAN.md) | Table names from [AUTH_DATABASE_DESIGN](AUTH_DATABASE_DESIGN.md); AUTH-1 password length per OD-7; AUTH-9 per OD-10 |
| [ENVIRONMENT_VARIABLES](ENVIRONMENT_VARIABLES.md) and `.dev.vars.example` | Add `MFA_ENCRYPTION_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and the feature flags |
| [MANUAL_SETUP §E–F](MANUAL_SETUP.md#e-sign-in-providers-phase-4) | Point to [OAUTH_MANUAL_SETUP](OAUTH_MANUAL_SETUP.md); separate development and production clients |
| [PHASE4_PREREQUISITES](PHASE4_PREREQUISITES.md) | Replace the PBKDF2 600,000 target with the benchmark matrix |

These edits are not made yet, so the existing verified documents stay unchanged until you decide.
