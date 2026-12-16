# Phase 4E test report | 14 December 2026

Windows 11, Node 26.13.0, npm 11.20.0, branch `develop` at 9334ec2 plus uncommitted Phase 4E changes. All runs were local. There was no upload, remote D1, deployment or live provider traffic.

## Results

| Check | Command | Result |
|---|---|---|
| TypeScript (Worker and Node) | `npm run typecheck` | Pass |
| ESLint | `npm run lint` | Pass, 0 problems |
| Full suite | `npm run check` (includes build) | **33 files, 462/462 passed** (baseline 388/388 across 30 files, all kept) |
| New tests | `oauth-flow` 56, `oauth-schema` 9, `auth-recovery` 9 | 74/74 passed. 0 runtime diagnostics when run alone |
| Runtime diagnostic | Full suite | One `inputGateBroken` line, reproduced by `identity-review.test.ts` alone. This is the known, documented 4D negative case |
| Build and assets | `npm run build`, `npm run verify:assets` | 74 files. Allowlist, secret scan, source and manifest passed |
| Binding types | `npm run cf-typegen -- --check` | Up to date |
| Migration fresh install | `wrangler d1 migrations apply fivemdepot-dev --local --env development --persist-to <scratch>` twice | 0001-0008 applied, then "No migrations to apply". 8 rows in `d1_migrations`. `PRAGMA foreign_key_check` empty |
| Populated upgrade | `npm run db:migrate:local` twice on the existing local DB | 0008 applied, then nothing to apply. Foreign key check empty. Tests also upgrade a populated 0007 and roll back an injected late failure (`auth-upgrade`) |
| Migration ordering | `identity-upgrade` | 0001-0007 unchanged, 0008 last, replay idempotent, catalogue snapshot unchanged |
| Preview dry run | `npm run build:preview`, `wrangler deploy --dry-run --env preview --outdir <scratch>` | 890.02 KiB / 153.46 KiB gzip, no upload |
| Bundle isolation | Scan of the dry-run bundle | 0 matches each for `oauth4webapi`, `validateApplicationLevelSignature`, `oauth_transactions`, `identityRoutes`, `oauthCallbackRoutes`, provider hosts, `__Host-fd_session`, mock and synthetic markers, `sealSecret` |
| Source isolation | `identity-security` | App, index and routes import no identity, OAuth or `oauth4webapi` module. Default app answers 404 on `/auth/google/callback` |
| Dependency | `npm ls oauth4webapi`; lockfile diff | `oauth4webapi@3.8.9` only; 11 lockfile and manifest lines |
| Diff | `git diff --check` | Clean |
| Secret scan | Changed and new files against key, token and private-key patterns | No matches. Only intentional `synthetic-*` test values |

## Coverage against the authorization

| Area | Tests |
|---|---|
| Google success | Pending signup, same-browser adoption, activation, sign-in with return path, events |
| Signed-token negatives | 18 cases (audience, issuer, expiry, future `iat`, nonce, `sub`, `azp`, foreign key, bad signature, HS256, `none`, unknown `kid`, missing ID token, token errors) |
| Discord | Success and sign-in, required `iss`, 8 negatives, email collision |
| State, binding, PKCE | Missing, repeated, unknown and tampered state. Cross-browser use without burning. Wrong verifier. Sealed blob tamper |
| Replay and concurrency | Callback replay, code reuse, three concurrent callbacks, three-way claim race, completion and session after seal |
| Expiry | 10 min transaction, 30 min pending identity, stale link proof at start and callback |
| Linking | Disabled flag, success, other account, second link, session binding, onboarding denial, unauthenticated |
| Email takeover and duplicates | Verified and unverified collisions, no merge, `UNIQUE` and trigger guards |
| Consent, activation, sessions | Adoption still requires onboarding and consent; onboarding owners cannot sign in; OAuth session trigger branch; fixation refusal |
| Redirects, CSRF, headers | Open redirect variants, Origin, CSRF, media type, strict body, query, `no-store`, `no-referrer` |
| Recovery and abuse | Rebind (signup and login), neutral 202, Turnstile, recovery reserve, routine isolation, 60 s minimum, unknown delivery, OD-15 values |
| Disabled providers and isolation | Missing flag, client or limits; shipping app and bundle |
| Leakage | D1 dump and console capture contain no code, state, nonce, challenge, access token, client secret or JWT |

Not tested: real providers, hosted D1, authenticated hosted browser QA, cross-instance edge limits and real mail.
