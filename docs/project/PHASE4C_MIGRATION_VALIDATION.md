# Phase 4C migration validation | 14 December 2026

**`0004_identity_core.sql` validated on isolated local D1 only.** Never applied to `fivemdepot-dev` (remote) or `fivemdepot-db`. The developer's existing `.wrangler` local state was not used.

| Check | Method | Result |
|---|---|---|
| Clean install from empty | Vitest workers project, fresh Miniflare D1 per file, `applyD1Migrations` 0001–0004 | Pass |
| Upgrade from 0001–0003 | Apply 0001–0003, load synthetic catalogue fixtures and a platform row, then 0004 | Pass. All eight platform and catalogue tables byte-identical before and after |
| Atomic failure | Conflicting `sessions` object before 0004 | Migration rejected, no identity table or trigger left, `d1_migrations` still 3 |
| Replay | Apply all migrations twice | No-op, `d1_migrations` = 4 |
| Wrangler CLI path | `wrangler d1 migrations apply fivemdepot-dev --local --env development --persist-to <scratch>` then re-apply, then count objects; scratch removed afterwards | 4 migrations, 19 triggers, 7 identity tables; second run "No migrations to apply". Confirms Wrangler's splitter handles `CREATE TRIGGER … BEGIN … END` |
| Referential integrity | `PRAGMA foreign_key_check` after upgrade and fixtures | Empty |
| Storage integrity | `PRAGMA quick_check` | `ok` |
| Query plans | `EXPLAIN QUERY PLAN` | Token lookup, guard subquery, email lookup and expiry purge use their indexes |
| Constraints and triggers | Constraint and race tests | See [test report](PHASE4C_TEST_REPORT.md) |
| Old Worker compatibility | Static: 0004 is additive; no 0001–0003 object changed; no current route reads identity tables | Compatible. Full catalogue and API suites pass with 0004 applied |

## D1 behaviour verified locally (not assumed)

- A failing statement anywhere in `batch()` rolls back the whole batch; a zero-row UPDATE is success.
- `RAISE(ABORT, 'code')` in triggers aborts the statement and is reported as `D1_ERROR: code: SQLITE_CONSTRAINT`.
- Named CHECK constraints are reported by name; `NOT NULL` failures name the column.
- `strftime('%Y-%m-%dT%H:%M:%fZ', x) = x` rejects impossible dates.
- JavaScript numbers bind as REAL; INTEGER affinity stores whole values as integers, `typeof` checks then reject fractions.
- `instr(x, char(0))` detects embedded NUL; `length()` stops at NUL.

## Rollback

- **Code:** the identity modules are not wired; reverting the Worker needs no schema change.
- **Schema:** additive. Leave 0004 in place on rollback. Never edit it after it is applied anywhere; repair forward with a new migration. Dropping identity tables needs a separate approved migration and a verified export first.
- **Local reset:** delete only a disposable persist directory. No remote D1 action is part of 4C.
- Before any separately approved remote application: owner export of the target, Time Travel point recorded, migration rehearsed on a copy, and [rollback plan](ROLLBACK_PLAN.md) followed. A restore can resurrect revoked sessions and spent proofs: bump every security version or purge sessions and tokens after any identity restore.
