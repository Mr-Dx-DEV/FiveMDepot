# Phase 4E OAuth security report | 14 December 2026

**Local only.** Google and Discord are verified against a deterministic mock authorization server with synthetic RS256 keys. No live provider was contacted. Independent audit and hosted verification are outstanding.

## Dependency

| Check | Result |
|---|---|
| Package | `oauth4webapi@3.8.9`, exact pin, `latest` dist-tag, published 2026-11-20 |
| Provenance | npm registry signature and SLSA v1 attestation from `github.com/panva/oauth4webapi`. `npm audit signatures`: 209 verified signatures, 75 verified attestations |
| Integrity | `sha512-gyn4jpaxyYFm1epl3mwqc1sFShLjT9eq/63JW+Nvk286Lz6FC72pVv/SyhJHxo+sQiHEcjIHs4TtFKX/+Md07A==` |
| Licence, advisories | MIT. 0 GitHub advisories for the version and the package |
| Runtime | ESM only, Web APIs only, no dependencies or peer dependencies. Runs in workerd (Vitest pool) |
| Lockfile | Only `node_modules/oauth4webapi` added (11 lines in total) |
| Bundle | Not in the shipping bundle: preview dry run 890.02 KiB / 153.46 KiB gzip (4D: 889.70 / 153.38) |

No custom JWT parsing or signature code exists. The library validates the authorization response, the token response, ID token claims and, through `validateApplicationLevelSignature`, the JWS against the provider JWKS. Decoded claims are read only after both pass.

## Provider configuration

Metadata is pinned in `oauth-provider.ts` (no discovery). Values were taken from the official documents on 14 December 2026.

| | Google | Discord |
|---|---|---|
| Issuer | `https://accounts.google.com` | `https://discord.com` |
| Authorize | `https://accounts.google.com/o/oauth2/v2/auth` | `https://discord.com/oauth2/authorize` |
| Token | `https://oauth2.googleapis.com/token` | `https://discord.com/api/oauth2/token` |
| Identity | ID token (RS256 only) from `https://www.googleapis.com/oauth2/v3/certs` | `GET https://discord.com/api/v10/users/@me` |
| Scopes | `openid email` | `identify email` (no bot, guild or install scopes) |
| Response `iss` | Required (RFC 9207) | Required (RFC 9207) |
| Client auth | `client_secret_basic` | `client_secret_basic` |
| Callback | Exact `<origin>/auth/google/callback` | Exact `<origin>/auth/discord/callback` |

## Transaction controls

| Threat | Control | Evidence (`oauth-flow`, `oauth-schema`) |
|---|---|---|
| Login CSRF, swapped browser | State digest lookup plus `__Host-fd_bind` digest equality before the claim. Another browser can neither use nor burn the transaction | `binds to the initiating browser` |
| State replay, code replay | Compare-and-set claim clears the sealed verifier. A second callback finds no secret. The mock counts each code once | `is single use`, `claims once` |
| Concurrent consumption | One claim winner; D1 trigger allows one completion and one OAuth session per sealed operation | `exactly one of two concurrent callbacks`, three-way claim race |
| PKCE downgrade | S256 only (URL and pinned metadata). Wrong verifier is refused by the token endpoint | `rejects a wrong PKCE verifier` |
| Nonce substitution | Library `expectedNonce` plus domain recheck | Google negatives |
| Mix-up, cross-provider reuse | Provider bound in the row; `iss` required and equal to the pinned issuer | `rejects cross-provider reuse and issuer mix-up` |
| Session fixation | Login starts need binding CSRF (refused for a signed-in browser) and callbacks refuse any live session. Sessions use a fresh token from the committing batch | `refuses login starts and callbacks in a browser that holds a live session` |
| Callback manipulation | Single-valued parameters, size bound, exact origin, sealed secrets bound by AES-GCM additional data to row, provider, state and browser | state variants, tampered sealed blob |
| Open redirect | `safeReturnTo` at start, D1 path check, fixed error paths | open redirect variants |
| Trusted origins | Callback origin compared with configured origin, never headers | isolation gate |
| Token retention | Provider access tokens, codes and ID tokens are discarded. D1 holds state digest, binding digest and a sealed blob that is cleared on claim | storage and log scan |

Rejected ID tokens: wrong audience, bare or untrusted issuer, expired, future `iat`, nonce substitution or absence, missing or oversized `sub`, foreign `azp`, unpublished key, corrupted signature, HS256, `none`, unknown `kid`, missing ID token, token endpoint error and malformed response. Discord: missing or foreign `iss`, leading-zero, numeric or oversized ID, profile error, missing `email` scope, bot scope, non-bearer token type and token errors.

## Ownership and linking

- Identities are keyed on `(provider, provider_subject)` only. Email never merges or links. A provider-verified address of an existing account answers `account_exists`. Unverified addresses are ignored.
- An existing identity signs in only an `active`, verified owner with the current security version (D1 `sessions_require_claim` OAuth branch). Onboarding owners get `account_unavailable`.
- A new subject becomes a `pending_signup` (at most 30 minutes, same browser). The 4D signup mailbox proof consumed in that browser adopts it inside its guarded batch. Onboarding, consent and activation still apply.
- Linking needs `oauthLink`, a full customer session, proof at most 10 minutes old at start and at callback, the starting session and account. It rejects identities of other accounts and a second identity of the same provider, and records `oauth.linked`.
- Unlinking is not implemented. The 0007 guards are unchanged.

## Live-compatibility items

1. Google documents the ID token `iss` as `https://accounts.google.com` or `accounts.google.com`. The library requires strict equality, so the bare form fails closed. Verify against real tokens before enablement.
2. Discord documents S256 `code_verifier` only for public clients. Confirm that confidential clients accept PKCE, or record an approved exception.
3. Discord `verified` is not on the user object page consulted. Addresses are a collision signal only, so missing `verified` disables the signal.
4. Each callback uses about 20 D1 statements. Confirm the per-invocation limit on the chosen plan.
5. There is no D1 trigger requiring a transaction for every `oauth_identities` insert, because existing review tests insert identities directly. Route code is the only writer.
