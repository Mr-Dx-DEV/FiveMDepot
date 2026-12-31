# MP34A consolidated acceptance report and MP34B handoff

18 December 2026 | FiveMDepot | Local engineering only

**Production and real payments remain on HOLD.** This report hands the replacement to an independent reviewer. MP33 remains the last independent verdict. Only the owner can authorize subsequent stages.

## Scope and provenance

The owner confirmed the [MP33 assignment](MP33_ACCEPTANCE.md#one-correction-assignment), [MP32A contract A through L](COMMERCE_CANDIDATE.md#mp32a-single-implementation-contract) and interrupted local edits as the baseline. The checkout remains limited to Tebex, one unit per distinct product. No automatic history merge, live payment, hosted access, provisioning, remote database action, publication, checkpoint or deployment was performed.

The original worktree was on `develop` at `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`, matching the local tracking ref. The separate `auth-21a` worktree was clean at that base and was left alone. There were 200 local paths at resumption, including the existing removal of `js/pricing.js`. The shared index was empty. Comparison to the prior freeze identified edits in 0030, recovery comparison, cases, recovery application and settlement, plus the new checkout helper and two copied independent tests. These were continued in place. The tests were retained as `commerce-mp33.test.ts` and `commerce-mp33-controls.test.ts` with additional assertions. Prior frozen packages and the original independent scripts remain intact.

## What changed and how to verify it

| Scope | Local correction | MP34B verification |
| --- | --- | --- |
| Financial restoration and accounting | The comparison retains the reviewed provider facts with the finding, checks signed source and processing result, gross price, paid value, currency, line amounts, fees, tax, checkout and product identity, dispute dates and accepted partial amounts. Settlement checks each reason again. An original completion cannot discharge a missing later adverse event. A verified terminal state cannot reactivate access. | Restore a paid copy before refund, loss or opening. Attempt release with current confirmation, repeat the actual event twice and compare API status, successful receipts, notices and grants with another purchase. Change one paid line, fee, event source or processing result independently. Test the separately recorded owner price decision against both identical and changed evidence. |
| Closure and reopening | Signed refusals retain non-contact payment facts and are checked against history on both sides of the cutoff. Missing events, reused epochs and unverified coverage prevent opening. Review covers the exact inputs, register, applied snapshot and case set. The final database guard checks membership again. The owner still needs a matching second comparison and passkey. | Omit an early refusal, change the history under the same event ID, insert a backdated case after review, interrupt approval, retry on the same database, then restore the earlier copy and try the same epoch again. Require closure for uncertain history. |
| Claims and entitlements | A claim needs a separate final receipt before acknowledgement. The reference, original time, response and resolution targets, claimant and sign-in evidence survive loss. The statement stays out of the register. Conflicts hold that purchase. Link and release require corroboration. Revoked lines remain barred. | Remove the claim, receipt and audit in the main copy. Recheck two submissions and overdue escalation. Test register outage, a competing account and proved resolution. Check another buyer and another valid line of the same product throughout. |
| Checkout and MVP 12 | A held checkout can be identified with no restored order. Start, reuse, continuation, sign-in and polling guard payment links. The database checks redirection and the checkout writer checks concurrent reuse. Terms, Privacy, Refund and Contact must be current, with matching consent versions and fingerprints. Samples remain local. | Try a new and a cached link after removing active Terms text. Test a missing paid order, an unaffected basket, repeated clicks, keyboard navigation at 390 and 1440 pixels, aliases, footer links, escaping, asset exclusions and sitemap behavior. |
| Notices and support | Scheduled sends record an independent attempt and outcome under the delivery identity. Quarantine old pending mail. Missing, failed or uncertain deliveries need recorded follow-up. Only send to the current eligible buyer against current facts. Unproved reports direct the claimant to support or Tebex without asserting payment. | Restore the pending copy twice after a captured send. Check for one delivery and visible follow-up. Test unknown result, wrong buyer, obsolete case, stale status, routine budget and reserved identity mail capacity. |
| Existing MVP and isolation | The local draft import, independent register, recovery queue, hosted identity separation and disabled production paths remain in scope for regression only. The production entry and configuration received no MP34A change. | Repeat draft-only import, invalid input, atomic failure, replay, 45 overdue cases, authentication and staff controls, bundle exclusions and production route refusals. |

In the browser fixture, the owner previously reviewed a synthetic one-cent price. During recovery this exception applies only to the exact accepted completion. It requires the original order and buyer, corroborating register record, final receipt and audit. It cannot replace a missing adverse event or justify a changed line. A former staff pause needs its own later registered release to explain a missing restrictive receipt. A new release still goes through all current checks.

## Evidence

The ignored local package is `.wrangler/34a/freeze/`. It was built with isolated Git indexes. Use the full base above and tree `5f2b2331914f4c2f5cdc4449aaf7f216ac115594`. A tree identifies the tested files and is not a commit. Patch replay produced that tree. The full code inventory contains 80 additions, 76 modifications and one pre-existing deletion. All 156 working files and normalized Git blobs were checked against their manifests. All 613 paths in the clean export were verified against the archive. Review notes are separate from the tested code tree.

| Artifact | SHA-256 |
| --- | --- |
| `candidate.patch` | `c558a2e9a1e9699abc9962c6dcbe109db9f7c83bdbcc513b939fd718593b094a` |
| `inventory.tsv` | `54cd9309bda0d5bfffe5d212503eaf6e5a9abb49d3e026ff3ed1ebed0c3759d9` |
| `raw.sha256` | `2aadbcbe9b5d5c3d9066655b5252effa2d4b8f8ac55a127492e3dd1dfffa5e5c` |
| `normalized.sha256` | `af9eed95ad075f5f136f18d8effc5f581512c9c9284b46cd4cee1379800e33e5` |
| `working-files.zip` | `331f4f1b3353875e561139ad0ecd093d8f62cf0a22fafc429481f39268bbe82d` |

### Verification results

Windows Node 22.24.0 and npm 11.20.0. Each default `npm run check` ran typechecking, lint, JavaScript syntax checks, the verified asset build, Vitest and the identity and commerce browser labs. All four commands exited successfully.

| Run | UTC start | UTC finish | Vitest | Browser labs |
| --- | --- | --- | --- | --- |
| Offline clean export | 01:15:09 | 01:18:10 | 1,332 of 1,332 in 109 files | Both passed |
| Workspace 1 | 01:18:10 | 01:21:02 | 1,332 of 1,332 in 109 files | Both passed |
| Workspace 2 | 01:21:02 | 01:23:50 | 1,332 of 1,332 in 109 files | Both passed |
| Workspace 3 | 01:23:50 | 01:26:37 | 1,332 of 1,332 in 109 files | Both passed |

- **Original MP33 scripts.** A separate clean export with its own offline install ran byte-identical copies of `.wrangler/accept33/mp33.test.ts` and `supp.test.ts`. All 14 prior failures now pass. The four positive controls and five supplemental cases also pass. See `mp33-replay.tsv`. The replay is an implementation check by this session. It does not provide reviewer independence.
- **Three additional checks in the disposable replay export passed.** A refused event with the right ID and altered amount blocked opening. A lost checkout and order prevented another payment for that product while a separate basket worked. A signed loss stayed terminal through replay, a conflicting win and a second recovery with unaffected access intact. These three checks and the 23 original scripts' outcomes are reported separately from the default suite. The supplemental worker tests ran in the isolated second export during the first and second workspace checks. The default checks themselves ran serially.
- **Migrations.** Local Wrangler fresh application and recorded historical 0029 history both passed exact names and empty replay. Populated SQLite paths from 0003 (nine products), 0028 (three orders and two requests) and historical 0029 (one order and one request) matched 395 schema objects, integrity, foreign keys and compared business data including timestamps. Migrations 0001 through 0028 match MP30A after Git normalization. The new chain omits 0029. No remote migration was attempted.
- **Recovery and browser.** Readable, unusable and lost-source recovery drills used synthetic fixtures and local stores. Chrome 159 exercised the bundled preview locally, virtual authenticators, keyboard navigation, order and case screens and marked sample legal pages. The package includes 66 screenshots, 19 each at 390 and 1440 pixels. No external payment or real device was used.
- **Diagnostics.** Early runs caught a duplicate field, unfinished tests, extra findings missing from old exact lists and incomplete provider fixtures. Updated fixtures include the actual refused IDs and expect explicit notification cases while retaining access checks. A browser restore identified an earlier staff pause whose later authorized release needed an exact receipt link. Intermediate runs are excluded from acceptance. Local Miniflare emitted internal D1 diagnostics, Node warned about experimental SQLite, and npm reported install-script warnings. Check exit status and assertions are recorded separately. No relaxed worker count, skipped suite or production change was used.

Each default log and the prior MP33 `current-check.log` contained seven Miniflare `broken.inputGateBroken` messages from D1. This comparison establishes the earlier occurrence only. The underlying cause was not isolated. The local raw logs are under `.wrangler/34a/logs/` and their hashes appear in the packaged check summaries.

## Changed files

Relative to MP32B `7ae5e97a965dd6273d0fc3466e3cbe6be3b911d8`, `from-32b.tsv` contains 23 code and test paths. `inventory.tsv` lists the full delta from the Git base, including work that predated this assignment. `not-included.txt` lists paths excluded from the code snapshot. This report was created after that snapshot.

| Location | Files |
| --- | --- |
| Customer and schema | `js/account-commerce.js`, `worker/migrations/0030_recovery_cases.sql` |
| `worker/src/domain/` and `worker/src/identity/` | `recovery-check.ts`, `commerce-scheduled.ts`, `notices.ts` |
| `worker/src/lib/` | `commerce-cases.ts`, `commerce-checkout.ts`, `commerce-recovery.ts`, `commerce-settlement.ts`, `commerce-store.ts`, `decision-register.ts`, `legal-store.ts` |
| `worker/src/routes/` | `admin-commerce.ts`, `admin-recovery.ts`, `store-commerce.ts`, `webhooks-tebex.ts` |
| `worker/test/node/` | `commerce-recovery-tool.test.ts`, `hosted-commerce-browser.test.ts` |
| `worker/test/workers/` | `commerce-mp33.test.ts`, `commerce-mp33-controls.test.ts`, `commerce-recovery-check.test.ts`, `commerce-recovery.test.ts`, `commerce-register.test.ts` |
| `docs/project/` | `MP34A_ACCEPTANCE.md`, `COMMERCE_CANDIDATE.md`, `MANUAL_SETUP.md`, `MIGRATION_PLAN.md`, `NEXT_PHASE_HANDOFF.md`, `PHASE5_COMMERCE_RUNBOOK.md`, `TASK_TRACKER.md` |

## Independent review and owner gates

The handoff archive is `.wrangler/34a/MP34A-review.zip`. In a disposable copy of the repository, set `GIT_INDEX_FILE` to a new private path, load the revision in `base.txt` with `git read-tree`, and use `git apply --cached --check` then `git apply --cached` on `candidate.patch`. Compare `git write-tree` with `tree.txt` before exporting that tree with `git archive` into an empty directory. Run `npm ci` and `npm run check` there. Keep the scripts in `supplement/` outside the default suite until the separate replay. The two `original-*.test.ts` files correspond to the MP33 scripts whose digests appear in `logs/mp33-replay.txt`.

1. Appoint an independent MP34B reviewer. Verify `SHA256SUMS` from the package directory and reproduce the patch in a disposable export using a private index. Verify inclusion and exclusions, then repeat the default Windows checks and original MP33 scripts on clean copies. Independently vary the evidence and timing in the table above. Record any remaining defects against this exact tree.
2. Keep launch closed. Contain historical legacy administrator and credential exposure, verify branch and deployment protections, resolve outstanding seller, privacy, support, cost, policy and product provenance decisions, and supply approved, versioned legal text. Samples establish no legal approval.
3. Require independent GO, explicit owner acceptance, and separate checkpoint and develop-only publication decisions with exact-revision CI. Keep earlier authorization gaps recorded. No release or merge is authorized.
4. Follow the [ordered owner checklist](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) under separate approvals. Verify protected preview Access, DNS, ingress, backup custody, independent register and two copies, exact migration history, identity, mail, physical passkeys, alerts and rollback. **Stop on any previously applied different 0030 definition** or unexpected 0029 history. A qualified forward-only migration plan is required in that situation.
5. Verify private Tebex test-store behavior and complete provider history, Cfx.re delivery and withdrawal, recovery coverage, lifecycle records and two-person reopening on the protected revision. Obtain independent 4J, qualified recovery, financial, legal and production security reviews, commercial approval and written owner release. [Runbook](PHASE5_COMMERCE_RUNBOOK.md) procedures remain local until separately authorized.

**Verdict.** MP34B is the next review gate. COM-3 to COM-7, COM-11, DEL-1, DEL-3, ADM-5 and MVP 12 retain their external or independent acceptance gates. No hosted or production GO follows from the local results.
