# Phase 5 Commerce — Backup and Rollback Runbook

> **[MP34B independent HOLD](MP34B_ACCEPTANCE.md), 18 December 2026.** Do not use this candidate to reopen commerce. Contradictory checkout records and recovered claims failed isolation and history checks. The automatic merge and migration 0029 remain retired. No hosted procedure is authorized or verified.

This document covers the safeguards, backup, recovery and rollback of commerce data.

---

## 1. Architecture of safeguards

### Fail-closed gates (two independent guards)

| Layer | Mechanism | Trigger |
|---|---|---|
| Commerce config | `requireCommerce(env)` at top of every route | `COMMERCE_ENABLED ≠ 'enabled'` → 503 |
| Session resolver | `resolveHostedRuntime` returns null in development | `environment ≠ 'preview'` → 401 |

Both must pass for any commerce operation to proceed.
In development the config gate fires first, so no identity lookup is ever attempted.

### Webhook security (defence in depth)

| Mechanism | Implementation |
|---|---|
| Source IP gate | `CF-Connecting-IP ∈ {18.209.80.3, 54.87.231.232}` → 404 otherwise |
| HMAC-SHA256 | `HMAC(TEBEX_WEBHOOK_SECRET, hexSHA256(rawBody))` verified before any DB write |
| Idempotency key | `webhook_events` deduplication by `event_id` |
| Transaction dedup | `orders.transaction_id` UNIQUE constraint with a guarded comparison on repeat completion |
| Atomic batch | All order + order_lines + entitlements in a single `db.batch()` |

### Entitlement integrity

- Each event is one guarded batch (`lib/commerce-store.ts`), so a replay or a race grants once.
- Revocation (`payment.refunded`, `payment.dispute.lost`) uses a single `UPDATE` with `status = 'revoked'` — idempotent.
- `order_lines.id` referenced by `entitlements.order_line_id` FK prevents orphaned entitlements.

---

## 2. Database backup procedure (preview environment only)

Cloudflare D1 provides **Time Travel** (7-day rolling backup on the free tier).

### Before migration deployment

```bash
# Record the current applied migration count — do not run remotely without owner approval.
npx wrangler d1 migrations list fivemdepot-dev --env preview

# Note the last-applied migration name and date.
# Record in this document as "pre-deploy baseline".
```

### Backup snapshot label

Before applying any pending migration on the preview D1, record:
- Last applied migration (remote `fivemdepot-dev` was at `0003` on the last record, 17 December. Read it again)
- Current row counts for `users`, `products`, `tebex_packages`
- Timestamp of the snapshot in Cloudflare D1 console

