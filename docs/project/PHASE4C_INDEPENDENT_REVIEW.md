# Phase 4C independent review

14 December 2026 | **Local foundation passes with corrections. Phase 4D HOLD. Production HOLD.**

Reviewed the develop working tree from 21203c2, including the untracked proposals, mock configuration, migration, stores, tests and reports. The unchanged suite passed 283 tests. The [final report](PHASE4C_FINAL_TEST_REPORT.md) records 309. See the [R1–R11 matrix](PHASE4C_SECURITY_AUDIT.md) and [4D gates](PHASE4D_READINESS_REPORT.md). Original reports remain historical evidence.

## Develop publication gate

**Isolation verified for develop on 14 December 2026.** The resumed local check passed 309/309 in 25 files, including the documented workerd rollback diagnostic. The [previous GitHub run](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/runs/49143679697) covers the prior develop tip `21203c2` only. GitHub reported zero active repository hooks, Pages off and one active workflow. The remote develop workflow matches the reviewed local Windows verification job. Its preview bundle runs locally with no upload.

The initial dashboard check showed Builds for Preview branches enabled under Previews Base. Wrangler and the existing project credential could not list triggers. Two fresh authenticated reads resolved the discrepancy for this push.

- The [Worker build configuration](https://developers.cloudflare.com/api/builds/workers/methods/get/) returned by cf matched the expected production Worker and repository. The watched branch was `main`, with automatic builds and previews both disabled. The separate preview Worker had no build configuration (404, 12040), consistent with its disconnected dashboard. Both Workers had zero deploy hooks and zero previews. The build lists returned two production records and zero preview records, none for develop.
- Cloudflare MCP read the [trigger lists](https://developers.cloudflare.com/api/builds/triggers/methods/list/) for both Worker tags. The sole production trigger matched the repository and Worker, included exactly `main`, had no exclusions and used a deployment command. The preview Worker returned an empty list. Neither accepts develop. Keep production on hold and repeat the [read-only check](MANUAL_SETUP.md#read-only-api-verification) if settings change. No Cloudflare settings, deployments or remote databases were changed.

## Database

0001–0003 are unchanged. The implementation report records local application of 0004. No remote database was queried to establish history. Preserved 0004 byte-for-byte in the working tree and used [0005](../../worker/migrations/0005_identity_guards.sql) for forward repair. It consumes the number previously suggested for staff. Allocate later migrations sequentially. The preflight refuses unexpected identity data. Investigate a failure separately and never clear a shared database to pass it.

| Table | Audit and outcome |
|---|---|
| users | Unique canonical email and onboarding index. Added unique last operation, verified-only address reservation, initial state, immutable deadline, proof and time guards. Suspensions and version changes end credentials. Only onboarding rows may be physically removed. No lifecycle purge is authorized. |
| oauth_identities | Cascading user FK, unique provider/subject and user/provider. Immutable links and conflicting insert rejection. Provider evidence is still required before linking. |
| sessions | Unique digest, composite owner key and unique revocation operation. Indexed user, idle, absolute and revoked times. Staff denied. Only a pending signup or verified onboarding rotation can insert. Revocations are final. |
| auth_tokens | Unique digest, outstanding subject and consumed operation indexes. User and composite session FKs cascade. Terminal and expiry indexes support cleanup. Session-bound proofs require matching live context. |
| auth_operations | Unique ID, created index and checked target. Deferred generated FK references from consumed tokens and revoked sessions require a ledger row by commit. User marks and audit references use explicit cleanup exclusions. |
| security_events | Pseudonymous references deliberately survive account changes. User/time, creation and operation indexes. Strict helper values, no updates or conflicting inserts. SQL JSON shape alone cannot enforce privacy. |
| rate_limit_counters | Composite bucket/window primary key, expiry index and named cap check. Every dimension commits together. Keys exclude plaintext subjects. |

0004 has 19 triggers. The final schema has 43. A malformed date such as zzz passed the old [SQLite CHECK](https://www.sqlite.org/lang_createtable.html#ckconst) because parsing yielded NULL. All seven tables now reject failed UTC round trips on writes, including normalized calendar rollover. Existing checks still enforce types and time ordering. Injected times are trusted Worker UTC. Validate clock skew and request latency before exposure.

## Security consequences

- A historical proof matched by timestamp and ID alone could be reused after account removal. A claim now has to be in progress and its operation recorded before commit. Guard every dependent write. Only release the staged bearer after success. Requiring a current cookie digest on rotation prevents using a public device ID as a credential.
- Session tokens are 32 Web Crypto random bytes. D1 stores SHA-256 digests. Cookies use __Host-, Path=/, Secure, HttpOnly and SameSite=Lax without Domain or persistence. D1 checks idle and absolute deadlines, account status, version and revocation. A session cookie can survive browser session restore. [Localhost exceptions](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#secure) do not establish real browser acceptance. Use separately approved local HTTPS if needed and retain all attributes.
- Proof replacement requires the same binding and session unless expired. The current one-outstanding design still lets a hostile first request occupy a slot. Require bounded recovery for legitimate claimants before enabling signup or email login. Never reveal contention in the response.
- Global cost reservations span actions. Fixed windows admit two caps near a boundary. Use the paired option for sensitive rolling ceilings. Charging current and next slots shares a cap across adjacent windows, at the cost of conservative denials and two writes per dimension. Bound new subject rows with a mandatory shared budget, consistent configuration and verified cleanup capacity. No storage growth guarantee exists without those controls.
- Retention remains provisional. Security events 180 days, admin audit two years, ended sessions 30 days and spent proofs seven days. Operations require the [conditional retention rule](PHASE4C_SECURITY_AUDIT.md#trust-limits). No user, consent or admin audit purge. No scheduling, remote writes, dependency installation or incremental infrastructure cost.