Cloudflare Time Travel keeps restorable points. Keep a verified export as well ([controls](#hosted-controls-before-any-hosted-restore)). For the production database (`fivemdepot-db`) no migration or backup
operation is authorized.

---

## 3. Migration rollback

There is no `DOWN` migration. Going back means restoring the database, not editing it, and then following [section 4](#after-any-database-restore). Never drop commerce tables by hand.

| Migration | What it adds |
|---|---|
| 0020, 0021 | Commerce tables, the data epoch and the guards of final states |
| 0022, 0023 | Staff confirmations, rights, files, checks (replaces the trigger `staff_context_session`), disputes |
| 0024 to 0028 | Evidence of an order, waiting after a restore, a closed database that nothing writes to, accepted refund amounts, and decisions tied to the evidence their owner saw |
| 0029 | **Reserved and empty.** It rewrote old decision times. It was never committed and is in no database on record except test copies. Check the history of every hosted database before migrating. If it is there, stop |
| 0030 | Receipts of decisions, cases, holds, claims, refused events, recovery runs. Buyer protection stronger than that of 0029. Moves restrictions from the older states into cases and changes no recorded time or amount |
| 0031 | The published texts of the four legal and contact pages. From then on registration and checkout are closed until the texts are published |

The register is a database of its own (`worker/register`, binding `REGISTER`). It is never restored or rolled back together with the main one.

This candidate finishes the unpublished 0030 definition. Before any migration compare actual history and schema against the frozen package. If any earlier 0030 exists on a persistent target, stop for a reviewed forward migration. Never replay a changed migration over an applied version. Reserve 0029 permanently.

After 0030 an older Worker must not run on the database. To take back code, close commerce first (`COMMERCE_ENABLED` to another value) and use a version that knows 0030 and 0031.

---

## 4. Order / entitlement recovery

### After any database restore

> **Local procedure awaiting independent acceptance.** It replaces the version 7 ledger, which is retired and removed. The old text is kept as `.wrangler/32b/docs-before/PHASE5_COMMERCE_RUNBOOK.md` on this computer. A hosted recovery needs its own approval, the [hosted controls](#hosted-controls-before-any-hosted-restore) and a rehearsal. Until then commerce stays closed after any restore.

**The rule.** Nothing is merged and no history is rebuilt. The database is compared with two outside witnesses: Tebex for money, the decision register for what this site decided. Every finding needs a case. Hold the affected purchase until the evidence resolves it. A missing notification alone needs follow-up and leaves verified access intact. Whatever makes the extent of the loss unknown keeps the whole store closed. The comparison never says which side is right.

`scripts/commerce-recovery.mjs` runs the steps. It works on the local development database only and has no remote mode. Migrations 0030 and 0031 must be applied in the database that comes back, and the register database is never restored together with the main one.

#### 1. Close

1. Choose an epoch that was never used. Set `COMMERCE_DATA_EPOCH` to it and release it to **all** traffic while commerce is still switched on. Every commerce route, webhook and job then refuses the database, and the first refusal is noted in it.
2. `close <new epoch>` closes the database. It prints the time and the last register number. **Write both down outside this computer, with your name.** Without that note nobody can prove later that the end of the register is complete.
3. Switch `HOSTED_IDENTITY` off before a database is put back, so that no old session works.
4. Note open payments. A buyer may still pay at Tebex. Record the ID and evidence for any refused event outside the recovery boundary. Reconcile it with the complete provider history even if the main copy lost the refusal. Verify retry behavior during the protected preview rehearsal.

#### 2. Collect the evidence

| Evidence | Where from | Without it |
|---|---|---|
| The database as it is now, if it can be read | Export before anything else is done to it | Go on with the last copy. Say so in `wayBack` |
| The register, and two copies held by two people | `export`, and the holders | `register_copies`, `register_behind_copy`, `register_differs_from_copy` |
| The note from step 1 | The person who closed commerce | `register_end_unproved`, `register_lost_tail` |
| Every payment and event of the store, from the first record to the cutoff, all pages with totals | Tebex | `provider_missing`, `provider_incomplete`, `provider_history_incomplete`, `provider_range`, `provider_changed` |
| Blocked, closed and deleted accounts, and the store owners, through the comparison cutoff | An outside record | `accounts_unproved`, `staff_differs` |
| Where the unchanged database from before this recovery is kept | The person who exported it | `rollback_missing` |

Choose the way back in this order: repair the database forward, use a recovery point, use the last export. Then apply the migrations. Never edit or skip one.

#### 3. Compare

Record the exact store, environment, revision, UTC cutoff, witnessed closing sequence and recovery and rollback locations. Keep the independent evidence through the cutoff. Include pending redirects, transactions missing locally, changes to older orders and every refused event, even before the cutoff. Require a unique event ID, transaction, type, date, status, currency, original and paid amounts, fees, tax and package lines. Capture the original checkout reference. Preserve the roster and all lifecycle changes through the same cutoff. A list of local order IDs cannot prove coverage.

Never attribute a restored order using a claim alone. The separate claim receipt preserves its ID, reference, account, transaction, proof time and original dates. Request the statement again if lost. Keep the original response and resolution targets and escalate overdue cases. Do not copy customer statements into the register, evidence reports or support logs.

1. `export <new folder>` writes `database.json`, `register.json` and an `input.json` to fill in. What stays empty keeps the store closed.
2. Put the files of Tebex, the accounts and the two register copies into the same folder and name them in `input.json`.
3. `check <folder>` opens no database. It prints the reasons to stay closed, the cases, and one value for exactly these files.
4. `apply <folder> <value> <your name>` refuses if the files or the database changed since. It ends all sessions and sign-in links, stops old order emails, opens the cases, closes their purchases and blocks accounts that the outside record names. Then it looks whether all of this is in place. Running it again changes nothing.
5. **Another person** runs `check` on the same files and enters the result: `second <value> <name>`.

**Reasons to stay closed** (blockers). None of them can be approved away. Remove the cause and compare again.

| Reason | What to do |
|---|---|
| `database_open`, `epoch_not_in_use`, `epoch_used_before`, `cutoff_before_closure` | Repeat step 1 with a new epoch |
| `epoch_opening_unfinished` | Only resume the same approved run on the original database. After restore, choose a fresh epoch and repeat both checks |
| `boundary_unknown`, `register_after_cutoff` | Verify the missing dates, revision and register tail. Export new inputs |
| `refused_event_unaccounted`, `event_unaccounted` | Reconcile the entire refused inventory against the provider history. Missing or conflicting evidence keeps traffic closed |
| `claim_contradicts` | Reconcile claimant, reference, account and proof times with the original receipt. Leave commerce closed |
| `schema` | Verify actual migration history before applying an approved forward migration |
| `way_back_unknown`, `rollback_missing` | Complete `input.json` |
| `register_gap`, `register_other_store`, `register_contradicts` | The register itself is damaged or the wrong one. Stop and ask the qualified reviewer |
| `register_differs_from_copy`, `register_behind_copy`, `register_lost_tail` | Entries are missing at the end. Find the copy that has them. If nobody has, the store stays closed |
| `register_copies`, `register_end_unproved` | Get the second copy or the note |
| `provider_*` | Read the list of Tebex again, complete |
| `events_after_cutoff` | Tebex sent something new. Export and compare again with a later cutoff |
| `catalogue_differs`, `catalogue_unregistered` | A product, its package or its licence is not what was decided. Correct it, then compare again |
| `accounts_mixed` | One checkout or case touches two accounts. It cannot be isolated. Ask the qualified reviewer |
| `accounts_unproved`, `staff_differs` | Complete the outside record. Never go by memory |

#### 4. Open

Only the owner opens the store, on the staff page under **Store status**, with a reason and a passkey confirmation for exactly this comparison. The page refuses if the second result is missing or different, if any reason to stay closed is left, or if an event or decision arrived after the cutoff. In that case compare again. Check the reviewed case set, holds, register and refused events again immediately before opening. A change invalidates the run. If the approval was committed but recording its outcome failed, retry that exact approval only on the same database. A completed opening consumes the epoch even when no purchases followed. Everybody signs in again, also the owner with both factors.

Once coverage is proved, isolate affected purchases. Check unrelated orders separately. Verify held checkouts disclose no payment link on start, resume, status or continuation. All four current legal pages must remain available, including on cached checkouts.

#### 5. Settle the cases

Check the customer's reference in the account. Confirm the delivery record separately. Never promise delivery based on a queued or claimed row. The staff page lists all cases under **Cases**, the longest waiting first.

| Case | What to do |
|---|---|
| `order_missing`, `payment_unknown`, `event_missing`, `completion_missing` | Obtain the original verified events and complete history from Tebex. A lookup alone cannot replace a missing signed event. Keep the case held pending matching evidence |
| `claim_missing`, `claim_unregistered`, `claim_competing` | Preserve the reference and targets. Resolve competing accounts separately before linking or releasing. Give neutral support and the option to ask Tebex to check a receipt |
| `quote_differs`, `completion_differs`, `event_unknown`, `event_chronology` | Check the original quote, every line, processing result and dates. Keep contradictions closed for qualified review. A new dispute requires its own later signed result |
| `buyer_unknown` | Wait for the claim of the buyer. **Link** works only if the account claimed it, the register names this account for this checkout and Tebex shows the same checkout. An email address or a transaction ID alone is never enough |
| `amount_differs`, `lines_differ`, `buyer_differs`, `event_differs`, `outcome_differs`, `checkout_*` | Compare Tebex, register and database. Release only if they agree now |
| `access_missing`, `access_orphan`, `access_differs`, `revocation_unproved` | Access that was ended stays ended. A missing one returns only through the release of its case |
| `refund_request_missing`, `refund_decision_*`, `refund_approved`, `refund_unclear`, `refund_request_unregistered` | The first request and decision count. The customer cannot pass them with a new request. Make an approved refund in Tebex |
| `receipt_missing`, `receipt_contradicts`, `decision_unfinished`, `outcome_unproved` | Never cancel a decision because it is old or missing here. Find out whether it took effect |
| `mail_*` | Assign a follow-up. Check the original delivery ID and result, current recipient, case and order. Quarantine old pending mail. Never replay a claimed, failed, delayed or uncertain send automatically. Record a verified answer or keep the case open |
| `account_*` | Stays blocked until its state is proved |

Require every reason in the case to be resolved against its stored facts. A prior staff price decision is relevant only to the exact original reviewed completion. Preserve accepted partial amounts and let only provider evidence establish a full refund or chargeback. Confirm a refused release made no successful decision, access change or success notice. Keep permanent restrictions in place after replay and after a second recovery.

**Released** needs proof that Tebex, register and database agree, and it opens only what was bought. **Closed** keeps the purchase closed, says why and sends the customer to Tebex for the money. After a release an order may wait under review. The owner then accepts it separately.

**One owner's queue.** A case is answered within two working days and settled within 14 days. Both are provisional until the owner approves them. The hourly job names every late case once after each date as a `case_overdue` issue, 20 in one run. An approved refund that Tebex has not reported after seven days comes back as `refund_unconfirmed`. **Nothing ever expires.** A queue of 45 late cases is tested. If cases come in faster than they are settled, close the store again.

#### Stop and ask

Stop, keep commerce closed and get the qualified reviewer if the register is damaged, a blocker cannot be removed, two accounts are mixed, a refund or revocation cannot be proved in either direction, or the recovery itself fails. To call a recovery off, put back the unchanged database from before it and start again with a new epoch. Never reuse an epoch and never edit the database by hand.

#### Rehearsed

With synthetic data on local databases: `commerce-recovery-tool.test.ts` (the source can be read, the database is unusable, the source is lost and only an older copy with independent exports is left), `commerce-recovery.test.ts`, `commerce-recovery-check.test.ts` and `commerce-queue.test.ts`, and in a browser with two people and a passkey in `hosted-commerce-browser.test.ts`. **No hosted recovery has been tried.**

#### Hosted controls before any hosted restore

None of these exists or was verified. Each needs the owner's separate approval.

1. **A separate register database** that a failure of the main one cannot reach, and two copies held by two people outside this account. A second D1 in the same account shares its risks. Without the register the shop refuses purchases, refund requests and new access.
2. **An approved way to run the tool on the hosted database.** Rehearse it on an isolated copy first.
3. **The new epoch on 100% of traffic before closing.** One active version, no gradual deployment. Version URLs off: `preview_urls` is `false` for the preview in `wrangler.jsonc`. Set it explicitly for every Worker with this database, because Wrangler leaves an existing setting alone if the key is missing ([Version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)). No other Worker, preview or schedule may have the database bound with an older epoch.
4. **An independent backup.** A Time Travel restore overwrites the database in place, cannot restore into another database, and reaches back 7 days on Workers Free or 30 on Workers Paid ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)). Keep an export as well, verify it in an isolated database that no Worker has bound, and note the bookmark before the restore.
5. **The complete history from Tebex.** It is not proved that Tebex can give every payment and event with totals. Without it the store cannot open again after a loss.
6. **An outside record of blocked and deleted accounts and of the owners.** A list made now and then is not enough, because the last hours are missing.
7. **The actual migration history of the hosted database.** If 0029 was ever applied there, stop. It needs a reviewed way forward.
8. **A verified rollback target** for code, assets and database. A Worker that does not know 0030, 0031, the register or the new epoch must not be deployed afterwards.

If any of these is missing, commerce stays closed.

#### Recovery-state matrix

Retired together with the merge. The table of the MP30A candidate is in the same kept file. What replaces it: every difference is a case, and nothing is rebuilt.

### Issues that staff decide

Every case below needs a look at the payment in Tebex first. Resolve the issue after the decision.

| Issue | State of the order | What to do |
|---|---|---|
| `refund_unclear` | Review or disputed, access blocked | Verify the actual refund in Tebex. Resolving a note cannot release this hold. After any dispute is authoritatively settled, the owner can make a separately confirmed, audited decision on a review order. Never assume a partial refund permits access. |
| `dispute_chronology` | An unresolved opening blocks access | Request authoritative chronology and signed evidence from Tebex. Staff cannot clear an opening. An undated opening stays blocked even after a dated win. |
| `payment_changed` | Unchanged | Tebex reports other contents than recorded. Find out why, then close the order if needed |
| `dispute_conflict` | Charged back | Tebex reports a win after a loss. The order cannot be reopened |
| `reconcile_mismatch` | Unchanged, or disputed | The note says what differs. If a dispute was won, send its event again from Tebex. Staff cannot reopen the order, by owner decision of 17 December 2026 |
| `case_overdue` | Unchanged, closed | A case waits longer than promised. Answer the customer. The case never expires |
| `refund_unconfirmed` | Unchanged | You approved a refund and Tebex has not reported one after seven days. Make it in Tebex, or check it there |
| `payment_missing` | No order | A paid basket without an event. Send the event again from Tebex |

Only a signed win strictly later than the latest known opening can resolve a dated dispute. Ties and missing or invalid chronology cannot prove a win. A lookup reporting completion cannot resolve a dispute. A refund before completion waits for matching amounts. Review holds and disputes both deny downloads.
A refunded or charged back order stays closed whatever arrives later.

### Duplicate-free replay

A webhook event can be replayed safely:
1. `webhook_events.event_id` UNIQUE — first insert succeeds, subsequent inserts return `{ duplicate: true }`.
2. `orders.transaction_id` UNIQUE — `payment.completed` for a known txId is a no-op.
3. A lost race aborts the whole batch and is planned again.
4. `payment.refunded` / `payment.dispute.lost` are idempotent: updating `status = 'revoked'` on
   already-revoked entitlements is a no-op.

### Accidental entitlement grant

Staff cannot give access by hand, neither on the page nor in the database. Access comes from a paid order only. `DELETE /api/v2/admin/entitlements/:id` ends access for good, with a passkey confirmation for that one entry. To close a purchase for now, use **Pause** on the order: it opens a case and can be taken back.
No row is deleted. The audit trail stays.

### Orphaned checkouts

Checkouts expire (`expires_at`). An order with `checkout_id = NULL` is a Tebex
direct sale (no basket context). No data loss — the order is still linked to
`transaction_id`.

---

## 5. Rollback target reference

| Ref | Description | Status |
|---|---|---|
| `dc6c14d` | Accepted authentication baseline, on `origin/develop` with green CI | No commerce. Usable only with a database from before 0020 |
| Replacement candidate | [MP32B](COMMERCE_CANDIDATE.md#mp32b-implementation-handoff) | Uncommitted, under review. No target yet |

No commerce rollback target exists. One has to be verified before the first hosted migration. To look at older code use a separate `git worktree`. Do not stash or check out over the uncommitted candidate.

---

## 6. Phase 4J and production prerequisites (owner-gated)

The following are **not engineering tasks** — they require owner decisions and external actions:

| Item | Gate | Status |
|---|---|---|
| G0-1 | Resolve 4I CI HOLD (945af15 timeout) | ✅ Corrected at 0441166 — CI green |
| G1-1 | D3 legal/payment channel clearance | ❌ Owner decision required |
| G1-2 | D5 catalogue rights review | ❌ Owner decision required |
| G1-3 | OQ19 Tebex test-store QA | ❌ Owner action required |
| G1-4 | D9 seller disclosures | ❌ Owner decision required |
| G1-5 | Set Tebex Worker secrets on preview | ❌ Owner action required |
| G2-1 | [MP34B HOLD](MP34B_ACCEPTANCE.md). Specialist assessment, independent GO on a replacement, owner acceptance and separate checkpoint approval | ❌ Pending |
| 4J | Independent acceptance, green push/PR CI of the commerce candidate | ❌ Pending. Authentication `dc6c14d` is published and green |
| 4J | Native UV enrollment, real mail, OAuth, Access | ❌ Requires hosted provisioning |
| 4J | Protected D1 rehearsal + independent reviewer | ❌ Requires owner appointment |
