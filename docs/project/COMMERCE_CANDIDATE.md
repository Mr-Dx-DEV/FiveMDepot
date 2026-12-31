# Commerce and MVP engineering candidates

**18 December 2026. [MP34B independent HOLD](MP34B_ACCEPTANCE.md)** on [MP34A](MP34A_ACCEPTANCE.md). Seek specialist assessment of the three findings. [MP33](MP33_ACCEPTANCE.md) and prior verdicts remain attached to their own trees. The MP32A contract remains in force.

## MP32B implementation handoff

17 December 2026 · **HOLD until an independent engineering review.** Local implementation of the [MP32A contract](#mp32a-single-implementation-contract) A–L, authorized by the owner for local work with synthetic data only. Built by the session that implemented 27A to 30A and wrote the MP31 design, so this is a handoff and no acceptance. No commit, push, deployment, remote migration, provider, payment or spending. The rejected MP30A tree and all earlier packages are unchanged.

| | |
| --- | --- |
| Base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`, branch `develop` |
| Tree | `7ae5e97a965dd6273d0fc3466e3cbe6be3b911d8` |
| Patch SHA-256 | `c7c665522371714cb5dad57013f558bea0f2d9f2e2b675cca039fc2a42ffef1d` |
| Package | `.wrangler/32b/freeze` (this computer only): base, tree, inventory, patch, raw and normalized hashes, working files, what is not included, changes since MP30A, documents, results, `SHA256SUMS` |
| Paths | 154 (77 new, 76 changed, 1 deleted: `js/pricing.js`) |
| Tools | Windows 11, Node 22.24.0 for npm and every tool, npm 11.20.0, Chrome 159 |

As before, the project documents are not part of the tree. A copy of them is in the package.

### MP32B state of A–L

| | Built | Permanent evidence |
| --- | --- | --- |
| **A** Merge retired | Tool, module, waiting logic and 10 suites of the ledger removed, `commerce-recovery` rewritten. Restrictions from older states become cases in 0030. Epoch lock, refund history, dispute order and decision checks of 0024 to 0028 stay | `commerce-cases-upgrade`, `commerce-evidence-upgrade` |
| **B** Migrations | 0001 to 0028 unchanged. 0029 left out, its number reserved. 0030 first removes the trigger of 0029 if it is there, then guards the buyer of every restricted or held order. 0031 holds the legal texts | Fresh, from 0003 and 0028, with 0029 applied, empty replay, names, schema, rows, times, integrity and foreign keys |
| **C** Recovery | `close`, `export`, `check`, `apply`, `second` and opening on the staff page. The comparison is pure and works in both directions. It never repairs | `commerce-recovery-check` (79), `commerce-recovery` (8), `commerce-recovery-tool` (three situations with the real command) |
| **D** Ownership | Claims of signed-in customers, linked only if account, register and Tebex name the same checkout. Never moved between accounts. No claim expires | `commerce-staff`, `commerce-recovery`, browser |
| **E** Money and access | All seven MP30B findings end in a case and closed access. Staff cannot give access or end a payment | The seven findings are named in `commerce-recovery` and `commerce-recovery-check` |
| **F** Receipts and notices | Append-only register in a second database: intent, change with receipt, outcome. Purchases, requests and permissions need it. Protective steps work without it and are entered later. Refund and charge-back notices only after Tebex reported it | `commerce-register` (8), `commerce-staff`, `webhooks-tebex`, browser |
| **G** Opening | All seven conditions, a second person with the same result, the owner's passkey for exactly this comparison. New events or decisions make it stale | `commerce-recovery`, browser with two people |
| **H** Windows | Builds that run at the same time no longer fight over the private pages file. The same content is never written again, different content replaces it in one step, and a file that stays locked is an error. Test servers no longer watch files: a reload right after the start could cut off the first request of a browser lab | `hosted-pages-build` (concurrent consumers), three full checks in a row, one in an empty folder |
| **I** Import | `scripts/import-products.mjs`. Whole file checked first, dry run by default, one batch, drafts without rights or package, owner only, local only | `product-import` (35), `product-import-tool` (6) |
| **J** Legal pages | `/terms`, `/privacy`, `/refunds`, `/contact`, three old addresses, links in every footer, at sign-up and checkout. Text, version, date and fingerprint from the database | `legal-pages` (7), `commerce-guards`, `hosted-workerd`, browser |
| **K** Browser | Real Chrome at 390 and 1440 px, some at 320, with keyboard | `hosted-commerce-browser` (11), `hosted-browser`, `test:identity`, `test:commerce` |
| **L** Documents | [Runbook](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore), [board](TASK_TRACKER.md#main-master-task-board), this handoff, freeze. Queue of 45 late cases | `commerce-queue` (4) |

### MP32B results

| Check | Result |
| --- | --- |
| `npm run check`, three times in a row, default settings | Each time exit 0, 107 files and 1305 tests passed, none skipped. Includes types, lint, syntax, both browser labs. The code was identical before and after |
| The same check on the unpacked tree in an empty folder, with its own `npm ci` | Exit 0, 107 files and 1305 tests |
| Migrations | 0001 to 0028, 0030 and 0031 on a new database, second run empty, integrity `ok`, no foreign key violation. Upgrades from 0003, from 0028 with populated data, and with 0029 applied |
| Production bundle (`--dry-run`) | Bindings `ASSETS` and version only. No database, register, commerce, Tebex, recovery or import. It does have the four legal pages, which say "not published yet" without a database |
| Preview bundle (`--dry-run`) | Recovery and staff pages included, import not. No `REGISTER` and no `COMMERCE_ENABLED`, so commerce stays off |
| Patch | Reproduces the tree. No pattern of a known kind of key in it |
| Earlier packages | 28a, 29a, 30a, 31a and the lists of `accept25c` to `accept32a` unchanged |

Not done, and no credit taken: CI, hosted preview, real Tebex, Google, Discord or mail, other browsers than Chrome, real devices, screen readers.

### MP32B packaging finding

The first freeze was void. `.gitignore` refuses every `.sql` file outside the listed folders, so the register migration was missing from it, and a commit would have lost it as well. Found by running the package in an empty folder. `.gitignore` now names `worker/register`. The void package is kept as `.wrangler/32b/void-freeze-1` and must not be reviewed.

### MP32B changed test expectations

| Change | Why |
| --- | --- |
| 10 suites of the merge removed with their shared world, `commerce-recovery` rewritten | They tested the rejected workflow (contract A). Upgrade facts that still matter moved to `commerce-cases-upgrade` and `commerce-evidence-upgrade`. The files are in `.wrangler/32b/before` and in the MP30A package |
| Staff can no longer set `refunded` or `charged_back`, give access by hand or name a buyer by opinion | Contract D, E and F, and the false notice found in MP31. The tests now prove the refusal, also in the database |
| A payment without a checkout has no product (`webhooks-tebex`) | Today's package mapping is no proof of what was sold (contract E) |
| The export of an account has `cases` (`account-routes`) | Cases are data of the customer |
| 30 migrations, the last is 0031 (`identity-upgrade`, `staff-upgrade`, `staff-authority-upgrade`, `commerce-operations-upgrade`, `test-identity`) | 0029 left out, 0030 and 0031 added |
| Test servers start with `watch: false` (`catalogue-e2e`, `dev-server`, `identity-lab`) | Wrangler answers a POST with "restarted mid-request" if a file changes after the start. Seen in 2 of 4 lab starts in a fresh folder, in 0 of 8 after the change. No retry and no longer time limit |
| Two local databases (`identity-separation`) | The register. Both stay without an ID, so neither can be deployed |
| Registration needs the readable texts, not only their fingerprints (`hosted-workerd`, `commerce-operations-upgrade`) | Contract J. Fixtures publish marked samples. Schemas from before 0031 get their sample from a test helper, the product code has no such path |

The tables above name every intended change of meaning. 28 existing test and helper files differ from MP30A, the list is in `from-30a.tsv`. No test is skipped and no existing time limit was raised. The reviewer should confirm that no assertion about security, isolation or money got weaker.

### MP32B limits

- **Hosted migration history is unknown.** 0029 is in no local or remote-tracking commit and in no database on record. Whether the hosted database matches its record was not read again.
- **The register is local.** A real one needs a place that does not fail together with the main database, two people who keep copies, and a cost check. Without it the shop refuses purchases.
- **It is not proved that Tebex can give a complete history** of payments and events with totals. Without it, a store that lost data cannot open again.
- **Accounts:** blocked and deleted accounts need an outside record up to the closing time. Its source is not decided.
- **The import takes synthetic lists only.** Real products need licences and a separately approved change for a hosted target.
- **Linking by a Cfx.re account is not built.** It needs proof from a real test store.
- **Deadlines, the wording of cases and emails, and how long the text of a claim is kept** are provisional.
- The test logs contain messages about `inputGateBroken` from the local runtime, as in earlier candidates. They come from tests that abort a migration on purpose, and no test fails because of them.
- No qualified specialist, no hosted system and no real provider has checked any of this.

### MP32B reviewer assignment

**For a fresh session or person, appointed by the owner.** Not eligible: any part in implementing or correcting 22B to 32B, the MP31 design, or the MP32A contract. State your eligibility first.

1. Check `SHA256SUMS`, apply `candidate.patch` to the base in a separate worktree and reproduce the tree.
2. `npm ci`, then the default `npm run check` on Windows Node 22.24.0.
3. Review against A–L, not against this text. Use your own data for: the seven MP30B findings, the false notice, 0029 applied and not applied, a register that loses its last entries together with the database, a crash after every step of a decision, two claims for one payment, an event while the store opens, and an order of another customer that has to keep working.
4. Try to open a held order, to link it without proof, to get a notice about money without Tebex, to buy or register without the legal texts, and to import into anything but the local database.
5. Confirm that the production bundle and the top-level settings in `wrangler.jsonc` have no commerce, register or identity.

**Result:** GO for this exact tree, or HOLD with reproductions. Local and read-only. A GO is no commit, publication or launch approval.

### MP32B owner checklist

In this order. Each line needs its own decision.

| # | Kind | What | Detail |
| --- | --- | --- | --- |
| 1 | Security, now | Contain the exposed legacy credentials and the seeded administrator | [Step 1](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) |
| 2 | Independent acceptance | Appoint the reviewer, then decide on acceptance of the exact tree | [Assignment](#mp32b-reviewer-assignment) |
| 3 | Legal approval, can start now | Payment channel and seller details, tax, Terms, Privacy, refund policy, contact, retention, case deadlines | Steps 2 and 14 |
| 4 | Products and rights, can start now | Licence, texts, price and Tebex package for every product of the first release | Step 2 |
| 5 | Git and CI | Approve a local commit. Then branch protection, separately the push to `develop`, and both CI results. PR #1 stays open | Steps 3 and 4 |
| 6 | Cloudflare | Access, address, the two webhook paths, register and backup with their cost, actual migration history, migrations | Steps 5 to 8 |
| 7 | Providers | Google, Discord, Turnstile, Resend, then a private Tebex test store after its cost is confirmed | Steps 9 and 12 |
| 8 | Hosted checks | Preview deployment, legal texts, first owner with two passkeys, test purchases, refunds, disputes, delivery | Steps 10 to 13 |
| 9 | Recovery rehearsal | Close, lose, compare, settle and open on an isolated copy, with two people | [Controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) |
| 10 | Qualified specialists | Database recovery, financial integrity, legal, production security. An AI review does not replace them | Step 14 |
| 11 | Release | Production configuration, rollback target, written launch approval | Step 14 |

---

## MP31 recovery assessment

17 December 2026 · **Assessment. Option B was then [approved as the direction](#mp31-owner-decisions-taken), with conditions. The [design](#mp31-option-b-design) applies where it differs.** No source, migration or remote change. Written by the session that implemented 27A to 30A, with a recovery and financial-integrity view. It is neither an independent opinion nor the work of a qualified specialist. MP30B stays HOLD and the MP30A freeze is unchanged.

### MP31 owner decision

**Provisional safety decision, not acceptance of MP30A.** The narrowed buyer rule is not approved as a permanent customer or commercial policy. Approved is the temporary principle: an uncertain, disputed or unverifiable restored order gives no access by itself. Conditions: no purchase is forfeited because of a restore, customers get a support and resolution process, existing refund decisions, revocations, payments and audit stay protected, a local status is never presented as proof of a refund in Tebex, an unverified identity never gets an order, and staff authority does not grow.

### MP31 root cause

1. **The design merges two databases.** Newer facts from the live database go into an older copy. Any fact can be missing or contradictory on either side, so each review found another pair (25C to 30B).
2. **The same fact is stored in several places without one being in charge.** An access decision is in `entitlements` and in the audit. An amount is in `orders` and in the recorded completion. The code reads one and trusts it.
3. **Absence looks like a valid state.** A missing access record or refund request reads as "never existed".
4. **The seal proves that the file is unchanged since `take`.** It does not prove that the database was complete or right. It establishes no business-record completeness.
5. **The tool helps least when it is needed most.** It needs a live database that can be read. Then the data can usually be repaired in place. If the database is lost, there is no ledger.
6. **The proof was local and synthetic.** 1,494 tests show that known rules hold. They cannot show that the list of rules is complete.

| Record | In charge |
| --- | --- |
| Payment, amount, refund, dispute | Tebex. The local order is a copy |
| Revocation, denied or approved request, accepted doubt | The staff audit. Nobody outside has a copy |
| Who owns an order | The signed checkout of this site, else identity data in the Tebex payment |
| Product delivered by Tebex | Tebex and Cfx.re |

| Can be shown locally | Needs hosting, the real Tebex store or a specialist |
| --- | --- |
| Contradictions are found and the order is held. No money, person or access changes by itself. Replays, roles, passkey rules, atomic writes | Time Travel and export on the hosted database, closure of all traffic, real lookup and resend contents, partial refunds, return of the goods at Cfx.re, refund destination and time limits, legal sufficiency of the process |

### MP31 options

| | A. Complete the merge | B. Simplified fail-closed recovery (recommended) | C. Redesign led by a specialist |
| --- | --- | --- | --- |
| Architecture | Ledger version 8 compares every relation in source, ledger, copy and result | No merge. Repair in place or go back with Time Travel. A read-only check compares all orders with their evidence. Unclear orders are held and settled one by one | New record model, for example an append-only journal in a second database, designed or approved by a specialist |
| Complexity | High, with an open end | Low to medium. The ledger tool (622 lines) goes, and much of up to 3,267 lines of recovery tests | Highest |
| Customers | Automatic return, but a silent error is possible | Affected buyers wait for a person. Nobody loses a purchase | Automatic return later. Launch moves |
| Financial integrity | Depends on a complete list of rules | Nothing uncertain opens by itself. Tebex decides about money | Strongest if built well |
| Data loss | Back to the backup without a readable source | Up to 7 days with Time Travel on Free, else back to the last export. Staff decisions from the receipts | Small |
| Needs from providers | Identical resends and lookups | Payment list and lookup in Tebex, Time Travel, export | As B, plus a second store |
| Work for one owner | Low, but hard to understand when it fails | Cases by hand after a rare event. Fits few orders | Low in use, high to build |
| Cost categories | None known locally | None known for D1 on Free. Tebex plan, legal advice, possibly a reviewer. R2 only for automatic exports | As B, plus specialist fees |
| Verification | Another full matrix review | One review against a fixed list, then a hosted rehearsal | Design review, build review, rehearsal |
| Effect on the launch scope | Blocks it | None removed. Goes together with MVP 11 and 12 | Blocks it longest |

### MP31 recommended strategy

1. **Database readable, data wrong:** close commerce, export, repair forward with a reviewed correction. No restore.
2. **Database unusable:** close, export if possible, note the bookmark, go back to the last good minute. Affected is the time between that minute and the closure.
3. **Database lost:** import the last verified export into a new database. Affected is everything since then.
4. **Check before opening:** every order against its completion, amounts, lines, access records in both directions, audit, request and mails, and against Tebex. Any contradiction holds the order. The check repairs nothing.
5. **Mails:** unsent order mails are cancelled. Staff contact the buyers concerned.
6. **Decisions lost together with their audit row** cannot be seen by any check. So each staff decision on access or refunds also sends the owner a receipt with IDs only. Without a complete set, access stays off until the owner has confirmed every restriction.
7. **Opening:** only when every order is checked, each open case is held and the owner approves. `COMMERCE_DATA_EPOCH` stays as the lock.

Platform facts: [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) covers 7 days on Free, overwrites in place, returns a bookmark to undo, and cannot make a second copy. An [export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) blocks other requests while it runs. Not documented: what remains of a deleted database.

### MP31 customer and financial protection

| Situation | Result |
| --- | --- |
| Buyer proven, no restriction | Order linked to the account, access back |
| Buyer proven, refund was denied | Order and access back. The denial stays and can be looked at once more |
| Buyer proven, refund was approved | Closed until Tebex reports the refund. The owner makes it in Tebex |
| Buyer proven, one product revoked | That product stays revoked with its reason. The others come back |
| Payment proven, buyer not | The order is given to nobody. Access or a refund through Tebex stays possible until the case is closed |
| Disputed, refunded or charged back | Closed until Tebex reports another result |

- **Proof of the buyer:** the first proposal (matching email and transaction ID) was **rejected by the owner**. The [required proof](#design-c-cases-and-proof-of-the-buyer) is a fresh sign-in, payment evidence from Tebex and a strong link between both. Staff opinion is not proof. This corrects the MP30A statement that no such proof exists.
- **Staff authority:** unchanged. Owner, passkey, evidence version, reason and audit for each decision. Linking needs the recorded proof, so it is narrower than before 30A.
- **Money:** only Tebex evidence makes an order "refunded". A staff closure is called "closed by staff", a decision "approved, refund not confirmed yet".
- **Information and time (proposal):** the buyer is told about the hold and how to reach support. Answer within 2 working days, result within 14 days. A missed date goes to the owner and never ends the claim.
- **Limits of a refund:** Tebex names 180 days for [PayPal](https://docs.tebex.io/creators/tebex-checkout/faqs). It does not state where the money goes or whether partial refunds exist. Legal advice is needed for the wording.

### MP31 resolution of the MP30B findings

| MP30B finding | Required outcome |
| --- | --- |
| 1. Lost revocation | An audit decision without its record holds the order. Approval reads the audit too and cannot open a revoked product. Access stays 403 |
| 2. Lost refund decision | A second request is refused with 409 as long as the audit has a decision. Order held |
| 3. Payment data differs | Total, currency and lines must equal the recorded completion, else held. The differing amount is not shown as paid |
| 4. Missing access | A paid line without access, or access without a paid line, is held. The buyer is told, and the owner can finish the case after proof |
| 5. Revocation times differ | No merge. Any difference between record and audit is held. Both times are kept |
| 6. Notification | No order mail survives a restore. The mailer still checks order and recipient. One new message from the case |
| 7. Migration 0029 | Left out of the next candidate. No historical time is rewritten. It is in no hosted database on record |

**Further finding of this assessment, not among the seven:** staff can set an order to `refunded` without any Tebex evidence (`worker/src/routes/admin-commerce.ts:156`, notice at line 210), and the buyer then gets "Your order was refunded" (`worker/src/lib/mailer.ts:52`). The same applies to `charged_back`. This contradicts the owner decision above and belongs in the work package. Found by reading the code, no test was run.

### MP31 remaining limits

- Nothing was tried on a hosted database or a real Tebex store. The payment lookup may need approval by Tebex and its contents after a partial refund are not documented.
- That a refund takes a FiveM asset away was only found in forum sources.
- Up to 7 days of Time Travel on Free. After a total loss, everything since the last export is settled by hand.
- One owner is the only person for cases, receipts and exports.

### MP31 proposed work package

One assignment, one freeze, one review. **Not authorized.** [Section I](#design-i-fixed-acceptance-for-the-later-implementation) replaces the acceptance list below. Based on `dc6c14d` and the MP30A files, which stay frozen.

1. Retire the ledger tool and the states only it needs. Leave out 0029. Keep 0001–0028 as they are and the epoch lock.
2. Read-only check, hold and case, with approval that also reads the audit.
3. Replace `restore_buyer_restricted` by linking with recorded proof, product by product.
4. Correct wording and mails of refunds and charge-backs without Tebex evidence.
5. Receipts to the owner for decisions on access and refunds.
6. Reliable parallel Windows build (`scripts/build-hosted-pages.mjs:56`).
7. [MVP 11 and 12](MVP_LAUNCH_ASSIGNMENT.md#part-1-local-implementation-needed-for-launch).
8. New runbook section, rehearsed on local copies in all three cases above.

**Fixed acceptance.** It fails if one of these is shown: wrong money, a wrong person, access open that should be closed, a legitimate customer without a way out, a mail to a wrong person or a false refund notice, a lost decision without a hold, commerce open before the check is complete, or a regression of an accepted safeguard. A contradiction that ends in a hold is a pass. All seven MP30B cases and the further finding become permanent tests. Three clean default checks on Windows.

### MP31 specialist review

- **Before implementation:** MP30B asks for an independent specialist to review the contract. The sections above are short enough for that. An AI review by a session without a part in 22B to 30A is possible at no cost, but is not a qualified human specialist.
- **Before real money:** a qualified person for database recovery and payments should review the procedure and the hosted rehearsal. Legal advice on seller, refunds, Terms and Privacy is needed in any case. Both may cost money, outside the $0 infrastructure budget.

### MP31 owner decisions taken

17 December 2026. These apply to the design below.

1. **Option B approved** as the architectural direction.
2. **Customer and financial protection approved with conditions.** Ownership, refund rights, payments, revocations and audit are preserved. Incomplete or contradictory evidence never restores access by itself. Transaction ID and matching email alone do not establish ownership: reliable authenticated identity and authoritative payment evidence are required. A local refund decision is never presented as a refund in Tebex. Two working days for an answer and 14 days for a result are provisional targets until the legal review. A missed date never ends a claim. Requests and decisions are preserved where recoverable, and a missing record becomes an explicit recovery case.
3. **Opening with single orders still held approved**, only after complete store-wide reconciliation, independent verification of the recovery controls and confirmation that open cases cannot affect other customers or transactions. If the scope cannot be established, commerce stays closed.
4. **First launch with products delivered by Tebex only**, subject to rights and provider verification. R2, private file uploads, subscriptions, coupons, advanced CMS and other nonessential functions are deferred.
5. **A fresh, eligible Codex session is appointed** for the independent local architecture review. Its result can only authorize later local engineering. It does not replace qualified database recovery, financial-integrity, legal or production security review before real payments.

**Also required:** retire the merge from active use without destroying evidence, independently verify the exclusion of 0029, define how missing records are detected beyond a checksum, durable and independently recoverable decision receipts where email is not treated as guaranteed, correct the false refund and charge-back notices, and include MVP 11 and 12 with synthetic fixtures and unpublished placeholders.

**Not authorized:** implementation, commit, push, deployment, provider activation, remote migration, real payments, spending. Remote-write guards stay on.

---

## MP31 Option B design

17 December 2026 · **For independent review. Nothing is implemented.** Prepared by the session that implemented 27A to 30A. Where it differs from the assessment above, this section applies.

### Design summary

> **Nothing is merged and nothing is guessed. The database is compared with two outside witnesses, Tebex for money and a small register for this site's own decisions. Whatever does not agree becomes a case, stays closed and is settled by a person with proof.**

| Part | What it is | What it never does |
| --- | --- | --- |
| Lock | Existing `COMMERCE_DATA_EPOCH` and the database closure (0021, 0025 to 0027) | Open by itself |
| Register | Append-only list of own decisions in a second D1 database, plus the owner's offline copies | Restore or change an order |
| Check | Local, read-only comparison with a signed-off report. Its only write step opens cases | Repair, grant, send mail |
| Case | One row per affected order, payment or person. Locks the order in the database | Expire, or end a claim |

This uses one idea of option C, a second store. It differs in one point: nothing is rebuilt from it. The reviewer should say whether a smaller register is enough.

### Design A: register and receipts

**Why a second store.** A decision that is lost together with its audit row leaves no trace. A customer's open refund request has no second trace today at all (`worker/src/routes/store-commerce.ts:377`). Email can fail, and "delivered" only means [the mail server took it](https://resend.com/docs/dashboard/webhooks/event-types).

**What is registered.** Only facts with no other authority:

| Entry | Content |
| --- | --- |
| Checkout opened | Order reference, account ID |
| Refund requested | Request, order and account ID |
| Staff decision on an order, buyer, access, refund, issue or case | Order, line, product, outcome, actor ID, confirmation ID |
| Account blocked or deleted | Account ID and state |
| Opening after a recovery | Epoch, report fingerprint |
| Cancelled entry | Number of the entry that was not carried out |

IDs and outcomes only. No name, address, email, reason or text. Payments are not registered, because Tebex is their outside copy. The webhook path does not change.

**Order of writing.** No transaction covers two databases; a [batch](https://developers.cloudflare.com/d1/worker-api/d1-database/) belongs to one. So:

1. Write the entry to the register and receive its number.
2. Run the existing transaction in the main database. The audit row stores the number.
3. If step 1 fails, nothing happens and the person sees an error. If step 2 fails, the entry stays without a counterpart. The existing commerce job cancels it after one hour by a new entry, and only while commerce is open.

Every decision that took effect therefore has an entry. After a restore, an entry without a counterpart is a case.

Blocked and deleted accounts are copied by the commerce job, so the accepted sign-in code stays untouched. Up to one job interval can be missing. Sign-in therefore stays closed after a restore until the owner has confirmed that interval.

**Receipts**

| Copy | Purpose | Guaranteed |
| --- | --- | --- |
| Register, with numbers without gaps. Update and delete refused by the database | Primary proof | Survives loss or restore of the main database. Not the loss of the Cloudflare account |
| Owner's copy: a file with all entries, last number and fingerprint, kept in two places outside Cloudflare | Independent recovery | Yes, up to the last copy |
| Email with number and IDs | Notice. A missing number is visible | **No.** It never counts as proof |

The staff page shows the last number that the owner confirmed as copied, and warns after 7 days or at the first uncopied refusal or revocation older than that. Both databases check each other: the highest number in the audit must not exceed the register, and the register must not end before the owner's copy.

**Cost and limits.** D1 on Free allows [10 databases](https://developers.cloudflare.com/d1/platform/limits/) and [100,000 written rows a day per account](https://developers.cloudflare.com/d1/platform/pricing/). The hosted register would be a new remote resource and needs its own approval. Consequence: if the register cannot be reached, no checkout, refund request or staff decision is possible.

### Design B: detecting missing records

A fingerprint only proves that a file is unchanged. Each kind of record therefore needs a witness that is not the record itself.

| # | Missing or wrong | Witness | Result |
| --- | --- | --- | --- |
| 1 | Whole order or payment | Complete Tebex payment list for the affected time, and a lookup for every order | Case for the payment |
| 2 | Order amount, tax, fee or currency | Recorded completion and Tebex | Case. The differing amount is not shown as paid |
| 3 | Order line, product or quantity | Products in the completion, and the sum of the lines | Case |
| 4 | Access record | Every paid line has exactly one, every access record has a paid line of the same buyer and product | Case |
| 5 | Revocation, or its time | Audit and register | Case. Both times are kept |
| 6 | Refund decision | Audit and register | Case. A second request gets 409 |
| 7 | Open refund request | Register | Case. The customer is asked for the text again |
| 8 | Audit row | Register number in the sequence | Case |
| 9 | Buyer of an order | Checkout, register | Case |
| 10 | Refund or dispute status | Tebex status | Closed as Tebex reports, otherwise a case |
| 11 | The completion itself | None. It counts as unverifiable | Case |
| 12 | Register entries | Gap in the numbers, highest number in the audit, owner's copy | **Commerce stays closed** |
| 13 | Blocked or deleted account | Register | Blocked again before sign-in opens |
| 14 | Order mail | Not compared. All unsent order mails are cancelled | One new message from the case |

Both directions are checked for 3 to 9. A known kind without a witness counts as unverifiable, never as fine.

**Cannot be detected**, and stated as such: a decision made after the owner's last copy if both databases are lost, the wording of reasons and requests, download records, and product texts changed after the backup. For the first one all access stays closed until the owner confirms every restriction.

**Open provider question.** The complete payment list comes from the [Plugin API](https://docs.tebex.io/plugin/endpoints/payments), with another key than planned, or from the Tebex panel. Neither was tried. Without a complete list for the affected time, commerce stays closed.

### Design C: cases and proof of the buyer

A new table holds the case: order, payment or account, reasons, opening time, target dates, result, proof used and register number. While a case is open, the **database itself** refuses to set the order to paid, to activate or add access, to change the buyer, and to send "confirmed" or "open again". A signed Tebex event can still close the order further, but not open it. Settling the case and its effect happen in one transaction, with the existing owner role, passkey, evidence version and audit. Staff authority does not grow.

**An order is linked to a person only if all of these hold**

1. **Signed in again now** with the account that shall get the order.
2. **Payment read from Tebex by the owner or the server**, not from the customer: completed, right amount, not refunded or disputed.
3. **One strong link between the two:**
   - the register or checkout names this same account for this order, or
   - the person signs in to Cfx.re through Tebex for this case, and that ID equals the payer's ID in the payment.
4. **No contradiction:** no other account is named, and no other case claims the payment.

Transaction ID and matching email only help to find the case. Without a strong link nobody gets the order, and the claim stays open.

**Open provider question.** The Tebex pages disagree about the payer: the [webhook](https://docs.tebex.io/developers/webhooks/overview) shows a user name with an ID, the [payment lookup](https://docs.tebex.io/developers/checkout-api/endpoints) only a text that may be empty. Whether a sign-in works without a purchase is not documented. If the test store cannot show the second link, only the first one is available.

**What carries over:** revocations and refund decisions stay with the order, product by product. Untouched products of the order come back. A denied request can be looked at once more without deleting the first decision.

**Customer view:** "We are checking this order after a technical fault. Your purchase and your rights are not lost", with case number, support address and target date. At the target date the owner is reminded and the customer is told. The case stays open.

### Design D: opening the store again

Opening writes the new epoch. It is refused unless all of these are in the report:

1. The way back and the affected time are known exactly.
2. The register has no gap and reaches the owner's last copy.
3. The Tebex list for the affected time is complete. Every order was looked up. Nothing is unchecked.
4. Every finding has a case. No case is shared between two customers.
5. **Open cases cannot affect others.** No order, line, access record, checkout or payment belongs to a case and to another customer. An order without a case behaves exactly as before. Another order of the same buyer stays usable.
6. A second person or session ran the check on an export and reached the same report fingerprint.
7. Owner approval with passkey, written to the register.

If 1, 2, 3 or 5 cannot be shown, the scope is unknown and commerce stays closed. Independent verification of the controls themselves is a separate condition before launch.

### Design E: refund and charge-back notices

| State | Who sets it | What the customer reads |
| --- | --- | --- |
| Refund requested | Customer | Request received |
| Approved | Owner | Approved. The refund has not been confirmed by Tebex yet |
| Denied | Owner | Denied, and how to ask for another look |
| Closed by staff | Owner | Access is paused by our team. This is not a refund |
| Refunded | **Only Tebex**, by signed event or lookup | Tebex reported the refund of this order |
| Charged back | **Only Tebex**, by signed event | Tebex reported a charge-back of this order |

- Staff can no longer choose `refunded` or `charged_back` (`worker/src/routes/admin-commerce.ts:156`). They get "close access", which pauses it and can be undone with proof. That narrows staff authority.
- The database refuses both states without a recorded Tebex event for that payment.
- Mail texts name Tebex as the source. The sentence about the bank stays only for a reported refund.
- An approved request without a refund in Tebex after 7 days reminds the owner.
- Orders closed earlier by staff exist only in local test data. They would become cases.

### Design F: retiring the merge and 0029

**Retired from active use:** `worker/src/lib/commerce-ledger.ts`, `scripts/commerce-ledger.mjs`, the `recovery` waiting states and all `restore_*` outcomes. They leave the next candidate. They remain in the frozen packages 28A to 30A with their tests and reviews. Columns from 0025 to 0028 stay and are no longer written.

**Can 0029 be left out?** My result, to be **verified independently**: yes.

| Question | Evidence |
| --- | --- |
| What does 0029 do? | One update of old decision times and one trigger. Nothing else |
| Where was it applied? | In no commit. Preview database at 0003 on record. The local development database on this machine is at 0020. Only test copies had it |
| Does Wrangler accept the gap? | Yes. Three local databases: upgraded from 0003 without it, fresh without it, and with 0029 applied and its file then removed. No open migration and no error |
| Is the schema the same? | Yes, 323 identical objects in all three, if 0030 starts with `DROP TRIGGER IF EXISTS orders_restricted_buyer`. Integrity and foreign keys clean |
| What needs changing with it? | The check for `0029` in `scripts/test-identity.mjs:27`, and tests of the merge |

Not shown: the full test suite without 0029, and the present state of the hosted database. It must be read again, with approval, before any hosted migration. Number 0029 stays unused and the reason is noted in 0030. Probe: `.wrangler/31a/probe29.sh` with result and `SHA256SUMS`.

### Design G: MVP 11 and 12

As in the [launch assignment](MVP_LAUNCH_ASSIGNMENT.md#part-1-local-implementation-needed-for-launch), with these limits:

- **Import:** synthetic products only. They arrive as drafts without verified rights. Delivery by a file of this site is refused for the first launch.
- **Legal and contact pages:** placeholder texts carry a fixed marker. The build refuses to ship a marked text to preview or production, and the page answers "not published yet". Terms and Privacy are shown only if their fingerprint equals the version in force. Refund and contact pages need a recorded approval and fingerprint.

### Design H: recovery steps

1. Close: new epoch on all traffic, then close the database.
2. Export the main database if it can be read. Copy the register.
3. Choose the way back: repair forward, Time Travel, or last export. The register is never reset together with the main database.
4. Apply migrations. Cancel unsent order mails. End all sessions.
5. Run the check. Open cases. Repeat blocked accounts.
6. Second run by another person on an export.
7. Opening conditions of section D, then open.
8. Settle the cases.

Hosted use needs its own approval and a rehearsal. The [hosted controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) still apply, with register and owner's copy in place of ledger and seal.

### Design I: fixed acceptance for the later implementation

The later review fails only on one of these, each with a permanent test:

1. Wrong money shown or accepted.
2. An order with the wrong person, or linked on transaction ID and email alone.
3. Access open that should be closed, also after signed resends.
4. A legitimate customer without a case or a way out.
5. Mail to a wrong person, or a refund or charge-back notice without Tebex evidence.
6. One missing record of table B that raises no case. Each row is tested singly, in both directions, and with register and audit damaged.
7. Opening before section D is fulfilled, or a case that changes anything for another customer.
8. A decision that took effect without a register entry, with failures injected between the two writes.
9. A regression of an accepted safeguard or of sign-in.

A contradiction that ends in a case is a pass. All seven MP30B cases and the false notices are included. Three clean default checks on Windows in a row.

### Design J: known weaknesses

- Register and main database are in the same Cloudflare account. Only the owner's copies cover its loss.
- One more database that must be reachable for checkouts and decisions.
- One owner does copies, cases and Tebex comparison. Opening also needs a second person or session.
- Account IDs stay in the register after an account is deleted. The retention period belongs to the legal review.
- The list of record kinds in section B was made by the implementer. Its completeness is the main question for the reviewer.

## MP32A independent architecture disposition

**DESIGN GO · 17 December 2026 · Option B with the mandatory contract below.** Suitable for separately authorized local implementation on `develop` at `dc6c14d`. The owner explicitly approved this returning MP28B–30B reviewer and appointed it for MP32A only after disclosure. Prior work was independent fixtures and findings. No part in implementation, coordination, remediation or checkpointing from 22B through 31, or in preparing MP31. This is a local architecture opinion. MP30B HOLD on tree `57ae7f558c1d3cfc8109e9a95b0aa411bc4bec59` stands. No professional certification, code acceptance, publication or operational authority.

**Decision.** Retiring the merge makes a bounded MVP feasible. The store can hold a known purchase without guessing its history. It cannot safely isolate an unknown number of purchases. MP31's proposed one-hour cancellation, periodic account capture, unchecked mail and sequence-end comparison leave gaps. The contract below supersedes those proposals and the exclusive failure list in section I. The next action is separate owner authorization of this single local assignment.

### Evidence and finding disposition

Read against the [owner decisions](#mp31-owner-decisions-taken), [MP30B evidence](#mp30b-independent-disposition), [commerce runbook](PHASE5_COMMERCE_RUNBOOK.md), schema and active paths. These are design resolutions. Every row remains a required implementation test.

| Finding | Required outcome |
| --- | --- |
| 1. Lost revocation | Match receipt, audit and line even if the grant itself vanished. Hold the order. Deny access through that purchase after staff action, retries and a dispute win. No replacement active grant. |
| 2. Lost request or decision | Preserve original request, decision, actor and times. Missing rows create a case. A duplicate verified request returns 409. A reconsideration references the original and never erases it. |
| 3. Conflicting payment | A completion for 999 minor units and an order for 1 stay held. No paid display, grant or confirmation from either value until resolved. |
| 4. Missing entitlement | Detect missing, excess and orphan grants. Show a reachable case to a verified buyer and permit a proved resolution. No silent paid but unusable order. |
| 5. Revocation time | Compare exact UTC instants with their provenance. Preserve both values on conflict, keep access closed and never substitute recovery time. |
| 6. Notification | Compare recipient, template, event, order, outcome and delivery ID. Quarantine inconsistent or unknown delivery. No stale retry, misdelivery or silent abandonment. |
| 7. Migration 0029 | Exclude the unsafe timestamp rewrite under B below. Preserve equivalent buyer protection, even on direct database transitions. |
| MP31 false financial notices | Confirmed by inspection. `routes/admin-commerce.ts:155–156,203–210` accepts staff terminal states and queues notices. `domain/orders.ts` permits these transitions and `lib/mailer.ts:49–52` asserts financial outcomes. Require F on every surface. |

**Independent 0029 check.** Windows Node 22.24.0, offline install, separate export omitting only 0029 from the migration chain. No new migration. Local Wrangler applied 0001–0028 and replayed empty. A populated 0003 upgrade retained all nine synthetic products. Populated 0028 and 0029 copies matched the 323 common schema definitions ignoring whitespace. The latter also has `orders_restricted_buyer`. A disposable Wrangler database with 0029 already recorded retained both its entry and trigger on replay without the file. Integrity and foreign keys passed. Two historical decision times on the 0028 copy differed from audit. Omitting the file cannot undo a previous rewrite.

Focused compatibility tests through 0028 gave **185 passes, 10 failures**. Four expected a 29-file list or count, one exercised the removed rewrite and five demonstrated loss of database enforcement against reassignment. Five tests in separate copies of the four upgrade suites passed with only the list or count updated. No full candidate rerun. Evidence in `.wrangler/accept32a/` under `final-comparison.txt`, `compatibility.txt`, `counts.txt` and `compare.py`. No locally reachable commit containing 0029 was found. Hosted history, a future migration gap and the replacement guard remain unverified.

### MP32A single implementation contract

**A. Retire automatic merging.** Preserve frozen files and reviewer evidence. Remove the active v7 tool, apply and retry paths, merge-only waiting logic, commands and operator instructions. Convert unresolved legacy recovery states and staff-created terminal states into protected cases before enabling traffic. Preserve the epoch lock, real-time webhook processing, refund history, dispute chronology, evidence versions and decision checks in 0025–0028. Stopping all writes to those columns would discard accepted safeguards.

**B. Safe migration path.** Leave 0001–0028 byte-equivalent in Git. Reserve 0029 permanently. Omit it from the replacement chain only after confirming it was never shared or applied outside disposable testing. Before any hosted work verify the actual target history under separate approval. Unknown history stops migration. If found applied, preserve its exact history, require a reviewed forward-only path and flag affected times for evidence review. A later migration cannot prevent an earlier rewrite during a fresh upgrade. Install case and attribution protection before retiring any overlapping trigger, with no unguarded interval. Test fresh, populated 0003, 0028, previously applied 0029 and empty replay, exact filenames, schema, business rows, timestamps, integrity and foreign keys. Update all inventory assertions including `scripts/test-identity.mjs`. Do not delete safety assertions to turn tests green.

**C. Close first and compare read-only.** Fence all versions, schedules, queues and in-flight operations with a never-reused epoch and verified traffic closure. Stop creation and resumption of baskets, mail, grants and decisions. Record outstanding redirects and payments still possible at Tebex. Preserve the source if readable, independent export, register and rollback point. Prefer reviewed forward repair, otherwise a verified recovery point or export. Keep the register separate. Invalidate old sessions, proofs and confirmations. Reconcile restrictions, identity changes, purges, staff and credentials before allowing sign-in. A periodic account copy or owner recollection cannot establish coverage. Require independently evidenced lifecycle changes or keep affected identities closed, globally if the interval is unbounded. Security restrictions must still take effect during register outages.

Run the comparison on immutable inputs with zero business writes or side effects. Record store, environment, revision, schema, epoch, time range, cutoffs, pages, totals, exceptions and reproducible result. Cover all local orders and a complete external inventory since the last independently proved baseline, from inception if necessary. Include earlier transactions changed later, direct sales, all later financial events and in-flight checkouts through reopening. Verify pagination, overlaps, duplicates and gaps. The existing scheduled lookup of known transactions cannot discover a wholly missing sale. Apply cases and holds separately, idempotently, then verify the resulting state. No automatic history reconstruction.

**D. Cases and ownership.** Support cases without an existing order, account or payment link. Preserve stable references, all related IDs and reasons, evidence sources, restrictions, times, responsible owner, next action, targets and decision history. Merge duplicate reports into the same case without combining identities. Conflicting claims freeze all related records. Show only a neutral support path until ownership is verified. Preserve submission date and rights if text must be supplied again. Two working days for response and 14 days for resolution are provisional. Escalate overdue cases, never expire a claim.

Require fresh authenticated identity on an eligible account, authoritative Tebex evidence and a unique consistent link to the original recorded checkout and account, independently corroborated by the register. A restored checkout alone is insufficient. Allow a case-bound fresh Cfx.re payer match only after hosted proof of a stable identifier and binding. Disable that route otherwise. Neither email plus transaction ID nor staff opinion suffices. No reassignment across conflicting identities. Separate permission to see a historical refund from eligibility for access. Where proof remains unavailable, retain the claim and provide a Tebex resolution route.

**E. Financial and access invariants.** Check both directions across the [14 MP31 categories](#design-b-detecting-missing-records). Also cover checkout attempts and their immutable quote, package-to-product mapping at sale, rights and off-sale decisions, provider event identity and processing result, partial refund and dispute history, holds, issue resolutions, cases, account restrictions and notices. Compare independent approved product records, original checkout and Tebex facts. Never infer the product sold from today's mapping. Keep distinct price, paid amount, line amounts, discounts if reported, tax, fee and currency in integer minor units. Compare like for like. A line sum alone cannot validate a gross payment.

Keep original completion and each refund or dispute event with source, IDs, dates, amounts, status and evidence reference. A current status cannot establish missing history. Unknown amounts, conflicting dates or ambiguous full versus partial refunds stay held. Preserve accepted partial amounts across later holds. An approved request alone moves no money. During recovery keep it closed pending authoritative settlement. A signed win lifts only its own dispute after chronology and every other restriction check. Preserve terminal outcomes and permanent revocations. Each eligible paid line has exactly one matching purchase grant. Each grant requires that buyer, product and line. Distinguish held, revoked and never-authorized lines. Disable manual and free grants as substitutes. Never claim local state proves Cfx.re delivery or withdrawal.

**F. Durable evidence and truthful notices.** Use one append-only decision register outside the primary restore boundary, plus two independently held protected copies. A full payment replica is unnecessary if the provider history is verifiably complete. Email, a checksum or an audit in the same backup cannot substitute. Register checkout binding and quoted line identities before use, requests, decisions, restrictions and releases, recovery cases, material catalogue changes, opening and notice obligations or outcomes that cannot be proved elsewhere. Include account lifecycle evidence or an independently verified equivalent. Keep stable operation and sequence IDs, store and epoch, scoped account, transaction, order, line, package, product, request and grant references as applicable, action, outcome, effective and recorded times, actor, confirmation reference, reviewed evidence version, reason code and prior receipt reference. No secrets, contact details, reusable proofs or free text. Protect access, retention, deletion handling and export custody.

1. Reserve an idempotent numbered intent before an effect. Recheck authority and current evidence, then commit local action, receipt reference, audit and applicable notification obligation atomically. Append the outcome against the same operation. Do not expose a permission increase or send success mail until finality is verified. Retries converge on one result.
2. A crash after the main commit can look like a failed write after a restore. **Never cancel on elapsed time or absence alone.** Prove non-commit against the original authoritative state and bar late execution before recording cancellation. Otherwise retain a case and the more restrictive state. No unrecorded checkout, accepted request or permission increase during outage. Give a visible retry and support path. Continue protective holds or keep commerce closed.
3. Check each receipt and counterpart, duplicates, sequence, prior checkpoint and independently witnessed last operation at closure. A shared rollback can erase the same tail from both databases with no numbering gap. Record separate backup dates and coverage. If the latest interval cannot be vouched for, stay closed. A seven-day warning is only a reminder.
4. Staff may pause access and record request decisions. Remove staff-set financial terminal states from UI, API and confirmation targets. Require transaction-bound verified provider evidence for financial transitions in the database. Only a verified full refund event or unambiguous, independently validated lookup establishes refund. Only signed loss establishes chargeback. Preserve raw-body signature, source checks and atomic event idempotency. Bind status, history, API, mail and staff wording to the same evidence. Distinguish request, approval pending Tebex, denial, staff pause and provider settlement.
5. Quarantine old pending mail, reconcile sent, failed and uncertain attempts, and create a tracked case notice when needed. Revalidate recipient, account, case and current facts before dispatch. Preserve delivery keys and mail limits including the identity reserve. `identity/notices.ts:215–228` claims before sending. A claimed row cannot prove receipt. Record uncertain delivery for follow-up without blind retries. Expose the case in the account and support channel even if mail fails. Remind the owner after seven days of unconfirmed approval.

**G. Reopening and isolation.** Keep business traffic closed during recovery. Provide a restricted, audited recovery path for the independently revalidated owner using existing Access, MFA and passkey controls. Never depend on an ordinary commerce route behind the lock to reopen it. Require all seven [opening conditions](#design-d-opening-the-store-again), independent control verification and a second reviewer reproducing the report from the same inputs. Confirm no new events or writes since the cutoff, catch up and repeat on change. Bind one-use approval to the report, case set, input versions and epoch. Finalize the registered opening before admitting traffic. A stale report, unverifiable boundary, unknown register tail, uncontained cross-account conflict or missing rollback target blocks opening.

Holds must cover existing active rows as well as new writes. Enforce them in the database and every read, including `routes/store-commerce.ts:357–369,411–418`, library, checkout status and resume, duplicate purchase, claims, staff actions, jobs, signed retries and mail. A provider event may tighten a hold, never clear it on its own. Scope restrictions to the proven purchase. Verify another buyer, another order of that buyer and a separately valid purchase of the same product remain usable. Release only proved lines. Resolve a case and its effects atomically with owner-only action, current proof, reason, audit and receipt. Extend evidence checks beyond 0028's revision and issue count to case, account, restriction and provider changes. No wider role or override.

**H. Windows reliability.** Remove concurrent publication of the same generated pages file at `scripts/build-hosted-pages.mjs:56`. Isolate output or coordinate one build per input. Verify concurrent consumers receive complete, correct artifacts. Require three consecutive default `npm run check` passes on Windows Node 22 without retries, skipped tests or a reduced-worker workaround.

**I. MVP 11.** Validate the complete synthetic import before writing. Dry run changes nothing. One atomic local import produces drafts only, with unverified rights, no active mapping, sale or delivery. Reject invalid category, media, duplicate or conflicting IDs, invalid prices, file delivery and production targets. Identical replay changes nothing. Report price changes for review. Leave mapping, rights verification and publication separate and owner-gated.

**J. MVP 12.** Build Terms, Privacy, Refund and Contact routes, approved aliases and links at sign-up, checkout and footer. Verify date, version, approval and content fingerprint, including exact active consent versions. Unapproved, missing, changed or marked text stays unpublished and outside deployable assets and sitemap. Refuse consent or checkout dependent on unavailable required terms. Exercise synthetic text only locally. Test asset policy and links.

**K. Permanent verification.** Require outcome tests for every row above, the 14 categories in both directions, missing data plus missing audit, lost common tail, every inter-store interruption, delayed retries, double recovery, unproved identity, simultaneous claims, stale approval and an event arriving during reopening. Verify refusal leaves no unauthorized business effect. Test successful case resolution and unaffected purchases alongside denial. Preserve existing authentication, authorization, audit, financial, privacy, webhook, budget and production isolation assertions. Run local bundled browser journeys at 390 and 1440 px with keyboard, including cases, notices, legal links and staff confirmation. Rehearse readable source, unusable database and lost source with independent exports. Record evidence and omissions. Material correctness, security and financial defects remain blocking even outside this list.

**L. Deliver one candidate.** Replace obsolete active runbook instructions with closure, evidence inventory, reconciliation, recovery, escalation, rollback and reopening procedures. Rehearse one owner's queue, export, restore, overdue follow-up and stop conditions at the intended volume. A second independent check at reopening remains required. Freeze one reproducible package with exact base and tree, patch, inventory, raw and Git fingerprints, exclusions, test evidence, migration paths and preserved prior freezes. Require independent engineering review by an eligible reviewer. This contract author has participated in design and should not accept its implementation independently.

### MP32A remaining gates

- **Local engineering** covers A–L only after separate authorization. The [board](TASK_TRACKER.md#main-master-task-board) tracks implementation separately from design.
- **Hosted providers** must demonstrate complete Tebex inventory and history, access permissions, identity binding where used, lookups, resends, delivery and withdrawal, real mail and protected identity flows. No assumption of a particular API, plan, cost or reliable email. No complete payment evidence means no reopening.
- **Operations** require a verified independent register and backups, private custody, exclusive traffic control, secondary review, alerting, approved recovery tooling and a successful hosted rehearsal. A second D1 in the same project shares a failure boundary. Validate recoverability and operator workload before taking payments.
- **Owner and legal** retain approval over spending and provisioning, retention and lawful handling of IDs and claims, deadlines, policies, seller and support details, rights, security containment and release. Qualified database recovery, financial-integrity, legal and production security review and hosted verification remain mandatory before real payments.
- **Deferred** under the [owner's scope](#mp31-owner-decisions-taken) are R2, private files, multiple units per product, subscriptions, coupons, advanced CMS, analytics and nonessential automation. A cart can contain distinct single-unit products. No other payment or delivery channel.

---

### MP31 architecture reviewer assignment

**For a fresh Codex session, appointed by the owner.** Not eligible: any part in implementation, coordination or correction of 22B to 31, including this design. A former MP23 to MP30B reviewer discloses that role to the owner first. State your eligibility before you start.

**Read:** this design and the assessment above, MP30B, the [runbook](PHASE5_COMMERCE_RUNBOOK.md), migrations 0020 to 0029 and the commerce code. Do not repeat MP30B.

**Decide and give reasons:**

1. Is every kind of commercial record in section B? Look for one that is missing, or whose witness can be lost in the same fault.
2. Does writing to the register first leave any order of failures in which a decision takes effect without an entry, or a case is wrongly cancelled?
3. Is the register the smallest sound solution, or does less suffice?
4. Can any path open a held order, or link it without a strong link?
5. Are the opening conditions enough to show that other customers are unaffected?
6. Can 0029 be left out? Verify it yourself, with populated data and the remaining tests in a disposable copy. Do not rely on the probe.
7. Can any notice still state a refund or charge-back without Tebex evidence?
8. Does anything weaken an accepted safeguard, sign-in, privacy or staff limits?
9. Is the acceptance list in section I complete enough to stay fixed?

**Result:** GO for local engineering, GO with named changes to the design, or HOLD. State what only a qualified specialist, the hosted environment or the Tebex test store can answer. A GO authorizes nothing by itself. The owner then decides on the implementation.

**Limits:** local and read-only, disposable copies outside the candidate. Keep the frozen packages `.wrangler/28a`, `29a`, `30a`, `accept27b` to `accept30b` and `.wrangler/31a`. No source change, commit, push, deployment, remote access, provider, payment or spending. Write the result above this section.

---

## MP30B independent disposition

**HOLD · 17 December 2026 · MP30A tree `57ae7f558c1d3cfc8109e9a95b0aa411bc4bec59` on `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`.** The owner confirmed eligibility and appointed this returning MP28B/29B reviewer for local MP30B only. Prior work was independent review, fixtures and records. No implementation, coordination, remediation or checkpoint role in 22B, 24A, 25A, 25B, 26A, 27A, 28A, 29A or 30A.

**Next action for the owner.** Assign an independent database recovery and financial-integrity specialist to review the recovery contract before authorizing further implementation. Require a decision on what evidence makes each order safe to recover. Approve a narrower procedure that refuses unverifiable histories if complete reconciliation cannot be demonstrated. Keep commerce closed on gaps. This is one design assignment, with the following acceptance criteria.

### A. Confirmed local blockers and required regression outcomes

The [matrix challenge](#mp30a-reviewer-assignment) deliberately changed **one fact at a time** in disposable synthetic sources or backups. Intact controls passed. Each inconsistent database passed foreign-key checks. The real local ledger functions created and checked the seals, with no edits to those ledgers. These tests establish behavior when records disagree. They do not establish spontaneous loss, a live incident or a provider failure.

| Existing requirement | Verified impact | Required permanent evidence |
| --- | --- | --- |
| Final revocation and refund decisions, COM-5/6/11, ADM-5, DEL-2 | In separate sources one revoked grant or one denied request was missing. Both audit decisions remained. After restore to a pre-sale copy and identical signed retries, the first order waited for review. A fresh owner approval returned 200 and buyer access rose from the control's 403 to 200. In the other case denial disappeared, refund eligibility returned and a second request got 201 instead of 409. | Require a durable link from each restriction to its order, line and buyer. Reject unverifiable decisions before closing the source or applying the ledger. Cover approval, denial and revocation singly and together, missing accounts, missing rows, repeated restore, staff and payment retries. No replacement grant or second request. |
| First payment and customer history, COM-4/5/7 | With only the source order total changed from 999 to 1 minor unit, the original completion remained intact. After restore and two identical signed completions the order was paid, buyer history displayed $0.01 and access returned 200. No payment-change issue. | Check the recorded payment against order, currency, amounts, lines, quote and attribution wherever available. Reject contradictions. Exercise source and copy, duplicate events, lookup and staff review. Never activate or show a conflicting paid amount. |
| Purchased access and its history, COM-5/6, ADM-5, DEL-2 | A paid backup missing one active grant stayed paid with access 403, no open issue, one confirmation and owner approval refused with 422. Separately, a different revocation time in the copy survived into the next ledger. That access stayed blocked. | Verify every purchased line and grant in both directions, including original dates. Refuse contradictory copies. Test partial multi-line loss, valid older copies, exact revocation time on the next export and no success mail or silent paid state for missing access. |
| Buyer notification, COM-5/7 | Keeping the delivery ID and key but changing the recipient in a pending copy passed apply. The mailer rejected the stale row. The buyer received zero confirmations in three runs versus one on the control. No misdelivery demonstrated. | Validate recipient, template, order and delivery identity and allowed delivery transitions. Preserve the mailer's ownership check. Test pending, sent, stale, missing and conflicting rows through two restores. Deliver exactly once to the right buyer or refuse the contradiction. |
| Historical refund audit, COM-11, ADM-5 | Migration 0029 aligned ordinary 3–5 ms differences and preserved a different actor and a large time difference. Of two same-actor decisions exactly 10,000 ms from their own audits, it rewrote one. Neither 10,001 ms case changed. Floating-point Julian days violate the stated strict boundary. | Obtain approval for the historical normalization rule, retain evidence of original times and use exact units. Verify both directions at 9,999, 10,000 and 10,001 ms for several dates, ambiguous audits, missing actors and contrary outcomes. Never silently rewrite an unproved decision. Preserve applied migrations. |

**Structural limitation.** The seal protects the captured data. It cannot prove that the database supplied every required relationship. `worker/src/lib/commerce-ledger.ts:189–217` checks existing requests against audit entries but allows orphan decisions and treats absent grants as revoked. Lines 270–330 compare selected copy fields, 359–444 assume a paid copy already has its grants and 487–496 retain existing notice recipients. Confirmation compares payment evidence and then updates status (`commerce-store.ts:221–232,347–352`). Owner approval can create a missing grant (`routes/admin-commerce.ts:177–207`). The records model checks that active access implies a paid order, but the reverse obligation for an eligible purchased line also matters. More seeds alone cannot establish it.

Require a source, ledger, copy and resulting-state comparison with explicit allowed transitions and known omissions. For each unsupported conflict, show an atomic refusal with all rows and epoch unchanged, including no new mail, audit success or session changes. For permitted histories verify the buyer and staff views, durable restrictions, actual access and delivery counts after a second restore. Keep the existing signature, replay, dispute, hold, product, passkey, audit, privacy and isolation tests. Reproduce these failures on this freeze before accepting a replacement. Require updated runbook, complete fingerprints and a fresh independent review.

### MP30B evidence

- Detached local clone without remotes. Verified the [complete freeze](#mp30a-frozen-files), all ten package checksums, check log, base, tree, inventory, 119 raw files and ZIP entries, 119 normalized blobs, deletion, 26 changes since 29A and 42 exclusions. Local reviewer material is in `.wrangler/accept30b/` with `SHA256SUMS`. See `reviewer.txt`, `continuity.txt`, `upgrade.txt` and the corresponding fixtures. Six new outcome failures and two intact controls. Staff recovery fixtures use the project's authorized-role harness. They do not exercise physical passkeys.
- All 11 unchanged MP29B reviewer tests passed. Restricted replacement and approval both returned 422, access 403. Stale or absent reviewed evidence returned 409 without approval or mail, identical retry allowed one decision. All three terminal snapshots retained buyer and checkout, visible chargeback and one notice. Changed refund time or actor stopped apply. Another 100 histories and the coverage check passed. Permanent tests exercise these outcomes. Requiring reviewed versions, valid audit fixtures, a clean pending row and rejecting v6 agree with the contract. The adapted earlier fixtures are supporting evidence only. No credit for skipped, restricted or unperformed checks.
- Windows x64 Node 22.24.0, offline locked install. The third default `npm run check` exited 0 with typecheck, lint, syntax, build and 1,494/1,494 across 108 files. Seven previously documented `inputGateBroken` lines recurred. Both Chrome 159.0.8154.59 labs passed. Local production bundle and route isolation passed, including absent hosted identity, commerce, schedules and operator tooling. Asset policy verified 71 files. Two default runs failed on concurrent Windows rename of `dist/hosted-pages.json` at `scripts/build-hosted-pages.mjs:56`. All 1,494 passed with three workers. Make the default Windows check reliable and demonstrate repeated clean runs without concurrent writer failures.
- Local Wrangler applied 0001–0029, replayed empty and exercised the local v7 command. A changed, resealed ledger failed against the separately noted seal, the original applied once and replay failed. Five independent populated upgrade copies preserved all other fields and passed integrity and foreign-key checks. The final SQLite scan covered 143 local files including 131 populated databases across repeated runs, all clean for integrity and foreign keys.

### Remaining gates

**B. Hosted verification.** Protected preview, Access and identity providers, Turnstile, Resend, physical passkeys, approved Tebex test store, signed resends, lookup consistency after partial refunds and disputes, checkout, reconciliation, buyer mail and actual delivery and revocation. Local doubles establish none of these.

**C. Operations.** All [eight recovery controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) remain open, including hosted tooling, exclusive epoch, traffic closure, independent backup and seal, account and product reconciliation, rollback and provider proof. A missing readable source or unverified history keeps commerce closed.

**D. Owner and legal.** Blocking reassignment of restricted missing buyers passed the safety case. The proposed permanent settlement or refund in Tebex and changes to historical decision times still require an owner decision. No refund authority follows. Address legacy exposure immediately. Require seller, payment, tax, support, wording, privacy, retention, licence and delivery approvals. Separate acceptance, checkpoint, develop publication and release decisions remain closed. Preserve [both historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026), remote-write guards and open PR #1. No implementation or remote changes.

**E. Launch boundary.** The [main board](TASK_TRACKER.md#main-master-task-board) separates unbuilt mandatory MVP 11–12, remaining security work, hosted acceptance and release from deferred enhancements. No new feature is a condition of this local review.

---

## MP30A implementation handoff

17 December 2026 · Windows x64 Node 22.24.0 · local `develop` · **HOLD for independent review.** Implementation only, tree `57ae7f558c1d3cfc8109e9a95b0aa411bc4bec59` on `dc6c14d`. No commit, push, deployment, hosted migration, provider activation, live payment or spending. The [MP29B disposition](#mp29b-independent-disposition), the rejected 29A record and the [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain in force. `.wrangler/28a/freeze/`, `.wrangler/29a/freeze/` and the reviewer evidence are unchanged. A copy of the files before editing is in `.wrangler/30a/before/`.

### MP30A recovery contract

MP25C to MP29B each found another fact that a restore lost or changed. So 30A states one rule and checks all recorded facts against it:

> **What is recorded about an order comes back exactly, or the order stays closed and nobody can build something else in its place. If the copy, the ledger and the audit do not agree, nothing is applied.**

Assessment of the design: it can meet this rule without a new architecture. The ledger, the seal, the data epoch and the single transaction stay. The gaps came from comparing a list of chosen facts. The comparison now covers every recorded fact in the matrix below. A narrower procedure or hosted controls alone would not have closed them, because all four were reproducible in the local code.

### MP30A corrections

| MP29B finding | Implemented and exercised locally |
| --- | --- |
| A. Missing buyer (COM-5/6/11, ADM-5, DEL-2) | If the missing buyer had lost access or had a decided refund request, the order gets a second issue, `restore_buyer_restricted`, that names product, request, outcome and time. Nobody can be named as its buyer: not by staff, not by a later event with a checkout, and not in the database itself (0029), also after the issue is resolved. It can only be settled in Tebex and closed. The decisions stay in the staff record through further restores. An order without such a record can still get its buyer as before. |
| B. Reviewed evidence (ADM-5, COM-5/6, DEL-2) | Every decision on an order must name the evidence version that was read. Missing or old: 409, nothing changes. The passkey confirmation must have its own record of the version, and reviewed, confirmed and saved version must be the same. The staff page already sent it. |
| C. Closed orders (COM-4/5/6/7) | A closed order on an older copy gets the buyer, checkout, amounts and lines that became known later. Its final status, revoked access and history stay. The buyer sees it and is told once in all. Other facts on a closed order stop the restore like on any other. |
| D. Refund decisions (COM-11, ADM-5) | Request, order, customer, submission time, outcome, person and time are compared with the copy, and the ledger itself with its audit rows. Any difference stops `apply` with every row and the epoch unchanged. `take` refuses a database that contradicts its audit and closes nothing. A row and its audit entry now carry one time. If the account of the person no longer exists, the audit still names it. |

**Found with the same rule, and corrected:** access that staff had revoked came back with the time of the restore as its revocation time. It keeps the original time now. A staff decision in the copy that differs from the ledger, access that is revoked only in the copy, another order date, and a ledger in which something staff removed or closed is open again are refused.

Ledger version 7. Forward migration `0029_recorded_restrictions.sql` adds one trigger and aligns the time of old refund decisions with their audit row, if both name the same decision and lie less than ten seconds apart. 0001–0028 are unchanged. No role, route, page or dependency was added. Sign-in code is unchanged. Staff authority is narrower.

**Owner decision, 17 December 2026: not approved as a permanent commercial policy.** Approved is only temporary fail-closed protection for disputed, uncertain or unverifiable orders. Legitimate customers must keep a fair resolution without permanently losing purchases or refund rights. See the [proposed replacement](#mp31-customer-and-financial-protection), which also corrects the statement below that no proof of the same person exists. Background: the 29A runbook allowed naming another account of the same person for a missing buyer. That text came from the implementer of 29A. No separate owner approval of it was found. That stays possible only if no access was removed and no refund request was decided. Otherwise the order ends with a refund in Tebex. MP29B allowed this choice ("or refuse reassignment"). The alternative is to carry the restrictions over to another account. It needs proof that both accounts are one person, and no such proof exists in the system.

### MP30A invariant matrix

*Records* is `commerce-recovery-records.test.ts`, *records model* is `commerce-recovery-records-model.test.ts`, *copies* is `hosted-recovery-records.test.ts` (node, real older database files). The names of the earlier files are in the [29A list](#mp29a-recovery-invariants), whose tests all still run.

| Recorded fact | Returned exactly | If copy and ledger differ | If it cannot be returned | Permanent evidence |
| --- | --- | --- | --- | --- |
| Order ID, date, transaction | Yes | Refused | – | Records 3, invariants |
| Buyer and checkout | Yes, also on a closed order | Refused | Order closed without a buyer, issue names the account | Records 1 and 3, copies, records model |
| First payment: amounts, currency | Yes, also on a closed order | Refused | – | Records 3, invariants |
| Final outcome | Yes, never reopened | Refused | – | Records 3, lifecycle matrix |
| Products of the lines | Yes | Refused | Closed, `restore_product_missing` | Lifecycle, copies |
| Access, and its revocation with time | Yes | Refused if revoked only in the copy | Closed, nobody can be named | Records 1 and 4, records model |
| Refund request and its decision | Yes, without the customer's words | Refused | Closed, nobody can be named | Records 4, copies, staff |
| Staff decisions: person, time, outcome | Yes, as `commerce.restore.decision` | Refused | Account ID kept in the audit | Records 4, copies |
| Handled events, weighed and accepted refunds, disputes | Yes | Refused if unknown to the ledger | – | Invariants, model |
| Evidence version | Not carried, made new by the restore | – | Every earlier confirmation is void | Staff, browser journey |
| Emails and their delivery IDs | Yes, told once in all | Refused if unknown to the ledger | `restore_notice_unknown` | Lifecycle, copies, records model |
| The ledger as a whole | Sealed, 16 lists, agrees with its audit | Refused | Commerce stays closed | Lifecycle, records 4 |

### MP30A verification

Logs are local in `.wrangler/30a/logs/`. Counts overlap. Synthetic providers and disposable databases only.

| Check | Result |
| --- | --- |
| `check1.txt` | One full `npm run check` after the last change, exit 0. Both TypeScript projects, lint, syntax, build, **1,494/1,494 tests in 108 files, none skipped**, then both browser labs with Chrome 159.0.8154.59. Includes the Chrome journeys on the local preview bundle. Seven [known inputGateBroken lines](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines). No source file changed during it (`pre-check.sha`). |
| New tests | 129: 41 records, 71 records model (70 fixed random histories and a coverage check), five on real older files with two restores, 11 for staff decisions with real passkey confirmations, one Chrome journey. |
| Negative control | The same files on an export of the rejected tree `44749bd8`: **52 of 147 fail**, for all four findings (`control.txt`). Some fail on the message or the missing ledger field, the findings also on their outcome. |
| Wider model run | 750 other histories passed. Disposable. Run before the last check was added to the ledger. |
| MP29B fixtures | `boundary29` and `staff29` unchanged on an export of the frozen tree: **11/11**. On 29A five of them failed. |
| Older reviewer fixtures | Unchanged, 8 of the 30 fail and 9 are skipped, because they decide on an order without naming the evidence. That is what finding B forbids. With only that field added in the disposable copy (`adapt.py`), and with `paths29`, all pass: **133/133** (`reviewer-unchanged.txt`, `reviewer-adapted.txt`). |
| Migrations | Fresh 0001–0029 and an empty replay (`fresh1.txt`, `fresh2.txt`). 0029 on copies of 416 populated databases (1,558 orders, 40,663 rows) changed nothing but the time of 99 of 106 refund decisions, each to its audit time. Three decisions do not match their audit. They are the falsified copies of the MP29B reviewer and are refused (`populated.txt`). |
| Integrity | `integrity_check` and `foreign_key_check` are clean on those 416 copies and on 37 databases of the final run (`integrity.txt`). |
| Isolation and assets | Dry runs: preview 2071.08 KiB, gzip 398.07 KiB. Production 890.58 KiB, gzip 153.62 KiB, byte-identical to 29A, without commerce, Tebex or staff code. Types current. 71 assets verified. 22 references over 100 commits, no mixed or reused stamps. |

### MP30A changed expectations

| Test | Change | Why it still fits the approved rules |
| --- | --- | --- |
| Guards, correctness, remediation, staff, invariants, model and the node helper | Decisions send the evidence version they read | Required by finding B. Assertions unchanged |
| Four migration tests, `test-identity.mjs` | 29 migrations | One forward migration was added |
| `hosted-commerce-recovery` | Ledger version 7, version 6 refused | Version 6 lacks the submission time of open requests |
| `commerce-recovery`, `commerce-recovery-lifecycle` | Decided requests have their audit entry | They wrote a decision without one. The product cannot, and such a database is refused now |
| `commerce-recovery-invariants` | A request set back to open has no decider | It wrote a half-decided row by hand |

### MP30A limits

**A. Confirmed local defects:** none known after this run. That is the implementer's view, not acceptance.

**Structural limits of any restore with this design.** Each one ends closed, not open:

- An order of a buyer newer than the copy cannot be returned to that buyer, because accounts are not in the ledger. With a removed access or a decided request it can only be settled in Tebex.
- An undecided refund request newer than the copy does not come back. The customer can send it again.
- A contradiction between copy, ledger and audit has no override and no repair tool. Another backup is the way out. If the live database contradicts itself, there is no ledger at all.
- A copy that still has a buyer whom an earlier restore lost is refused by the later ledger.
- Access that staff gave without an order is revoked again with the time of the restore.
- If the live database cannot be read, there is no ledger and commerce stays closed.
- Nothing inside a restored database shows a restore made outside the procedure.

**B. Real providers:** Tebex resends, lookups after partial refunds and disputes, Google, Discord, Resend, Turnstile and Cloudflare Access. Nothing here shows what they do.

**C. Hosted restore and operations:** the ledger tool is local only. The [eight hosted controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) are neither approved nor verified.

**D. Owner, legal and product rights:** see the [main board](TASK_TRACKER.md#main-master-task-board).

### MP30A frozen files

The reviewer package is in `.wrangler/30a/freeze/`. `inventory.tsv` lists all 120 changed paths: 62 additions, 57 modifications and one deletion, `js/pricing.js`. The raw and normalized manifests cover the 119 present files. `from-29a.tsv` lists the 26 changes from the rejected tree. `not-included.txt` names 42 documentation and unrelated paths. The shared index stayed empty.

| Item | Fingerprint |
| --- | --- |
| Accepted base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Reproduced Git tree | `57ae7f558c1d3cfc8109e9a95b0aa411bc4bec59` |
| SHA-256 of candidate.patch | `edbb7b9771c847bfc42aca72f56a6a9a8fa9290b39a8774bdf9a25577f2e49ef` |
| SHA-256 of raw.sha256 | `41b3c55f46cbb3ae21de095a1025f2b9e801eedce4bd2845dd3637f1c9368c29` |
| SHA-256 of normalized.sha256 | `e01a50fd3c9d283f3272d5c007a6fa0faeb6bbaae5717e0d1e2ed5cb85292e51` |
| SHA-256 of SHA256SUMS | `a12db69aad478aca9f038015e75257c827d445aba5fa11ca31d917c01d9a6477` |
| SHA-256 of check1.txt | `e4aa9ecf6481a466ac9a59ef0f10c3ab2700f4f0d6f2a6718fb702ddd4c204c7` |

### MP30A reviewer assignment

**Appointment, 17 December 2026.** The owner appointed a fresh, eligible Codex session as independent reviewer of MP30A. The appointment takes effect only when that session confirms its independence in its report: it is new and was not resumed or forked from an earlier session of this project, the owner started it directly, and it had no part in implementing, correcting, coordinating or committing any candidate below. If one answer is no or unknown, it stops. **Eligibility is not confirmed yet.** Authorized is independent local review only. No commit, push, deployment, remote migration, provider activation or production release. The remote-write guards stay on and the frozen files stay unchanged. Reviewer fixtures and evidence belong in a disposable copy and `.wrangler/accept30b/`.

For an owner-appointed reviewer who had no part in 22B, 24A, 25A, 25B, 26A, 27A, 28A, 29A or 30A. The implementer replayed the patch in a second temporary index. That is a self-check, not acceptance.

1. Verify `SHA256SUMS`, apply the patch to a separate clean copy of the base, and compare tree, blobs and raw files. Stop on any discrepancy.
2. Repeat the four MP29B findings with your own fixtures. Then run the full check on Windows Node 22.24.0 with working browser suites.
3. Challenge the rule, not only the cases: take any row of the [invariant matrix](#mp30a-invariant-matrix), change that fact in the copy, the live database or a resealed ledger, and expect an exact return or a refusal without changes. Try every way to get an order with a lost buyer open again. Use other seeds for the records model.
4. Review 0029 with its time alignment, the changed expectations, and the narrowed rule for naming a buyer.
5. Judge whether each limit is rightly local, hosted or the owner's. Record GO or HOLD here. Acceptance, checkpoint and publication remain separate owner decisions.

---

## MP29B independent disposition

**HOLD · 17 December 2026 · MP29A tree `44749bd86924dd0dd90cc86449006af72bf837e3` on `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`.** The owner explicitly confirmed eligibility and appointed the returning MP28B reviewer session for MP29B local review only. Its previous work was independent fixtures and findings. It had no implementation, remediation, coordination or checkpoint role in MP22B, 24A, 25A, 25B, 26A, 27A, 28A or 29A. All four original MP28B cases passed. Five further tests failed across four requirements.

### MP29B correction assignment

**A. Confirmed local blockers.** Assign one local correction on the accepted base. Preserve both freezes and reviewer evidence. Add permanent business-outcome tests that fail on MP29A and pass on the replacement. Use forward migrations if needed. Return one frozen tree with complete fingerprints, updated recovery instructions, green Windows checks and a fresh independent review. Keep COM-4/5/6/7/11, ADM-5 and DEL-2 open.

1. **Keep revocations and request decisions when a buyer is missing (COM-5/6/11, ADM-5, DEL-2).** A direct sale had a denied request and a staff-revoked grant. With the buyer present, both survived. On a real copy from before registration, the intact ledger produced `restore_buyer_missing` and access was 403. Following the runbook's same-person option, a synthetic owner named a replacement account and separately accepted the order. Both actions returned 200. Access became 200 on a new grant, the denial was absent and a second request returned 201. The fixture treats both logins as one shopper. It did not prove real identity or file delivery. See `worker/src/lib/commerce-ledger.ts:363–369,403–411,435–442` and `worker/src/routes/admin-commerce.ts:177–207,215–239`. Retain the restrictions by order and line, or refuse reassignment or reopening when they cannot be preserved. Test revocation alone, approval and denial alone, and combined outcomes across two restores. Require no replacement active grant for revoked access, no duplicate request, consistent staff and buyer records, no misleading mail, and audit of permitted actions.

2. **Require the evidence reviewed by the owner (ADM-5, COM-5/6, DEL-2).** With the staff session, Access and passkey harness, the owner read a USD 1.37 hold. A USD 3.02 refund arrived before confirmation. Including the old page version returned 409 as required. Omitting it under the supported API contract returned 200, activated access, wrote one approval and queued reopening mail. The current screen supplies the version. The API's optional field leaves the documented rule unenforced for older callers (`worker/src/routes/admin-commerce.ts:151–177,196–205`, migration 0028). Require a verifiable match between the reviewed evidence, confirmation and committed state. Reject missing or stale evidence without changing access, hold, approval audit or mail. Test a new event or issue before proof, after proof and during save, plus an identical retry and one fresh successful review. Preserve action, target, session, expiry and single-use checks.

3. **Complete a terminal order's history without reopening it (COM-4/5/6/7).** A signed dispute loss arrived without checkout metadata before the original completion. The source learned the buyer and checkout from completion. On copies before both events and after both, the buyer saw HTTP 200 and received one chargeback notice. The intervening copy stayed charged back but retained null buyer and checkout after apply and identical retries. The buyer got 404 and no notice. The update excludes terminal rows at `worker/src/lib/commerce-ledger.ts:321–326`. Restore verified missing facts while preserving final status and refusing conflicts. Test all three snapshot positions, replay and second restore. Require matching order, buyer, checkout, amounts, lines and history, zero access and one delivery for pending mail, none for mail already sent.

4. **Preserve who decided a refund request and when (COM-11, ADM-5).** In two deliberately contradictory synthetic backups the request ID, order, buyer and outcome were identical. Changing just the decision time or just the actor did not stop apply. A subsequent ledger carried the different time or an actor inconsistent with the audit. These are controlled conflict cases. No spontaneous database corruption was observed. See `worker/src/lib/commerce-ledger.ts:228,256–265,403–411`. Refuse conflicts in recorded decision facts atomically, leaving the prior epoch and rows intact. Verify exact original times and available actor against the audit after repeated restores, including matching, pending and pre-request copies and an unavailable actor. Preserve privacy, duplicate refusal and unchanged payment and grant status.

### MP29B evidence and remaining gates

- Reproduced the [submitted fingerprints](#mp29a-frozen-files) in a clean detached clone with no remotes. All ten package hashes, full log, patch, base, tree, 116 paths (58 additions, 57 modifications, one deletion), 115 raw files, ZIP members and normalized blobs, 20 changes from MP28A and 42 exclusions matched. Shared index empty.
- Windows x64 Node 22.24.0, offline locked install. `npm run check` exited 0 with both typechecks, lint, syntax, 71 assets, 1,365/1,365 in 105 files and both Chrome 159 labs. Seven known `inputGateBroken` diagnostics. Local bundle and route tests kept hosted identity, commerce, Tebex and scheduling out of production and provisioning out of both bundles. No deployed state checked.
- All 30 unchanged MP26B–28B tests passed, including buyer conflicts, changing evidence during confirmation, the later refund hold and both request snapshots. Reviewed the 13-state matrix, invariant, copy and model tests and submitted negative controls. A further 90 histories of 17 steps with different seeds and amounts passed with and without restores. The model's single-buyer histories do not cover the failures above. Final focused rerun had six passing and five failing tests. Accept the migration counts, v6 and 16-list checks, upgraded fixture data and refusal of pre-win confirmation. The missing page version remains a blocker.
- Fresh local 0001–0028, empty replay and separate seal check passed. A changed and resealed ledger failed against the independently recorded seal. The original applied once. Three populated 0027 upgrades preserved 217 existing rows. Standalone SQLite integrity and foreign keys passed on 69 databases, 63 populated. Reviewed the supplied backfill results and two known contradictory prior test copies. Refusing a contradictory source before closing it is appropriate. Keep traffic closed until the contradiction is resolved. No credit for restricted, skipped or unperformed checks.
- Local evidence in `.wrangler/accept29b/` includes `verify.py`, `check.txt`, `replay.txt`, `decisions.txt`, `confirm.txt`, `upgrade.txt`, `integrity.txt` and `command.txt`. Counts overlap. Use the final reviewer files from `fixtures/` under `worker/test/` in a disposable copy. Run `vitest run --no-file-parallelism boundary29.test.ts staff29.test.ts --reporter=verbose --silent=false` to reproduce all five failures. Only synthetic fixtures were used.
- **B. Hosted verification** remains open for protected preview, real identity, Access, Turnstile and mail, Tebex test-store event, lookup, monetary and delivery behavior, and exact push and PR CI after authorized publication.
- **C. Operations** require credential containment, branch and deployment isolation checks, all [eight restore controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore), protected rehearsal and verified rollback. [Setup step 8](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) matches 0028/v6. No hosted restore was performed.
- **D. Owner and legal** decisions include channel, disclosures, terms, privacy, refund policy, product provenance, provider approvals, Phase 4J and separate acceptance, checkpoint, publication and release gates. Preserve [both historical gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026). Leave PR #1 open and remote-write guards enabled.
- **E. Deferred** coupons, subscriptions, CMS, larger quantities and expanded dashboards have no bearing on this disposition.

---

## MP29A implementation handoff

17 December 2026 · Windows x64 Node 22.24.0 · local `develop` · **HOLD for independent review.** Implementation only, tree `44749bd86924dd0dd90cc86449006af72bf837e3` on `dc6c14d`. No commit, push, deployment, hosted migration, provider activation, live payment or spending. The [MP28B disposition](#mp28b-independent-disposition), the rejected 28A record and the [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain in force. `.wrangler/28a/freeze/` and `.wrangler/accept28b/` are unchanged. All working files matched the 28A manifest before editing. A copy is in `.wrangler/29a/before/`.

### MP29A corrections

| MP28B finding | Implemented and exercised locally |
| --- | --- |
| A. One buyer for one order (COM-4, DEL-2) | `apply` compares what never changes once it is recorded: buyer, checkout, first payment and final outcome of every order, with or without an access record. A difference stops the restore with every row and the epoch unchanged. An order without a buyer still gets the recorded one. A ledger that contradicts itself about a buyer or product is refused even with a fitting seal. `take` refuses such a database before it is closed. |
| B. A decision covers only what its owner saw (ADM-5, COM-5) | Each order has an evidence version that changes with every counted payment event and every issue. The staff screen sends the version it showed, the passkey confirmation records the version of its moment (0028), and the save needs both to be current in the same transaction. Otherwise it answers 409 and changes nothing: no access, audit row or mail. A buyer who is suspended meanwhile stops it too. |
| C. An accepted refund stays accepted (COM-5) | The accepted amounts are now recorded. Before, acceptance was inferred from "no hold right now". The full amount from a lookup after an acceptance raises `reconcile_mismatch` and changes nothing, during a later hold, a dispute and repeated restores. Without an acceptance it is final as before. A signed full refund is final once. |
| D. A decided refund request comes back (COM-11, COM-4) | Ledger version 6 carries order, buyer and submission time. A copy from before the request gets the original request ID with decision, time and available actor. The customer sees the decision and gets 409 on a second request. The customer's own words are replaced by a fixed note. Payment and access do not change. |

**Found by checking the contract as a whole, and corrected:** an old chargeback answer from a lookup could reopen a won dispute while a refund was held. Nobody could then settle it, because staff cannot close a dispute. The same rule as for refunds now applies, inside the write itself. An order whose buyer account is newer than the copy now gets its own issue, `restore_buyer_missing`.

Forward migration `0028_decision_evidence.sql` adds one column with a backfill, one view, one table and one trigger. 0001–0027 are unchanged. No role, route, page or dependency was added. Staff authority is narrower. Sign-in code is unchanged: the new trigger only records a fact when a commerce confirmation for an order status is saved.

### MP29A recovery invariants

The evidence for each is permanent. Files are in `worker/test/workers/` unless marked node. *Invariants* is `commerce-recovery-invariants.test.ts`, *model* is `commerce-recovery-model.test.ts`, *lifecycle* is `commerce-recovery-lifecycle.test.ts`, *copies* are `hosted-recovery-identity.test.ts` and `hosted-recovery-lifecycle.test.ts` (node).

| Invariant | Evidence |
| --- | --- |
| Buyer and order ownership | Invariants, finding 1. Copies: another account, no buyer |
| Transaction, checkout and order identity | Invariants: another checkout. Lifecycle matrix: same IDs after one and two restores |
| Product and package attribution | Lifecycle, MP27B finding 2. Copies: direct sale on three copies |
| Amounts and currencies | Invariants: another payment. `commerce-correctness.test.ts` |
| The same outcome whatever the order of events | Model: 60 fixed histories of 12 steps, each with and without restores |
| Owner decisions are kept, and cover only what was seen | Invariants, finding 2. `commerce-staff.test.ts` with real passkey confirmations |
| Refunds and disputes stay consistent | Invariants, finding 3. Model. Lifecycle, MP27B finding 1 |
| Access granted, suspended and revoked | Checked after every step of the model, and in every matrix row |
| Emails and delivery identity | Lifecycle matrix, `hosted-commerce-recovery.test.ts` (node) |
| No duplicates | Model repeats events. Invariants, finding 4: one request, 409 on a second |
| Complete money and audit records | Invariants, findings 2 and 4: audit counts. Lifecycle: staff record |
| Only a whole, consistent ledger | Lifecycle, MP27B finding 4: 16 lists. Invariants: self-contradiction |
| Ready to restore, and closed if something is missing | Lifecycle, MP27B finding 3. Invariants: refusals leave every row unchanged |
| Authorization | `commerce-staff.test.ts`, `commerce-routes.test.ts` |
| Unfinished functions stay out of production | Production bundle test in `hosted-workerd.test.ts` (node) |

### MP29A verification

Logs are local in `.wrangler/29a/logs/`. Counts overlap. Synthetic providers and disposable databases only.

| Check | Result |
| --- | --- |
| `check1.txt` | One full `npm run check` after the last change, exit 0. Both TypeScript projects, lint, syntax, build, **1,365/1,365 tests in 105 files, none skipped**, then both browser labs with Chrome 159.0.8154.59. Includes the Chrome journeys on the local preview bundle. Seven [known inputGateBroken lines](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines). No source file changed after it began (`pre-check.sha`). |
| New tests | 101: 32 invariants, 62 model, five on real older database copies, one with real passkey confirmations, one for the 0028 backfill. |
| Negative control | The same invariants, model and copy tests on an export of the rejected tree `1327fb3`: **34 of 99 fail** (`control.txt`). Some fail because a field or ledger list is missing there, and two only because a closed order keeps its hold flag. The four findings fail on their outcome. The control replaces the new column with a constant so that the files load. The first version of the model passed on that tree. It now keeps its own record of what was accepted and won, and finds both lookup defects there. |
| Wider model run | 800 other histories of 18 steps passed (`model-wide.txt`). Disposable, not in the freeze. Run before a last change to one error message. |
| Reviewer fixtures | All MP28B, MP27B and MP26B files, unchanged (`reviewer-fixtures.sha256`), on an export of the frozen tree: **30/30** (`reviewer.txt`). Four of the 12 MP28B tests failed on 28A. |
| Migrations | Fresh 0001–0028 and an empty replay (`fresh1.txt`, `fresh2.txt`). 0028 on copies of 234 populated databases (885 orders) left every existing value unchanged, and the accepted amounts match a separate calculation (`populated.txt`). |
| Integrity | `integrity_check` and `foreign_key_check` are clean on those 234 copies and on 123 local databases with 0028 (`integrity.txt`). |
| Isolation and assets | Dry runs: preview 2069.92 KiB, gzip 397.67 KiB, production 890.58 KiB, gzip 153.62 KiB, with no commerce, Tebex or staff code in production. Types current. 71 assets verified. `stamps.txt`: 22 references over 100 commits, no mixed or reused stamps. |

Two of the 234 databases hold a sale without a recorded product but with access to one. The rejected MP27A code left them in its own tests, and no deployed version ever ran it. `take` refuses them now and closes nothing. There is no tested repair for such a database.

### MP29A changed expectations

| Test | Change | Why it still fits the approved rules |
| --- | --- | --- |
| Four migration tests, `test-identity.mjs` | 28 migrations | One forward migration was added |
| `hosted-commerce-recovery`, `commerce-recovery` | Ledger version 6, version 5 refused | An older ledger lacks facts that the checks need |
| `commerce-recovery-lifecycle`, whole ledger | 16 lists | `openRequests` was added |
| `commerce-recovery-lifecycle`, refund accepted before 0027 | The fixture also sets the new column | It writes the state by hand, as 0028 would leave it |
| `commerce-recovery`, decided request | The hand-written entry has order, buyer and time, and is removed from the open ones | Required by finding D. Every assertion is unchanged |
| `commerce-staff`, dispute hidden behind review | A confirmation from before the win gets 409, a new one 200 | Required by finding B. The old assertion let an earlier confirmation approve later evidence |
| `commerce-recovery-upgrade` | Compares the new column with the old one | Every other value is still compared |

### MP29A limits

**A. Confirmed local defects:** none known after this run. That is the implementer's view, not acceptance. Deliberate limits:

- The evidence version is optional for callers of the API. Without it the server still compares the version at confirmation and at saving, but cannot know that the page was older than the confirmation. The staff screen always sends it.
- An undecided refund request that is newer than the copy does not come back, because its text is not in the ledger. The customer can send it again. A copy whose open request was since replaced by another one for the same order is refused: use another backup.
- For refunds accepted before 0027, or before 0028 and held again since, no lookup that shows a refund decides anything. A person gets an issue.
- A conflict between copy and ledger has no override. Another backup is the way out.
- A buyer account newer than the copy cannot be restored. The issue names the account ID.
- The model uses one payment, one line and one buyer per history.

**B. Real providers:** Tebex resends, lookups after partial refunds and after disputes, Google, Discord, Resend, Turnstile and Cloudflare Access. Nothing here shows what they do. What Tebex leaves undocumented is treated as a question for a person.

**C. Hosted restore and operations:** the ledger tool is local only. The data epoch cannot show a restore made outside the procedure while some Worker uses an epoch the backup carries. The [eight hosted controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) are neither approved nor verified. Local database checks do not prove that a hosted restore is safe.

**D. Owner, legal and product rights:** payment channel, seller details, terms, privacy, product rights, branch protection, acceptance, checkpoint, publication and release, in the order of the [hosted handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026).

**E. Deferred:** coupons, subscriptions, CMS, quantities above one and wider dashboards. None is needed for this decision.

### MP29A frozen files

The reviewer package is in `.wrangler/29a/freeze/`. `inventory.tsv` lists all 116 changed paths: 58 additions, 57 modifications and one deletion, `js/pricing.js`. The raw and normalized manifests cover the 115 present files. `from-28a.tsv` lists the 20 changes from the rejected tree. `not-included.txt` names the same 42 documentation and unrelated paths as before. The shared index stayed empty.

| Item | Fingerprint |
| --- | --- |
| Accepted base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Reproduced Git tree | `44749bd86924dd0dd90cc86449006af72bf837e3` |
| SHA-256 of candidate.patch | `6d7d1758c5203293c52ee4a318268700262d34901185b1ab8b4d625668e6e2bd` |
| SHA-256 of raw.sha256 | `5ed94c5f453d36d3f9bead92bf2502506251aa450494d9ffb37758e39d6d0ff7` |
| SHA-256 of normalized.sha256 | `487ab03205b13a1dfa236a781cec5a6bcd04e39592608b54eca178ada85c8e84` |
| SHA-256 of SHA256SUMS | `1918bf2759461fdf6b59b5e09815d79924aea36b2186295ccd434412099eb206` |
| SHA-256 of check1.txt | `1ff0965f3a4aa0eb3f2a9f915984acaa0a098ecf7c126203c195886828268a36` |

### MP29A reviewer assignment

For an owner-appointed reviewer who had no part in 22B, 24A, 25A, 25B, 26A, 27A, 28A or 29A. The implementer replayed the patch in a second temporary index. That is a self-check, not acceptance.

1. Verify `SHA256SUMS`, apply the patch to a separate clean copy of the base, and compare tree, blobs and raw files. Stop on any discrepancy.
2. Repeat the four MP28B reproductions with your own fixtures. Then run the full check on Windows Node 22.24.0, with working browser suites.
3. Challenge the rules, not only the cases: change another permanent fact in a copy, let evidence arrive at each point between opening the page and saving, accept and hold refunds around disputes and restores, and write your own histories or seeds for the model.
4. Review 0028 with its backfill and trigger, the changed expectations above, and whether `take` may refuse a contradictory database.
5. Judge whether each limit is rightly local, hosted or the owner's. Record GO or HOLD here. Acceptance, checkpoint and publication remain separate owner decisions.

---

## MP28B independent disposition

**HOLD · 17 December 2026 · MP28A tree `1327fb3a2c82c2f21315222213f423d8181a2982` on `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`.** The owner confirmed eligibility and appointed this fresh Codex session for local review only. It had no implementation, coordination, correction or commit role in MP22B, 24A, 25A, 25B, 26A, 27A or 28A. Independence is at session level. The original MP27B reproductions pass. Four additional failures prevent acceptance.

### MP28B correction assignment

Assign **one local correction and replacement freeze** against the same base. Keep MP28A and the review evidence intact. Use forward migrations for schema changes. Keep COM-4/5/6/11, ADM-5 and DEL-2 open. Add a permanent regression for each failure, show it fails on MP28A and passes on the replacement, then return the complete fingerprints, runbook changes and Windows check for fresh independent review.

1. **Reject a conflicting order buyer before applying the ledger.** A deliberately inconsistent, foreign-key-clean copy had the direct order and unassigned line, a different existing buyer and no grant. The unmodified ledger named the original buyer. Apply advanced the epoch, kept the conflicting buyer and omitted the original grant. A separately confirmed owner decision returned 200 and activated access for the other buyer. This required a conflicting copy and an owner action. The permanent conflict test changes the grant's user, missing the case without a grant. See `worker/src/lib/commerce-ledger.ts:205–224,279–283,323` and `worker/src/routes/admin-commerce.ts:175–185`. Compare non-null buyer identities on the order itself. Reject conflicts atomically with every row and epoch unchanged. Test copies with and without grants, and retain the valid null-to-known attribution, original line, product and grant across remapping, replay and a second recovery.

2. **Prevent a stale decision from clearing a new refund.** After restore, a USD 1.41 partial refund held the order. A distinct USD 2.72 refund arrived after the status read during action-specific confirmation. Both amounts were recorded. The pending decision returned 200, cleared the hold, made access 200 and sent an open-again notice. Replay and lookup left it open. The assertion at `worker/src/routes/admin-commerce.ts:153–172,191–201` checks status, buyer and dispute but misses a change in the evidence revision while status remains review. Require the decision to match the evidence reviewed at commit. Changed evidence must leave access 403, the new hold intact and no successful approval audit or reopening mail. Require fresh review and confirmation. Test both arrival orders, ordinary duplicate delivery and exactly one successful fresh decision.

3. **Preserve an earlier refund decision during a later hold.** On USD 9.99, accept USD 1.17, receive a distinct USD 2.43 partial refund, restore, then look up the full USD 9.99. A first such lookup permanently refunded the order, revoked access and sent a refund notice. With the same lookup also made just before the second partial, the order stayed in review, suspended, with `reconcile_mismatch` and review mail. See `worker/src/lib/commerce-store.ts:243–253,287–300`. Under the [accepted-refund rule](PHASE5_COMMERCE_RUNBOOK.md#recovery-state-matrix), both schedules must keep the hold and raise the mismatch without terminal mail. Preserve the distinction between prior acceptance and a still-undecided first refund. Test repeated lookups, disputes and two restores. A signed full refund must still revoke once, and the ordinary full lookup without prior acceptance must retain its existing behavior.

4. **Carry decided refund requests across the backup boundary.** The same ledger and paid order on a copy with the pending request returned denied and refused resubmission (409). On a copy just before the request, one carried decision audit survived but the buyer saw no decision, could request again and received 201. The export lacks order and buyer linkage and apply only updates existing rows (`worker/src/lib/commerce-ledger.ts:116,360–363`, `worker/src/routes/store-commerce.ts:330–344,392–398`). Preserve approved and denied decisions, original request ID, order, buyer, decision time and available actor without copying private reason text. Verify customer and staff views, one decision audit, duplicate refusal and repeat recovery on copies before submission, pending and decided. Keep actual payment and access unchanged by the request decision. Retain the documented limitation for newer undecided requests.

### MP28B verification and scope

- Detached local clone, no remotes. All [frozen fingerprints](#mp28a-frozen-files), ten checksums, submitted full log, base, patch replay and tree matched. All 112 paths (54 added, 57 modified, one deletion), 111 raw files and ZIP members, 111 normalized blobs, 23 differences from MP27A and 42 exclusions matched. Shared index empty.
- Windows x64 Node 22.24.0, offline locked install and `npm run check` exited 0. Both TypeScript projects, lint, syntax, 71 assets, 1,264/1,264 tests in 102 files, no skips, both Chrome 159 labs and local bundle isolation passed. Seven previously documented `inputGateBroken` diagnostics. The seven unchanged MP26B/27B reviewer files passed 18/18 serially after a parallel rename failure. Only the completed run counts.
- Verified the [13-state matrix](PHASE5_COMMERCE_RUNBOOK.md#recovery-state-matrix) and 62 permanent lifecycle cases within the full check. The original accepted lookup before, during and after dispute, historical product on a partially attributed line, post-admission conflict closure and cut ledger cases passed. Additional controls covered two accepted amounts and an open dispute between restores, package changes on both sides, conflict retry and retake, and omitted post-backup evidence. The four failures above are from **12 additional tests, eight passed and four failed**. Synthetic stores and mail only. Timing and conflict tests use controlled fixtures. No claim of a naturally occurring inconsistent backup or a live provider outcome.
- Local 0001–0027 and empty replay, populated upgrade and the 0027 unknown-amount backfill passed. Standalone SQLite integrity and foreign keys passed on 74 local files, 68 populated. Operator check rejected a changed and resealed file against the separately noted seal. The original applied once. The permanent suite covers interrupted apply. The separate seal is enforced by the command. Preserve that boundary for any future hosted operator. Reviewed migration-count, fixture extraction, resealing and command expectations. Reused MP28A's 94-copy upgrade report, negative controls with their stated limitations, asset history and prior unchanged safeguard decisions. No credit for restricted probes, incomplete fixture attempts, unperformed mutations or remote checks.
- Evidence in `.wrangler/accept28b/` includes `verify.py`, `check.txt`, `prior-serial.txt`, `joint.txt`, `command.mjs`, `command.txt` and `integrity.txt`. Reproduce the four failures in a disposable candidate copy with the two reviewer files under `review/worker/test/{node/copies28.test.ts,workers/review28.test.ts}` using `vitest run --no-file-parallelism copies28.test.ts review28.test.ts --reporter=verbose --silent=false`. These files are outside the freeze.
- **Hosted providers** still need Tebex test-store replay, lookup, disputes and delivery evidence, real mail and identity verification. **Operations** require the [eight restore controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) and protected rehearsal. [Setup step 8](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) now matches 0027/v5. **Owner and legal** gates include payment channel, rights, disclosures, Phase 4J and separate acceptance, checkpoint, publication and release decisions. **Deferred** coupons and subscriptions do not affect this decision. Keep [both historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) and PR #1 open. Keep remote-write guards enabled. No publication, hosted setup or release authorized.

---

## MP28A implementation handoff

17 December 2026 · Windows x64 Node 22.24.0 · local `develop` · **HOLD for independent review.** Implementation only, tree `1327fb3a2c82c2f21315222213f423d8181a2982` on `dc6c14d`. No commit, push, deployment, hosted migration, provider activation, live payment or spending. The [MP27B disposition](#mp27b-independent-disposition), the rejected 27A record and the [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain in force. `.wrangler/27a/` and `.wrangler/accept27b/` are unchanged. All working files matched the 27A manifest before editing. A copy is in `.wrangler/28a/before/`.

### MP28A corrections

| MP27B finding | Implemented and exercised locally |
| --- | --- |
| 1. An accepted refund stays settled through a later dispute (COM-4/5/6, DEL-2) | The refund amounts weighed against a payment are now kept with the order. A lookup that repeats them changes nothing before, during or after a dispute. The identity of a lookup refund no longer depends on the order status. Other partial amounts are a new hold, a signed full refund is final, and an open dispute stays closed to staff and lookups. |
| 2. The sold product returns with its access (COM-4, ADM-5, DEL-2) | The ledger restores the product of an existing line from the recorded sale, never from today's mapping. Another product, buyer, order or line on record stops the restore before any change. A product that the copy does not have keeps the order closed under the new issue `restore_product_missing`, with the instruction to refund in Tebex. |
| 3. Nothing is acknowledged after the ledger was taken (COM-4) | The database itself refuses late issues and refund requests, as it already did for events and staff changes. The sender gets 503 and tries again. Ordinary conflict reporting is unchanged. |
| 4. Only the whole ledger is applied (COM-4/5/6, DEL-2) | Version 5 ledgers carry a SHA-256 seal over their whole content. `take` prints it, the operator notes it apart from the file, and `apply` needs it. Missing, changed, repeated or added entries in any of the 15 lists are refused with the old epoch and all rows intact. |

Found while checking the lifecycle as a whole, and corrected: a product taken off sale after the backup came back on sale, and a package mapping removed later came back. Both now follow the current database. Nothing is published or mapped by a restore.

Forward migration `0027_recovery_evidence.sql` adds one column, a backfill and three triggers. 0001–0026 are unchanged. No role, route or customer text was added, and staff authority is not wider: one status decision and one buyer assignment are now refused that were possible before. The [recovery-state matrix](PHASE5_COMMERCE_RUNBOOK.md#recovery-state-matrix) lists the 13 states and their permanent tests. Operator steps: [restore instructions](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore).

### MP28A verification

Logs are local in `.wrangler/28a/logs/`. Counts overlap. Synthetic providers and disposable databases only.

| Check | Result |
| --- | --- |
| `check1.txt` | One full `npm run check` after the last change, exit 0. Both TypeScript projects, lint, syntax, build, **1,264/1,264 tests in 102 files, none skipped**, then both browser labs with Chrome 159.0.8154.59. Includes the Chrome journeys on the local preview bundle. Seven [known inputGateBroken lines](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines). No source file changed after it began (`pre-check.sha`). |
| New tests | 54 in `commerce-recovery-lifecycle.test.ts`: the matrix after one and two restores, and all four findings. Eight in `hosted-recovery-lifecycle.test.ts`, with real older SQLite copies under the preview bundle. |
| Negative control | The same 62 tests on an isolated export of tree `ccd77a2`: **20 fail**, in all four findings (`control.txt`). For the files to load there, a stand-in for the missing seal function was added to the export. Some fail only because the new column or ledger fields are missing. The matrix rows pass on both trees and guard against regressions. |
| Reviewer fixtures | All seven MP27B and MP26B files, unchanged (`reviewer-fixtures.sha256`), on a copy of this tree: **18/18** (`replay.txt`). Six of them failed in MP27B. Run before one last edit to a test file, which touches no product code. |
| Migrations | Fresh 0001–0027 and an empty replay (`migrations-fresh.txt`, `migrations-replay.txt`). 0027 on copies of 94 populated 0026 databases from earlier local runs left every existing column of every row unchanged and marked exactly the orders with an unclear refund (`populated.txt`). The upgrade test covers the same backfill permanently. |
| Integrity | Standalone SQLite `integrity_check` and `foreign_key_check` are clean on those 94 copies and on 19 further local databases, including recovered copies (`integrity.txt`). |
| Isolation and assets | Bundle tests in the full check keep hosted identity, commerce, Tebex and scheduling out of production, and provisioning out of both. Dry runs: preview 2069.02 KiB, gzip 397.37 KiB, production 890.58 KiB, gzip 153.62 KiB. Types current. 71 assets verified. `stamps.txt`: 22 references over 100 commits, no mixed or reused stamps. |

**Changed expectations.** Migration counts advance to 27. The operator-command test expects version 5 and the seal. Older tests that edit a ledger on purpose now seal it again. No behavioural assertion was relaxed.

### MP28A limits

**Remaining local engineering defects:** none known from MP27B or from this run. That is the implementer's view, not acceptance. Deliberate limits:

- A lookup that shows the full amount on an order the owner accepted raises `reconcile_mismatch` and changes nothing. Only a signed refund is final there. Refunds accepted before 0027 have no recorded amounts, so every later lookup that shows a refund asks a person.
- A product put on sale after the backup returns as it is in the backup. Accounts, checkouts, undecided refund requests, access given by hand and staff roles newer than the backup are not in the ledger. See [what a ledger cannot bring back](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore).
- The seal proves that a file is what `take` wrote. It protects only if it is noted apart from the file.
- If the source database cannot be read there is no ledger, and commerce stays closed.

**Hosted and owner prerequisites, not solvable locally:**

- **The data epoch.** Nothing inside a restored database can show that it was restored outside the procedure while some Worker still used an epoch the backup carries. This gap stays open until the [eight hosted controls](PHASE5_COMMERCE_RUNBOOK.md#hosted-controls-before-any-hosted-restore) are approved and verified. The main ones are the new epoch on all traffic before `take`, no older version, Version URL or schedule on the database, and an independently verified backup. [Step 8](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) now asks for 0027 and version 5.
- **Tebex.** Only a real test store can show that a resent event and a lookup repeat the same payment contents, and what a lookup shows after a partial refund.
- A hosted way to run the ledger tool, a hosted restore rehearsal, real mail, sign-in providers, CI, and every owner decision in the [hosted handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026). None was exercised.

### MP28A frozen files

The reviewer package is in `.wrangler/28a/freeze/`. `inventory.tsv` lists all 112 changed paths: 54 additions, 57 modifications and one deletion, `js/pricing.js`. The raw and normalized manifests cover the 111 present files. `from-27a.tsv` lists the 23 changes from the rejected tree. `not-included.txt` names the same 42 documentation and unrelated paths as before. The shared index stayed empty.

| Item | Fingerprint |
| --- | --- |
| Accepted base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Reproduced Git tree | `1327fb3a2c82c2f21315222213f423d8181a2982` |
| SHA-256 of candidate.patch | `29a9e7381b10ff489fb04d9f7f425841fdf2d51a0dce74399754dc3b619db42f` |
| SHA-256 of raw.sha256 | `a51bd8039a9619cb4544f7ebdfd067e71711ea24f4e7ac441203a8e7219641ea` |
| SHA-256 of normalized.sha256 | `532811bac509f25c34e7ca005b6c9504c5bf81c4d0ea54b4d2e3638455f72512` |
| SHA-256 of SHA256SUMS | `88c9d565ef19614fbe3bb7088cdb0867c04cd806885fbae8d03303a59e352206` |
| SHA-256 of check1.txt | `16005890ab482cca22f68898ea40b60d0c14e58029e0abc60cd75329b1f2c8f2` |

### MP28A reviewer assignment

For an owner-appointed reviewer who had no part in 22B, 24A, 25A, 25B, 26A, 27A or 28A. The implementer replayed the patch in a second temporary index. That is a self-check, not acceptance.

1. Verify `SHA256SUMS`, apply the patch to a separate clean copy of the base, and compare tree, blobs and raw files. Stop on any discrepancy.
2. Repeat the four MP27B reproductions with your own fixtures. Then run the full check on Windows Node 22.24.0, with working browser suites.
3. Challenge the matrix: several accepted refunds, a dispute between two restores, a changed product or mapping on either side, work under way while the database closes, and a ledger changed together with its seal.
4. Review 0027 and its backfill, the changed expectations, and whether each limit above is rightly local or hosted.
5. Record GO or HOLD here. Acceptance, checkpoint and publication remain separate owner decisions.

---

## MP27B independent disposition

**HOLD · 17 December 2026 · MP27A tree `ccd77a29c171efc16fa4f483c1c180ae66acabae` on `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`.** Both MP26B reproductions passed. Four additional recovery cases prevent engineering acceptance. The owner confirmed eligibility and directly appointed this fresh Codex session for review only. It had no implementation, coordination, correction or commit role in MP22B, 24A, 25A, 25B, 26A or 27A. Independence is at session level.

### MP27B correction assignment

Return **one corrected local freeze** against the same base for fresh independent review. Preserve MP27A and the review evidence. Use forward migrations only. Keep COM-4/5/6, ADM-5 and DEL-2 open. Each item below needs a permanent regression that fails on this tree and passes on the replacement.

1. **Keep a decided refund settled through a later dispute.** On a USD 9.99 order, the source handled a USD 2.17 partial refund by event and lookup. The owner accepted it and repeated the decision after recovery. Three pre-payment copies received the same intact ledger, signed opening and strictly later signed win. One identical lookup per copy ran before the dispute, during it or after the win. Only the middle case counted a second lookup event, reset the refund hold and ended in review with suspended access and a review email. The others ended paid and active. A separate USD 4.15 Worker case returned product access 200 / 403 / 200. `worker/src/lib/commerce-reconcile.ts:71–92` limits the prior-decision check by current status and includes that state in the lookup identity. Preserve consumed evidence across these transitions. Keep a genuinely new ambiguous refund on hold, a confirmed full refund terminal, and any unresolved dispute closed to staff and lookups. Verify access, audit and accurate mail after retries in all three schedules.

2. **Restore an attributed order line along with its grant.** A direct payment arrived before its package was mapped. After mapping, the owner assigned the buyer and separately approved the order. With the same ledger, snapshots before payment and after attribution both allowed a fresh decision with the same grant. The snapshot after mapping but before attribution restored the buyer and suspended grant, yet left the existing line’s product null. The status route refused approval (422) and the buyer was already assigned. See `worker/src/lib/commerce-ledger.ts:230–263` and `worker/src/routes/admin-commerce.ts:157–169,210–223`. Reconcile the verified historical line by identity, without substituting a current mapping or overwriting a conflict. Require matching order, buyer, line, product and grant, no early access, then one confirmed decision with audit and no duplicate mail. Keep unverifiable cases closed with actionable instructions.

3. **Close the source to late conflict records.** A signed same-ID completion with different contents passed admission. The fixture paused the database read, switched epoch and took the ledger, then resumed the request. It returned HTTP 200. The first ledger had zero conflict issues and a second take had one. A request starting after closure returned 503. The conflict path writes an issue outside the event batch (`worker/src/lib/commerce-store.ts:50–58,107–114`, `worker/src/routes/webhooks-tebex.ts:108–111`). Migration `0026_recovery_closure.sql:12–27` guards events and staff audit writes. Ensure a conflict is either captured before closure or refused for retry. Include other issue-only reconciliation writes, unchanged repeated takes and a retry on the recovered copy. Preserve ordinary conflict reporting without changing the original payment.

4. **Detect an incomplete ledger before opening an older copy.** In a controlled corruption test, removing just the handled refund event from a serialized v4 ledger passed `applyForRestore` on a pre-payment copy. The identical retry immediately undid the fresh decision and triggered another review email. The intact control remained active and silent. `worker/src/lib/commerce-ledger.ts:136–139,158–180` checks events known to the backup, which cannot detect a missing newer event. The omission was deliberate in the fixture. Normal exports retained the event. Verify completeness against a trusted record from the take before any apply effects. Reject missing, changed or duplicate entries with the old epoch and rows intact. Test the operator command, lost-file retake, interrupted apply and several restores.

Reconcile [hosted handoff step 8](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) with the [restore runbook](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore) before use. Step 8 still specifies 0025 and a v3 ledger. This candidate rejects v3. MP27A requires 0026 and v4. Document the replacement pair, full traffic switch to a never-used epoch before take, closure of sign-in and commerce, independent backup and ledger verification, revocation and purge reconciliation, account and staff checks, and verified rollback target. A refused epoch proves a single observation. A backup opened outside the procedure with its old configuration can still serve. Keep closed if the source or evidence is unavailable.

### MP27B evidence and limits

- Detached clone without remotes. All [submitted fingerprints](#mp27a-frozen-files), ten package checksums, full log hash, base and patch replay, tree, 107-path inventory, 106 raw files and archive members, 106 normalized Git blobs, deletion, 15 changes since 26A and 42 exclusions matched. Shared index empty.
- Windows x64 Node 22.24.0, offline locked install. Full `npm run check` exit 0 with 1,202/1,202 in 100 files and both Chrome 159 labs. Seven known `inputGateBroken` diagnostics. Separate reruns passed 18/18 previously skipped browser tests (nine per suite) and 230/230 focused tests in seven files. These counts overlap. Accept the launcher, narrow Escape focus change, migration counts and v4 command expectations within local scope. Retain the earlier expectation decisions and unchanged wording and asset evidence.
- Unchanged MP26B reviewer fixtures passed 6/6. Eight older copies covered both original findings and MP25C payment and mail boundaries, including reverse, concurrent and lookup-first replay. Original doubts stayed blocked, valid grants retained identity and only the genuinely pending confirmation was submitted once. The 32 new permanent tests passed. The submitted negative controls include both original outcome failures. The additional reviewer cases had six passing and six failing tests across four findings. Matching and conflicting completions, a distinct concurrent hold with exact notice content and delivery identity, epoch withdrawal, repeated recovery and ordinary closure controls were exercised. Mail windows in copy tests used synthetic counter resets. Budget and reserve tests ran separately.
- Local Wrangler 4.173.1 applied 0001–0026 with empty replay. Two populated 0025 copies preserved 93 and 94 rows across 62 tables each. Standalone SQLite integrity and foreign keys passed on both and on 57 local files including fixture copies. D1 quick and foreign-key checks passed. No credit for restricted D1 integrity checks. Types and 71 assets passed. Local dry-run source, content and route checks excluded hosted identity, commerce, Tebex and scheduling from production and provisioning from both bundles.
- Local evidence in `.wrangler/accept27b/` includes `verify.py`, `check.txt`, `browser.txt`, `focused.txt`, `prior.txt`, `findings.txt`, `integrity.txt`, migration and type logs. Reviewer fixtures are under `worker/test/{node,workers}` there, outside the clone. Reuse the corresponding paths in a disposable review copy. Synthetic providers and action-specific owner fixtures only. No credit for skipped attempts, restricted probes, unperformed mutations or live behavior.
- **Release remains closed.** Preserve [both authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026), remote-write guards and open PR #1. No acceptance, checkpoint or publication. [External gates](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) remain separate. Require containment, legal and product rights clearance, branch protection and current deployment isolation, separately authorized develop publication with exact push and PR CI, protected preview and hosted restore rehearsal, real identity and mail providers, owner enrollment, Tebex test-store evidence and delivery verification, Phase 4J and owner release approval. No remote settings or hosted results were verified here.

---

## MP27A implementation handoff

17 December 2026 · Windows x64 Node 22.24.0 · local `develop` · **HOLD for independent review.** Implementation only. No commit, push, deployment, hosted migration, provider activation, live payment or spending. The [MP26B disposition](#mp26b-independent-disposition), the rejected 26A record and the [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain in force. The 26A freeze and review evidence stay unchanged under `.wrangler/26a/` and `.wrangler/accept26b/`. All 105 working files matched the 26A manifest before editing. A copy is in `.wrangler/27a/before/`.

### MP27A corrections

| Item | Implemented and exercised locally |
| --- | --- |
| MP26B 1. An accepted refund stays accepted (COM-4/5/6, ADM-5, DEL-2) | The version 4 ledger carries every payment event and lookup answer already handled. The same refund then counts once, before, during and after the owner's new decision. A refund with another ID is still a new hold, and a full refund is final. One exception is deliberate: a known completion may come again to confirm an order that waits for it. It can open that order but adds no new doubt. |
| MP26B 2. One notice for the first real hold (COM-5/6) | A new unclear refund on an order that only waits after a restore is now recorded as a change of its own. It sets the event time, replaces an unsent confirmation and queues one review email. Both arrival orders end with the same status, hold, marker, issues, recipient and text. The marker clears once Tebex reports the payment or closes it, also while a refund blocks access. |
| Recovery lifecycle | Found while checking the rest, and corrected: an old chargeback or refund answer from a lookup could close a restored order for good. A second payment of the same basket could keep the first one closed. Resolved issues, decided refund requests and the record of staff decisions were lost. Payment events and staff changes under way were not stopped on a closed database. |
| Data epoch | `take` now needs the new epoch. It refuses until the running Worker has asked this database for it, and refuses any epoch used before. `apply` accepts only that epoch. |
| Focus after Escape | Found by the full check, not part of MP26B. In the account deletion dialog, Escape could leave a keyboard user without focus. The same line is in the accepted base `dc6c14d`. One condition in `js/auth-client.js` changed, no assertion. |

Forward migration `0026_recovery_closure.sql` adds one column and three triggers. 0001–0025 are unchanged. No role, route, provider call or customer text was added. Operator steps: [restore instructions](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore).

### MP27A verification

Logs are local in `.wrangler/27a/logs/`. Counts overlap. Synthetic providers and disposable databases only.

| Check | Result |
| --- | --- |
| `check1.txt` | One full `npm run check` after the last implementation change, exit 0. Both TypeScript projects, lint, syntax, build, **1,202/1,202 tests in 100 files, none skipped**, then both browser labs with Chrome 159.0.8154.59. Includes the Chrome journeys on the local preview bundle. Seven [known inputGateBroken lines](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines). An earlier full run (`check-before-focus-fix.txt`) also passed 1,202 tests but exited 1 in the identity lab, which led to the focus correction. |
| Browser startup | Chrome 159.0.8154.59 and Edge 159.0.4402.55 both start here. The 18 tests that were skipped in MP26B passed on the unmodified 26A tree (`browser-baseline-26a.txt`) and in the full check. The MP26B startup failure did not occur here, so its cause is unproven. A relative profile path does reproduce one. The launcher now makes it absolute and reports the browser's own output if it exits. `CHROME_PATH` selects another browser. No sandbox flag was changed. |
| New tests | 28 in `commerce-recovery.test.ts` and four in `hosted-commerce-recovery.test.ts`. The latter use real older SQLite copies from before the payment and before the mail, under the preview bundle, in both arrival orders, with a second restore. The owner's decision there uses the admin route with a synthetic confirmation. The passkey itself is covered in the browser suite. |
| Negative control | The same files against an isolated export of tree `91f4773`: 24 of 65 (`red-workers.txt`) and 7 of 8 (`red-node.txt`) fail. Both findings fail on their outcome: access lost again after the decision, and no review email. Some others fail only because the new ledger fields or functions are missing. The rest pass on both trees and guard against regressions. |
| Reviewer fixtures | The MP26B files `mixed26b`, `boundary26b` and `mp26b`, unchanged, on a copy of this tree: 4/4 and 2/2 (`reviewer-mixed.txt`, `reviewer-node.txt`). Run before the focus correction, which touches no commerce code. |
| Focus correction | Identity lab before: 8 failures in 13 runs, of which 3 in 6 on unmodified 26A. After: 10 of 10 passed (`focus/`). The trace logs show the cause. |
| Migrations and integrity | Fresh 0001–0026 and an empty replay (`migrations-fresh.txt`, `migrations-replay.txt`). 0026 on two populated 0025 databases from the 26A run left every row unchanged (`populated.txt`). Standalone SQLite `integrity_check` and `foreign_key_check` are clean on 11 local databases, including seven recovered copies (`integrity.txt`). The D1 binding allows only `quick_check` and `foreign_key_check`. |
| Isolation and assets | Bundle tests in the full check keep hosted identity, commerce, Tebex and scheduling out of production, and provisioning out of both. Preview dry run 2067.75 KiB, gzip 397.03 KiB. Types current. 71 assets verified. `stamps.txt`: 22 references over 100 commits, no mixed or reused stamps. |

**Changed expectations.** Migration counts advance to 26 in `identity-upgrade`, `staff-upgrade`, `staff-authority-upgrade`, `commerce-recovery-upgrade` and `test-identity.mjs`. The operator-command test now expects a ledger of version 4 and the epoch argument. No other assertion was relaxed.

### MP27A limits

- Nothing inside a restored database can show that someone restored it without the tool while the Worker still used an epoch the backup carries. That copy would open. The epoch proof also shows one moment only, so the new epoch must serve all traffic before `take`.
- Reopening relies on Tebex repeating the same payment contents in a resent event or lookup, and event deduplication on it repeating the same event ID and body. Only a real test store can show either. If contents differ, orders stay closed.
- A ledger cannot restore accounts, checkouts and refund requests newer than the backup, download records, the wording of reasons, or staff roles changed later.
- If the source database cannot be read there is no ledger, and commerce stays closed.
- The ledger tool is local only. No hosted restore, hosted migration, real mail or real provider was exercised.

### MP27A frozen files

The reviewer package is in `.wrangler/27a/freeze/`. `inventory.tsv` lists all 107 changed paths: 49 additions, 57 modifications and one deletion, `js/pricing.js`. The raw and normalized manifests cover the 106 present files. `from-26a.tsv` lists the 15 changes from the rejected tree. `not-included.txt` names the same 42 documentation and unrelated paths as before. No candidate file changed after the full check started. The shared index stayed empty.

| Item | Fingerprint |
| --- | --- |
| Accepted base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Reproduced Git tree | `ccd77a29c171efc16fa4f483c1c180ae66acabae` |
| SHA-256 of candidate.patch | `f04cf8bb2e7e7c9c5e4adab672442fb494fed3da7e55afb70d0c646155333cc9` |
| SHA-256 of raw.sha256 | `cae648fe46d3649125d842b3c641145ddf358454e17baf6d8197306488f95654` |
| SHA-256 of normalized.sha256 | `b59a67a7410f60b381b6172fdad47c2e760cc041c386e675dcea1c2754ceb337` |
| SHA-256 of SHA256SUMS | `3a3cec44e65ace2c56f78af33f72dada43212cae865a893dc7bd12e1ba062564` |
| SHA-256 of check1.txt | `53eb141cd77266f4ad5bf012a17c1264430e7d01a5b8dcdf82624a1f8a120817` |

### MP27A reviewer assignment

For an owner-appointed reviewer who had no part in 22B, 24A, 25A, 25B, 26A or 27A. The implementer replayed the patch in a second temporary index. That is a self-check, not acceptance.

1. Verify `SHA256SUMS`, apply the patch to a separate clean copy of the base, and compare tree, blobs and raw files. Stop on any discrepancy.
2. Repeat both MP26B reproductions and the MP25C cases with your own fixtures. Then run the full check on Windows Node 22.24.0, with working browser suites.
3. Challenge the new rules: a known completion that returns with other contents, events under way while the database closes, a ledger missing one event, several restores in a row, and an epoch that was set and taken back.
4. Review 0026, the changed expectations, the focus correction in accepted code, and the limits above.
5. Record GO or HOLD here. Acceptance, checkpoint and publication remain separate owner decisions.

---

## MP26B independent disposition

**HOLD · 17 December 2026 · MP26A tree `91f4773bf5f76bfb79b3003aca83d2df107f97ba` on `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`.** Both original MP25C reproductions passed. Two refund sequences still produce different outcomes after restore. The owner confirmed direct appointment and eligibility for review alone. This fresh Codex session had no implementation, coordination, correction or commit role in MP22B, 24A, 25A, 25B or 26A. Independence is at session level.

### MP26B correction assignment

Return one corrected freeze against the same accepted base. Preserve the MP26A package and logs. Use forward migrations only. Both findings reproduced in local workerd and on two real copies taken after checkout but before payment. Each copy received the same unmodified v3 ledger, signed synthetic events with fixed IDs and dates, and repeated scheduled runs. The preview bundle handled the events and mail. The decision used the candidate's admin route with the project's synthetic owner, a fresh action-specific confirmation and an audit check on each database. This tests the decision, without establishing browser or hosted passkey acceptance.

1. **Preserve the outcome of an already decided refund (COM-4/5/6, ADM-5, DEL-2).** A USD 9.99 payment followed by a USD 3.00 ambiguous refund went to review. The owner accepted it. Repeating that refund on the source left access active. The restored order correctly waited for a new owner decision. If the old refund returned before that decision, another repeat afterwards left it paid and active with no new email. If the identical event first returned after the new decision, it was processed again, suspended access and sent another review email. The ledger carries the decision flag but omits processed event identities (`worker/src/lib/commerce-ledger.ts:48–81,153–180`). Deduplication reads the restored event table (`worker/src/lib/commerce-store.ts:106–115,246–267`). The decision clears the hold (`worker/src/routes/admin-commerce.ts:188–200`).

   Preserve enough verified history to distinguish a consumed refund from new evidence. Require one audited decision on an eligible restored review to stand across identical retries before, during and after it. Keep a genuinely new ambiguous refund on hold and a full refund terminal. Do not suppress the matching payment evidence needed to confirm a previously valid purchase. Never infer a dispute win from a lookup or a staff decision.

2. **Notify the buyer of the first real hold during recovery (COM-5/6).** A different USD 9.99 order had already sent its confirmation. After restore, a new USD 3.00 ambiguous refund followed by the original matching completion left review, suspended access, a refund hold and **zero** review emails. The recovery marker still said `confirm`. In reverse order the same events produced the same hold and **one** review email, with no marker. Product access returned 403 in both Worker cases. The temporary review label absorbs the real transition and the notice condition misses it (`worker/src/lib/commerce-store.ts:254–267,290–291,311–315,336–346`).

   Treat the first actionable hold separately from temporary recovery. Require one accurate review notice in both orders, consistent recovery instructions and no stale confirmation. Compare recipient, order, event time, template, text and delivery ID across scheduler retries. Preserve mail limits, the recovery reserve, and suppression of sent, uncertain and superseded mail.

**Acceptance criteria for the replacement.** Add permanent regressions that fail for these outcomes on this tree and pass on the replacement. Include actual older copies, both payment and mail boundaries, concurrent and repeated events, lookup before replay, an interrupted apply, repeated restoration, and a fresh refund with a distinct ID. Compare order and grant identities, download eligibility, audit, issues and transport submissions. Keep the original MP25C cases and positive controls below. Repeat the exact freeze comparison, Windows Node 22 full check including actual browser journeys and both labs, migration replay, integrity and bundle isolation. Return for fresh independent review.

### MP26B evidence and release limits

- A detached local clone with no remotes reproduced the tree from the clean base and patch. The package checksums and full log hash matched, as did the inventory, 105 raw files and ZIP entries, 105 normalized blobs, `js/pricing.js` deletion, 17 changes since 25B and 42 exclusions. Shared index empty.
- Six older copies covered pre-payment and pending-mail snapshots with forward, reverse including scheduled lookup first, and concurrent replay. The one-cent line and zero-line completions preserved facts, attribution and one contradiction each. Both remained in review without access, as did the ambiguous refund. Two valid orders recovered with stable IDs and grants. No prior confirmation repeated. Only the unsent confirmation reached the synthetic transport, once with its original ID, recipient, subject and full text. Mail windows were simulated by clearing fixture counters. Budget carryover was tested separately.
- Matching evidence may reconfirm a previously validated automatic purchase when attribution, checkout, access and holds permit it. A human-opened missing order requires another owner decision. The focused tests passed for revocation, blocked buyers, dispute chronology, terminal states, interrupted and repeated apply, source closure, mail uncertainty and mixed-dispute refusal. Retain the earlier expectation decisions. Accept the 25-migration assertions, complete v3 fixtures, stricter rollback assertion and populated 0024 upgrade within local scope. The 42 new tests passed but omit the two sequences above. The submitted 25B comparisons include 13 of 15 outcome failures.
- Windows x64 Node 22.24.0. Offline `npm ci` exited 0. Two `npm run check` attempts exited 1 after typecheck, lint, syntax, build and 1,152 passes in 98 files. Chrome exited at startup in both browser suites, leaving 18 skipped. The Edge retry and separately invoked labs also exited 1 at browser startup. Seven known `inputGateBroken` diagnostics in the repeat run. The verified MP26A 1,170-pass log remains implementer evidence only. Independent focused Vitest rerun exited 0, 187/187 across six files including all 42 new tests and local dry-run bundle isolation. Local Wrangler migration apply through 0025, empty replay and type check exited 0. Asset verification passed for 71 files. Standalone SQLite integrity and foreign keys passed on 11 databases. No credit for restricted D1 integrity checks, unperformed adversarial checks, independent browser completion, real providers or hosted recovery.
- Local evidence in `.wrangler/accept26b/` includes `verify.py`, `mp26b.test.ts` and `repro.txt` (exit 0), `mixed26b.test.ts` and `mixed-results.txt` (two failed, two passed), `boundary26b.test.ts` and `boundary-results.txt` (two failed outcome assertions), `check*.txt`, `edge.txt`, both lab logs, `focused.txt`, `migrate.txt`, `replay.txt`, `types.txt` and `integrity.txt`. Reviewer fixtures are outside the candidate.
- **Release remains closed.** Preserve the [authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) for `0441166` and `ee84978`, remote-write guards and open PR #1. No owner acceptance, checkpoint, publication or remote action. The [ordered release gates](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) still require separate approvals, branch protection and current deployment isolation checks, exact push and PR CI, containment, legal and rights clearance, protected restore rehearsal, provider and delivery verification, Phase 4J and launch approval. No live settings were checked.

---

## MP26A implementation handoff

17 December 2026 · Windows x64 Node 22.24.0 · local `develop` · **HOLD for independent review.** The owner authorized implementation only. No commit, push, deployment, hosted migration, provider activation, live payment or spending. The [MP25C disposition](#mp25c-independent-disposition), the rejected 25B record and the [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain in force. The 25B freeze and evidence stay under `.wrangler/25b/` and `.wrangler/accept25c/`. All 101 working files matched the 25B manifest before editing. A copy of them and of eight documents is in `.wrangler/26a/before/`.

### MP26A corrections

| MP25C finding | Implemented and exercised locally |
| --- | --- |
| 1. A payment under review stays there (COM-4/5/6, DEL-2) | The version 3 ledger carries each order under its own ID with the first recorded payment, attribution, lines, access, issues, disputes, refund holds and whether a person had opened it. A completion without lines is now distinct from a placeholder. An order that was paid and is missing from the copy comes back under review with suspended access. Only the recorded payment, reported again by Tebex in an event or lookup, opens it. If a person had opened it, the owner has to decide again. |
| 2. No second confirmation (COM-5/6) | The ledger carries every order email with its delivery ID and outcome, plus the mail limits still running. Sent, uncertain and superseded emails stay finished. One that was never sent goes out once, with its original ID, after the order opens. Without a record nothing is sent and a `restore_notice_unknown` issue opens. |
| Closing during a restore | `take` closes commerce on the source database in the same transaction, and triggers refuse order changes and sends there. `apply` is one transaction. It refuses older versions, incomplete ledgers, ledgers that do not cover the copy, and a second run. |

Forward migration `0025_order_recovery.sql` adds one column, replaces two triggers and adds three. 0001–0024 are unchanged. No role, route, provider call or customer text was added. Operator steps: [restore instructions](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore).

### MP26A verification

Logs are local in `.wrangler/26a/logs/`. Counts overlap. Synthetic providers and disposable databases only.

| Check | Result |
| --- | --- |
| `check1.txt` | One full `npm run check` after the last implementation change, exit 0. Both TypeScript projects, lint, syntax, build, **1,170/1,170 tests in 100 files**, then both browser labs with Chrome 159.0.8154.59. Seven [known inputGateBroken lines](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines). Includes the Chrome commerce journeys on the local preview bundle. |
| `focus2.txt` | 322/322 in 17 files: commerce, webhook and upgrade suites. |
| New tests | 37 in `commerce-recovery.test.ts`, one populated 0024 to 0025 upgrade in `commerce-recovery-upgrade.test.ts`, four in `hosted-commerce-recovery.test.ts`. The last file restores real older SQLite copies from both snapshot boundaries under the preview bundle, with signed events, scheduled runs and the operator command. |
| Negative control | The same test files against an isolated export of tree `1bcb33c`: 33 of 37 (`red-workers.txt`) and 3 of 4 (`red-node.txt`) fail. Some fail on the ledger format alone. `red-outcome.txt` therefore checks only status and access for the doubted payments: 13 of 15 fail, including orders that end paid with active access. The tests that pass on both trees are regression guards. The upgrade test was not run there, because 0025 does not exist in it. |
| Migrations and integrity | Fresh 0001–0025 and an empty replay (`migrations.txt`). Standalone SQLite `integrity_check` and `foreign_key_check` clean on six local databases, including both recovered copies (`integrity.txt`). Through the D1 binding only `quick_check` and `foreign_key_check` ran. Its restricted `integrity_check` was **not** performed. |
| Isolation and assets | Bundle tests in the full check keep hosted identity, commerce, Tebex and scheduling out of production, and provisioning out of both. Preview dry run 2065.88 KiB, gzip 396.55 KiB. Types current. 71 assets verified. `stamps.txt`: 22 references over 100 commits, no mixed or reused stamps. |

**Changed expectations.** Migration counts advance to 25 in `identity-upgrade`, `staff-upgrade`, `staff-authority-upgrade` and `test-identity.mjs`. Three existing tests in `commerce-guards`, `commerce-operations` and `commerce-correctness` built ledger rows by hand. Those rows are now complete, as version 3 requires. Their assertions are unchanged, except that the failed-apply test now also names the expected constraint error.

### MP26A limits

- The transport is synthetic. The tests prove what this site sends, not what Resend does with it. The older-copy test clears mail counters between scheduled runs to simulate elapsed time. Carrying the limits over is tested separately.
- Reopening relies on Tebex repeating the same payment contents in a resent event or lookup. Only a real test store can show that. If the contents differ, orders stay closed.
- A ledger cannot restore accounts and checkouts newer than the backup, refund requests, download records, issue resolutions or the audit log. Orders of missing accounts stay under review without a buyer (checked once in `lab-missing-account.txt`, not a permanent test).
- If the source database cannot be read there is no ledger, and commerce stays closed.
- The ledger tool is local only. No hosted restore, hosted migration or real provider was exercised. Setting the new data epoch before a restore remains a manual step.

### MP26A frozen files

The reviewer package is in `.wrangler/26a/freeze/`. `inventory.tsv` lists all 106 changed paths: 48 additions, 57 modifications and one deletion, `js/pricing.js`. The raw and normalized manifests cover the 105 present files. `from-25b.tsv` lists the 17 changes from the rejected tree. `not-included.txt` names 42 documentation and unrelated paths outside the freeze.

| Item | Fingerprint |
| --- | --- |
| Accepted base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Reproduced Git tree | `91f4773bf5f76bfb79b3003aca83d2df107f97ba` |
| SHA-256 of candidate.patch | `f2c89b5594a69f705d903a21df01604040636005fe73f7ce7dad7068b4799f76` |
| SHA-256 of raw.sha256 | `acc487ffb89d854f6aaf882286de989fe0327a484f51d132b7765c72ac813761` |
| SHA-256 of normalized.sha256 | `6cb2bccc90a6e243ded59067eda74a02086fc39773a14db1f111293e91de6a79` |
| SHA-256 of SHA256SUMS | `0cb371fd2bb3320ad3ac3619394e569667239240ba2eca6e6bfcca59dc8e596e` |
| SHA-256 of check1.txt | `452c983e8a9f4fe96df4cf9fb443a80c3f87578f178ddb903b1f2cb3f5ac10bf` |

### MP26A reviewer assignment

For an owner-appointed reviewer who had no part in 22B, 24A, 25A, 25B or 26A. The implementer replayed the patch in a second temporary index and reproduced the tree. That is a self-check, not acceptance.

1. Verify `SHA256SUMS`, apply the patch to a separate clean copy of the base, and compare tree, blobs and raw files. Stop on any discrepancy.
2. Repeat the MP25C reproductions for both findings against this tree with your own fixtures. Then run the full check on Windows Node 22.24.0.
3. Challenge the recovery rules: contradictory reports before and after the recorded one, disputes and refunds that arrive before confirmation, revoked access and blocked accounts, orders opened by a person, an interrupted or repeated apply, and a database closed during work under way.
4. Review 0025, the changed expectations and the limits above. Decide whether a resent confirmation may open an order without a person, as built.
5. Record GO or HOLD here. Acceptance, checkpoint and publication remain separate owner decisions.

---

## MP25C independent disposition

**HOLD · 17 December 2026 · MP25B tree `1bcb33c3a1445d0728059aec7c98488f337bbd77` on `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`.** The owner confirmed reviewer eligibility only. This fresh, directly appointed Codex session had no role in writing, coordinating, correcting or committing MP22B, 24A, 25A or 25B. Independence is at session level. No formal acceptance, checkpoint or publication was requested. The [authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) for `0441166` and `ee84978` remain open. Keep the remote-write guard, PR #1 and all hosted and production holds in place.

### MP25C correction assignment

Return **one corrected freeze** against the accepted authentication base. Preserve the submitted 25B files and evidence for comparison. Use forward migrations only. Both findings came from the local Wrangler preview bundle in workerd with synthetic services, actual older SQLite copies, the unmodified v2 ledger and scheduled processing. They are local application outcomes. No live delivery or hosted restore was tested.

1. **Keep a payment under review through recovery (COM-4/5/6, DEL-2).** At `worker/src/lib/commerce-ledger.ts:28–32,87–106,136` the ledger preserves dispute and refund fields but omits the original completion and its validation outcome. A restored review row can look like a placeholder awaiting its first completion (`lib/commerce-store.ts:177–185,238,296–304`, `domain/orders.ts:47`). A USD 9.99 order reporting a USD 0.01 paid line and another reporting zero lines each stayed in review with no active entitlement when a consistent report followed. The snapshot contained both checkouts but neither order. After ledger application, replaying the same events with identical IDs and dates in reverse order left **both paid with one active entitlement each**, even after the original reports returned. A scheduled lookup alone also changed the zero-line case to paid while `restore_missing_order` was open (`lib/commerce-reconcile.ts:83–88,130`). A separate USD 3.00 ambiguous refund stayed blocked.

   Preserve original normalized evidence, attribution and unresolved validation decisions, or keep affected orders closed until authoritative reconciliation. Distinguish a real completion with zero lines from a placeholder. Add permanent tests against an older copy for both cases, both replay orders, duplicate and concurrent delivery, lookup before replay and an interrupted recovery. Assert no grant, download or paid notice while unresolved, stable original facts and one open contradiction. Retain successful recovery of genuinely valid purchases, pending refund comparison, terminal revocation, dispute chronology and the separately confirmed owner decision for eligible reviews.

2. **Prevent duplicate confirmations after rollback (COM-5/6).** The ledger omits prior order IDs and notice outcomes (`worker/src/lib/commerce-ledger.ts:12–20,28–45,90–106`). The writer generates a new ID for a missing paid order and keys its notice by that ID (`lib/commerce-store.ts:64–76,250,309–315`). With a snapshot predating payment, the original confirmation was sent once. Replaying that identical payment after recovery sent a second confirmation to the same synthetic buyer with **different order and delivery IDs**. With a snapshot taken after payment but before sending, the stale pending confirmation was submitted again before replay (`identity/notices.ts:189–225`). That second case proves a repeated application attempt only. The synthetic transport does not emulate provider deduplication.

   Retain the buyer-visible order reference and enough delivery history to suppress already sent, uncertain and superseded notices across restores. Where history is incomplete, hold affected sends for reconciliation. Test both snapshot boundaries, repeated scheduler runs, competing status changes, and a genuinely unsent current notice. Compare recipient, order, template, text and delivery identity at the transport. Preserve mail limits and the recovery reserve.

Require the new tests to fail on this exact tree and pass on the replacement. Repeat Windows verification, actual browser journeys, migration replay, recovery and bundle isolation on the new freeze. Return it for fresh independent review before any acceptance or checkpoint decision.

### MP25C verification record

- A detached local clone reproduced the accepted base tree `eefa4edddd4473893e1a32759bfc4ac104a111a2` and the exact 25B tree by applying the patch. The package checksums, both log hashes, 102-path inventory, 101 raw files and archive entries, 101 Git blobs, pricing script deletion, 42 exclusions and 35-path delta from 25A matched. The shared index remained empty.
- Windows x64 Node 22.24.0, offline locked install, independent `npm run check` exit 0. Both TypeScript projects, lint, syntax, build, **1,128/1,128 in 97 files** and both browser labs passed. Seven known `inputGateBroken` lines. Reused the verified 418/418 focused log, including 63 correctness and 9 Chrome commerce tests, all also covered by the independent full run. The Chrome journeys exercised registration, checkout, library, download, refund, dispute, passkey decisions and restored access. Additional Chrome checks passed for pricing and welcome copy, metadata and footers in all eight page, shop and JavaScript combinations.
- The original MP24B payment comparisons, refund and dispute permutations, mixed-status staff refusal and audit rollback, first actionable mail and stale suppression passed for the tested uninterrupted histories. The two recovery findings above prevent acceptance. Customer wording matched the local decision. The prior 14 expectation decisions stand for their recorded scope. Accept the advance to 24 migrations, isolated upgrade fixture, dated win controls, pending refund until comparison, matching terminal refund, and removal of plan controls for local tests. These expectations do not prove recovery.
- Accept 0022–0024 as local schema changes only. Fresh local migrations through 0024, empty replay, populated upgrade tests, D1 quick and foreign-key checks passed. Standalone in-memory SQLite integrity and foreign keys passed separately. The restricted D1 `integrity_check` remains unperformed. Local dry-run source maps, content and route tests excluded hosted identity, commerce handlers, Tebex and scheduling from production and provisioning from both bundles. Types, 71 assets and 14-path served-byte checks passed. Reused the matching 22-asset, 100-commit stamp record.
- The permanent tests caught seven in-memory changes covering pricing and review wording, excessive payment, dispute, refund and ledger refusals, and a false staff dispute indicator. Unchanged controls passed. Earlier cached runs without a confirmed transformation were discarded. The 25A comparison and earlier mutation results remain historical evidence. No credit for independent offensive probes, weakening security controls, provider behavior, hosted recovery, live deployment settings, candidate CI or Phase 4J. The existing defensive suites ran unchanged.
- Local evidence is under `.wrangler/accept25c/`. See `verify.py`, `check.txt`, `repeat.txt` (same events and scheduled lookup), `mail-final.txt` (isolated confirmation replay), `copy.txt`, `controls.txt`, `control-payment.txt`, `strict-*.txt` and `positive.txt`. The exploratory `mail.txt` mixed a lookup with the mail test. The isolated rerun removed that lookup. Reviewer-only tests and runner settings were moved from the detached clone to `lab/` after the runs. The final comparison is in `final-verification.txt`. No shared implementation file changed.

## MP25B implementation handoff

17 December 2026 · Windows x64 Node 22.24.0 · local `develop` · **HOLD for independent review.** The owner authorized implementation only. No commit, push, deployment, hosted migration, provider activation, live payment or spending. The [MP24B disposition](#mp24b-independent-disposition), rejected 25A record and [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain in force. The 25A freeze and evidence stay under `.wrangler/25a/` and `.wrangler/accept24b/`. The incoming MP25B backup in `.wrangler/25b/before/` had all 98 paths and the pre-edit records. All 98 working hashes matched 25A before editing. There were no MP25B test logs at resume.

### Corrections and limits

| Finding | Implemented and exercised locally |
| --- | --- |
| COM-4/5 payment consistency | Compare normalized totals, currency, package multiplicity, quantities, references, line amounts, status, recurring evidence, fees and discount indicators. First conflicts hold access. A repeated completion or lookup preserves the original, including zero-line reports, and raises one open `payment_changed` issue. An omitted optional breakdown does not erase an earlier one. New unsupported amounts need review. |
| COM-5/6 and DEL-2 competing events | A refund before completion waits for comparison. A mismatched refund holds access independently of the display label and issue resolution. An open dispute takes precedence over review. A win must be strictly later than the opening. Tied dates cannot resolve it and an undated opening stays blocked. A lookup cannot reopen a dispute. Version 2 restore ledgers carry dates, unresolved holds and pending amounts. Version 1 is rejected. |
| ADM-5 staff authority | The owner screen, decision route and transaction all check dispute evidence. Tests include a mixed review label and a hold appearing during passkey consumption. Refusal rolls back proof use and audit. The separate owner decision on an ordinary review remains available. No new role or grant route. |
| COM-5/6 buyer mail | A placeholder win no longer consumes the first actionable review. Staff attribution and decisions queue notices. Status changes invalidate superseded pending mail in the same batch even when the order cycles back. Tests check delivered text, repeat runs, competing events and limits. Mail budgets and recovery reserve are unchanged. |
| Customer copy | [Owner wording](OWNER_WORDING_APPROVAL.md) applied to metadata, fallback HTML, preview, welcome and footers. Removed plan loader, legacy subscription controls, prices and trial offers. No sale of subscriptions or coupons. |

The [Tebex event definitions and status IDs](https://docs.tebex.io/developers/webhooks/overview) and [payment endpoint](https://docs.tebex.io/developers/checkout-api/endpoints) do not settle every tax allocation, partial refund or event ordering question. Local checks accept coherent examples with tax included or separately reported and listed discounts. A chargeback lookup records the observation time. A completion alone never proves a dispute win. Confirm chronology, currency, line amounts, discount allocation, returns, post-win status and partial refunds with the authorized private test store before use.

**Preservation decisions.** A blocked order retains any previously granted entitlement as suspended. No new grant is fabricated when review precedes eligibility. Both paths deny access. Refund and chargeback are immutable terminal labels. If both terminal events arrive, the first terminal label remains and access stays revoked. Migration 0024 adds evidence and a stale-mail trigger without changing 0001–0023. It cannot reconstruct unrecorded prior evidence. Reconcile older rows and incomplete histories before activation. See [restore instructions](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore).

### Verification on the frozen implementation

Logs are local in `.wrangler/25b/logs/`. Counts overlap. Synthetic providers and disposable databases only.

| Check | Result |
| --- | --- |
| `check.txt` | One full `npm run check`, exit 0. Both TypeScript projects, lint, syntax for 16 scripts, allowlisted build, 1,128/1,128 tests in 97 files, then both identity and commerce browser labs. Seven [known inputGateBroken lines](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines). |
| `focused-final.txt` | 418/418 in 26 files, including 63 commerce correctness tests and 9/9 Chrome commerce tests against the local Wrangler preview bundle. Chrome 159.0.8154.59. Screenshots and local fixture state in `.wrangler/hosted-commerce-8TjF9e/`. |
| Browser coverage | Registration, email, checkout return, synthetic Tebex sign-in, payment, orders, delivery, revocation, wrong amount after a win, owner passkey decisions, refund and dispute, older-copy restore, scheduled price-only conflict and mixed-hold UI. Pricing and welcome with the shop enabled, disabled bundle responses and static fallback. |
| Migrations | Fresh 0001–0024, empty replay and local SQLite lab integrity and foreign keys passed. Populated upgrades including 0023 to 0024 passed with D1 quick check and foreign keys. **Restricted** D1 binding rejected `PRAGMA integrity_check` with `SQLITE_AUTH` in `upgrade.txt`. No permission change. The lab integrity check is separate. |
| Isolation and assets | Production and preview dry runs in the bundle tests. Production excludes hosted identity, commerce and Tebex and refuses those routes. Neither bundle includes provisioning. Preview dry run 2063.67 KiB, gzip 396.06 KiB. Both 71-file builds and verification passed. Types current. Cache and served bytes passed on 14 paths. `stamps.txt` covers 22 CSS/JS references and 100 reachable commits without mixed or reused stale stamps. |
| Negative control | `red-25a.txt` applied the current correctness, staff and page tests to an isolated export of 25A code and schema. 30 failed, 86 passed, with failures in all five areas. This is a regression comparison, not independent mutation testing. |

Earlier runs are retained. Two static footer failures in `browser1.txt` were corrected. The populated 0023 test initially shared an already upgraded database in `focused3.txt`. It now has its own isolated file and uses the supported D1 check. Positive dispute tests supply explicit dates. Missing, malformed, future and tied dates have separate denial cases. The old expectation of an immediate terminal refund without a payment now waits for comparison. Matching refund closure remains covered. Migration counts advance to 24. The earlier expectation table below belongs to 25A.

### MP25B frozen files

The reviewer package is in `.wrangler/25b/freeze/`. The complete change inventory in `inventory.tsv` includes 44 additions, 57 modifications and one deletion, `js/pricing.js`. The raw and normalized manifests cover the 101 present files. `from-25a.tsv` lists 35 changes from the rejected tree. `not-included.txt` identifies 42 documentation and unrelated paths excluded from the implementation freeze. The working archive preserves Windows line endings.

| Item | Fingerprint |
| --- | --- |
| Accepted base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Reproduced Git tree | `1bcb33c3a1445d0728059aec7c98488f337bbd77` |
| SHA-256 of candidate.patch | `a436ae6e58cdeede0c340d36dad17e0d1c99484316e9be8e844f9f6ec948c980` |
| SHA-256 of raw.sha256 | `eac432f91427b2e60eecbd05e564da6707a88210316960c244d38ceb1f37d314` |
| SHA-256 of normalized.sha256 | `f53d8c22ac2821d1f1dd1b7a08c2c959b534bbfd2b24ab6e2f2a2a15edaa32cd` |
| SHA-256 of SHA256SUMS | `e7860ed09261629733168f86bdee2c2e6a98e0b532e6a2b6d73a00e5398f66c3` |
| SHA-256 of check.txt | `e22203396569806e55a64e8465d6f781886ef39d8b89f5840baaa2d2ca7179e7` |
| SHA-256 of focused-final.txt | `39c30d72684fc3f6ff469808c54e05b4ece10667fa95b22759b8eb5a18a55e3a` |

**Reviewer handoff.** The implementer replayed the patch against the base in a second temporary Git index and reproduced the tree. The shared index stayed empty. An owner-appointed independent reviewer should verify SHA256SUMS, use a separate clean copy of the accepted base, apply the patch and compare the resulting tree and each normalized blob. Check raw bytes against the working archive separately. Stop on any discrepancy. Repeat [the independent checks](#independent-review-assignment) against this tree, including migration 0024, evidence retention after recovery, adverse event permutations, stale confirmations, mail and UI. Review the changed expectations and conduct authorized adversarial and mutation checks independently. No independent acceptance, CI for this candidate, Phase 4J approval, hosted restore or real-provider outcome is claimed. Follow the [ordered hosted handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026) only under separate authority.

---

# Preserved commerce and MVP engineering candidate (25A)

## MP24B independent disposition

**HOLD, 17 December 2026.** The owner confirmed this fresh Codex session's eligibility for 25A. It had no implementation role in 22B, 24A or 25A. No acceptance, checkpoint or publication requested. The implementation record below is retained as evidence of the work submitted.

The review used the [98-file freeze](#frozen-files) on `dc6c14d` (accepted tree `eefa4edddd4473893e1a32759bfc4ac104a111a2`). The 91-file 24A tree `db58dcf` differs only in twelve pages and the bundle test. The patch, both manifest digests, all raw and Git-normalized hashes and the inclusion and exclusion lists matched. A separate local clone rebuilt tree `9ed7919c97f9c571b6065f861c68c0fbc3443580`. The [historical authorization gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) remain open.

### Consolidated correction assignment

Return one corrected freeze for independent review. Keep the accepted authentication baseline, existing role boundaries, terminal protections, payment history and remote-write guard. Change no applied migration. The observations below used signed synthetic fixtures on the local Wrangler preview bundle in workerd, with a single USD 9.99 product and no tax or discounts. They describe local behavior only.

1. **Payment consistency (COM-4/5).** In `worker/src/lib/commerce-store.ts:180–189` the repeat path compares the effective paid total and a set of package/quantity pairs. It misses differences caught on first receipt. A new completion for the same transaction changing only price to 4.00 with price_paid still 9.99, checkout reference, line currency, duplicate line or status produced no issue. A scheduled lookup also missed the price change but flagged a quantity change (`lib/commerce-reconcile.ts:33–35,70–76`). A first completion with one line reporting 0.01 paid and both totals 9.99 became paid with active access (`domain/payment-check.ts:84–129`, `lib/commerce-store.ts:339–357`). Compare all relevant evidence consistently on first report, repeat and lookup, including multiplicity, attribution, status and line amounts. Keep conflicting initial evidence on hold, preserve existing recorded facts and flag contradictions once. Test isolated changes, identical retries, legitimate tax and discounts, missing optional fields and currency differences. Do not infer undocumented pricing semantics.
2. **Refunds, disputes and staff authority (COM-5/6, ADM-5, DEL-2).** With identical event dates a 3.00 refund after payment gave review and suspended access. In reverse it gave a terminal refund and no entitlement. A win followed by that refund then completion even omitted the unclear-refund issue. An opening and an unclear refund after payment ended in review or disputed depending on arrival. Without usable dates, reversing the opening and win changed active access to suspended. See `lib/commerce-store.ts:142–149,172–178,215–245,287–304` and `domain/orders.ts:43–56`. Preserve unresolved evidence independently of the displayed status. Require one conservative outcome for each permutation, simultaneous delivery, missing or ambiguous dates and replay after restore. Keep terminal outcomes closed. Only verified Tebex resolution may reopen a dispute. The mixed case reached ordinary review in workerd. Source review shows that the owner UI and decision route then offer acceptance without testing for a still-open dispute (`js/staff-commerce.js:82`, `routes/admin-commerce.ts:145–182`). No privileged override was performed. Enforce the decision in the transaction and UI. Retain dispute chronology and unresolved refund holds through recovery or keep commerce closed pending reconciliation (`lib/commerce-ledger.ts:10–40,77–97`).
3. **Buyer notices (COM-5/6).** A win naming the buyer before a mismatched completion left the order in review with zero queued notices and zero sends on schedule. Reversing those same dated events queued and sent one review email. The initial silent review suppresses the later real review when the status and buyer are unchanged (`lib/commerce-store.ts:278–285`). Queue the first actionable outcome exactly once. Cover late attribution, staff decisions, repeats, competing events and several changes between scheduled runs. Check delivered content and stale suppression as well as queue counts (`identity/notices.ts:184–224`). Preserve mail limits and the recovery reserve.
4. **Customer copy.** Resolve the existing [wording decisions](OWNER_WORDING_APPROVAL.md) with the owner. The enabled synthetic preview still says checkout is unavailable on /pricing (`worker/src/routes/pages.ts:142–145`). The static description and introduction promote a trial while the page says plans are unavailable (`pricing.html:9,27,39`). Its loader can substitute a retry error (`js/pricing.js:69`). The welcome text and footer also disagree (`welcome.html:26,32`). Align enabled, disabled, metadata and fallback text. Preserve stamp consistency and test rendered pages.

Add permanent tests that fail on this tree, retain the existing positive controls and repeat the exact-candidate browser, migration, isolation and regression checks. A qualified authorized reviewer still needs to verify any outstanding adversarial or mutation work, especially mixed dispute authority and recovery. No independent defect insertion, live provider, hosted restore or Phase 4J sign-off is claimed.

### Independent evidence

- Windows x64 Node 22.24.0, locked dependencies installed offline. Full check exited 0, including type checks, lint, JS syntax, build, **1,096/1,096 in 96 files**, then both lab suites. Seven known inputGateBroken messages. A focused rerun passed **164/164 across seven files**, including **8/8** Chrome commerce tests on the preview bundle. Synthetic services only. Local logs under `.wrangler/accept24b/` include regression, focused, second, third and final-cases results. The first exploratory run lacked a synthetic catalogue entry for scheduled sync. Repeated with a populated store.
- Both local dry runs passed. Production excluded hosted identity, commerce, Tebex and provisioning, and preview excluded the operator tool. The 14-path cache and served-byte test passed. No reused stamp with different Git content for 22 static references across 100 reachable commits. The seven updated script references use 202612170650. Type generation check and both asset verifications passed.
- Accept 0022 for local testing with its scoped confirmations, audit and rollback checks. Accept 0023 as an additive schema change. It stores opening and win dates and starts empty. It cannot reconstruct earlier history. Require reconciliation of pre-existing disputes before use. Fresh local 0001–0023 and empty replay passed, as did populated upgrade, integrity and foreign keys. The older-copy test covers the tested revocations and session loss only.
- Accept all fourteen expectation changes in the table below for their stated scope. Counts, historical SQL seeding, subject prefix, configuration, export, private files and earlier ownership display reflect the new contract. Runtime staff denials plus the separate proof suite support replacing the absence check. Decline recovery, review closure, unattributed review, ambiguous closure, Origin refusal, permitted audited transitions and grants limited to non-Tebex products remain appropriate. Reject treating the divergent refund expectations in `commerce-correctness.test.ts:96–134` as proof of convergence. The tests at lines 233–259 flush between events and miss the silent-review case.
- Existing tests exercised checkout, buyer isolation, single-use file delivery, refunds, dispute handling, revocation, lost events, mail, owner-only confirmation expiry, targeting, reuse, role loss, audit rollback, refused-request limits and provisioning refusals. Reused the 24A record of 19 caught mutations for unchanged code. No additional staff role appeared. The unresolved mixed-status decision above prevents confirming the full permission boundary.
- Contract references used for the review include [Tebex event and status definitions](https://docs.tebex.io/developers/webhooks/overview) and [payment lookup](https://docs.tebex.io/developers/checkout-api/endpoints). Real event chronology, partial refunds, line pricing, return metadata, dispute outcomes and delivery still require the private test store. Follow the [ordered handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026).

## Original implementation record

17 December 2026. **HOLD.** Written by the implementing session, which cannot approve it. Uncommitted on local `develop`, on top
of `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`. Replaces the unreviewed 24A candidate and the 22B candidate,
which the MP23 review put on HOLD. Nothing was deployed,
migrated remotely, pushed or activated, and no real provider was contacted.

## What works locally

| Area | Now | Where |
| --- | --- | --- |
| First owner and legal text (H-1, H-2) | Owner's script for `fivemdepot-dev` only. Dry run by default, needs a person at a terminal, one transaction with its audit row, works once. Registration stays closed until Terms and Privacy are in force | `scripts/owner-provision.mjs`, `lib/staff-operator.ts` |
| Refused staff requests (H-3) | Audit rows per source are limited. Above the limit the answer is 429 and nothing is written. The last row says so | `lib/staff-gate.ts` |
| Staff actions (C-5) | Owner only. Each change needs its own passkey confirmation, bound to session, action and target, valid five minutes, used once, in the same transaction as the change and its audit row | `0022`, `lib/staff-store.ts`, `routes/admin-commerce.ts` |
| Checkout | Server prices only. Tebex sign-in first, then packages, then Tebex's payment page. One basket per attempt. One unit of each product (C-10) | `routes/store-commerce.ts`, `lib/tebex-headless.ts` |
| Payments | Package, quantity, currency, list price and total must match the quote. Otherwise the order waits for staff and opens nothing. Lost, late, repeated and out-of-order events are covered | `lib/commerce-store.ts`, `domain/payment-check.ts` |
| Scheduled work | Copies packages, checks open checkouts and recent orders against Tebex, sends order emails once. Runs only after a Cron Trigger is added | `identity/commerce-scheduled.ts`, `lib/commerce-reconcile.ts` |
| Store pages (C-8) | Product, cart, drawer and checkout use the new API when the shop is open. Otherwise the catalogue preview stays. No PHP call remains in these pages | `js/store.js`, `js/product.js`, `js/cart.js`, `js/checkout.js`, `js/account-commerce.js` |
| Delivery (Phase 6 foundation) | Private object, checksum, single-use link of five minutes, access checked again when used, every download recorded. No storage is bound, so the site answers "not available yet" | `0022`, `routes/store-commerce.ts` |
| Staff screens | Orders, refund requests, issues, products (rights, package, show or hide, file), packages, customer access | `js/staff-commerce.js` |
| Data export | Orders, products, checkouts and downloads of the account. A failed read fails the export | `lib/account-store.ts` |

## What changed from 24A to 25A

Thirteen files: twelve pages and one test. No Worker code, script, migration, email or wording changed. Both bundles have the same Worker
code as 24A, and the preview bundle built in the same folder is byte for byte the same.

- Browsers keep CSS and JS for seven days. Seven scripts had changed while their stamp had not: `store`, `cart`, `checkout`, `home`, `product`,
  `server-packs` and `admin/app`. They now carry `202612170650`. Every stamp in use was compared with every commit in the repository.
- The admin page still named an older `store.css` than all other pages. It now names the same one.
- New test in `hosted-workerd.test.ts`: 14 paths of the preview bundle are revalidated by the browser, each CSS or JS file has one stamp on all of
  them, and the bytes served are those of the build. It failed when one page got an old stamp.
- The private account, staff and sign-in pages contain their scripts and are never stored, so they need no stamp.

## Corrections after the HOLD of MP23

The review named three concerns without causes. The causes below were found by reading the code and the Tebex documentation, then proven:
25 of the first 34 tests in `commerce-correctness.test.ts` failed on the rejected code.

| Concern | Was wrong | Now |
| --- | --- | --- |
| Payment data | A repeated report or lookup with another amount, currency, package or quantity was ignored | Issue `payment_changed`. The order stays as recorded |
| Payment data | A completion with a contradicting payment status, or of a subscription, was accepted | Waits for staff |
| Payment data | A refund of another amount closed the order for good | Access pauses, issue `refund_unclear`, staff decide. Tebex documents no partial refund |
| Payment data | A payment that named another checkout than before failed on every resend | Waits for staff |
| Payment data | A paid basket was never looked for after a declined attempt. A lookup that contradicts the order said nothing | Found, and an issue for each contradiction |
| Competing events | The result depended on the order of arrival. `completed, won, opened` stayed disputed, `won, completed` stayed in review | Event dates decide (migration 0023). Six event sets end the same in every order |
| Competing events | A win reported after a loss was dropped | Issue `dispute_conflict`. The order stays closed |
| Competing events | The checkout page could show a declined attempt instead of the payment | The payment wins |
| Notifications | No email for an opened, won or lost dispute, or for a payment held for checking | Each is told once per change |
| Notifications | No email when the refund or dispute arrived before the buyer was known, or when staff decided | Told when the buyer is known, and for each staff decision |
| Notifications | More than ten waiting emails of one capped address held up everyone else | The oldest of each buyer goes first |

Email subjects no longer start with `[Dev]`. The current store pages no longer name Lemon Squeezy; plans are described as not on sale.

## Evidence

Windows, Node 22.24.0 from nodejs.org with its published checksum. Logs are in the git-ignored `.wrangler/25a/`.
The row marked 24A was not repeated, because the code it covers did not change. Its log and the screenshots are in `.wrangler/24a/`.

| Check, on the final code | Result |
| --- | --- |
| `npm run check` | Exit 0. 1096/1096 tests in 96 files, then both lab browser suites |
| Clean clone of `dc6c14d` with the patch applied | Same Git tree. Types and lint pass, 94/94 tests in the four asset and bundle files. The full suite ran in the working folder only |
| Defects put back one at a time (24A) | 19 of 19 caught by `commerce-correctness.test.ts` |
| Browser journeys against the preview bundle | 8/8 commerce tests, now with the review, refund, dispute and reopened emails and a late dispute event |
| Migrations | 0001 to 0023 on an empty and on populated databases. Second run empty, integrity and foreign keys fine |
| Dry-run bundles | Preview 2057.76 KiB, production 890.72 KiB. A fresh Windows checkout gives 2059.07 KiB for the preview: only line endings differ. Production holds no commerce code, only the flag `commerce` that the catalogue adds when a shop is open |
| Commerce switched off or misconfigured | 503 on every route, no provider contacted, store pages show the catalogue preview |
| Not changed | Legacy PHP, migrations 0020 to 0022, `database.sql`, `.htaccess`, `wrangler.jsonc`, `package-lock.json`, CI workflow |

The log still has the seven known `inputGateBroken` lines explained in the [acceptance record](HOSTED_AUTH_ACCEPTANCE.md#the-seven-inputgatebroken-lines).

Journeys in `hosted-commerce-browser.test.ts`, with real Chrome against the bundle Wrangler would upload for the preview: registration
and email confirmation, sign-in on the way to checkout, browsing and cart (with keyboard only), Tebex sign-in and checkout, signed payment,
orders and library with a download, repeated and wrong-amount payments, refund, dispute and late events, staff sign-in with passkeys and
eleven confirmed changes, and a restored older copy. Account recovery is in `hosted-browser.test.ts`. Widths 320, 390 and 1280 in both themes
without sideways scrolling. Tebex, Access, Turnstile and mail were synthetic.

**Defects found by the journeys in 22B and fixed, each with a permanent test:** one customer at their hourly mail limit held back every other
customer's order email; the staff product form started from default values, so saving it again could take a product off sale.

## Still open

- Independent review. This session cannot give it.
- Everything that needs a real Tebex store, see the [handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026).
- Uploading files through the site (DEL-4). The owner would put the object into the private bucket and record it on the staff screen.
- Claiming free products (COM-8), coupons (COM-9), plans (COM-10), creating and editing products (ADM-2), reviews and wishlist.
  Products enter the database through a reviewed import.
- **Not documented by Tebex, so only assumed:** that the event `date` follows the order of events, what `price` and `price_paid` mean after a
  partial refund, and which status a payment shows after a won dispute. Check each in a Tebex test store. Until then a doubtful answer goes to staff.
- **Decided by the owner, 17 December 2026:** staff get no right to reopen a disputed order. If the event of a won dispute is lost, access
  stays paused. The scheduled check reports the difference (`reconcile_mismatch`), and only Tebex's own event, sent again, reopens it.
- A refund and a lost dispute on one payment: whichever arrives first stays as the label. Access ends either way.
- Owner approval of the [exact wording](OWNER_WORDING_APPROVAL.md): order emails, pricing page, welcome page.
- Lemon Squeezy is still named in legacy PHP, in the old admin settings (`admin/pages/site.js`) and as the payment method of old orders
  (`js/account.js`). Those describe the legacy site.
- Version stamps are still set by hand. Whoever changes a CSS or JS file must also raise its stamp on every page that links it. The test
  finds mixed stamps, a missing stamp and a wrong file, but not a changed file that kept its stamp everywhere.
- A hosted restore. The ledger script is local only.

## Changed test expectations: approve or reject each

| Test | Before | After | Reason |
| --- | --- | --- | --- |
| Upgrade tests, `test-identity.mjs` | 20 migrations | 23 | 0021 to 0023 |
| `commerce-operations-upgrade` | Filled the 0021 database with the payment writer | Fills it with SQL | The writer needs the newest schema |
| `auth-delivery`: subjects | Start with `[Dev]` | Must not contain it | Corrected on request in 24A |
| Commerce config tests | Store token optional | Required unless the mock runs | The real client cannot work without it |
| `account-routes`: export | No purchases | `purchases` with four lists | Complete export |
| `commerce-guards`: session bridge | The code must not contain the confirmation function | Staff paths answer 403 without a staff gate | C-5 now exists. Covered in `commerce-staff.test.ts` |
| `phase4i-asset-policy` | Eight private files | Plus the two commerce scripts | New private files |
| `test-commerce.mjs`: owned product | "Already yours" after pressing pay | Shown at once, no payment button | The page now reads ownership first |
| `commerce-domain`: declined to paid, review to refunded | Refused | Allowed | C-7, architecture §6 |
| `webhooks-tebex`: payment without a checkout | `paid` | `review` | C-9 |
| `commerce-remediation`: `dispute.closed` | `paid` | Stays `disputed`, with an issue | Architecture §6 |
| `commerce-remediation`: development write without Origin | Accepted | 419 | C-4 |
| `commerce-remediation`: audited change | Paid to review | Paid to refunded | Staff cannot move an order to review |
| `commerce-integration`, `commerce-remediation`: staff grants | Product sold on Tebex | Product not sold on Tebex | AGENTS.md §2.8 |

## Independent review assignment

For a person or new session that wrote none of this. Local and read-only towards every remote. Work in a separate clone.

1. **Rebuild.** Base `dc6c14d`, apply the patch, compare the tree and the file hashes below. Stop on any difference.
2. **Run** `npm run check` on Windows, Node 22, then both dry-run bundles. The production bundle must hold no commerce, Tebex, identity or
   provisioning code.
3. **Attack**, with your own probes against the preview bundle: forged and replayed webhooks; wrong amount, currency, package and quantity;
   events out of order and at once, with and without dates; refunds of another amount; lookups that contradict the order; another customer's order, checkout and download link; staff confirmations that are reused, expired, for another
   target or after the role is lost; a flood of refused staff requests; an unapproved database for the owner script; a restored old copy.
4. **Put defects back** for the guards you rely on and check that a permanent test fails.
5. **Decide** on each changed expectation above and on migrations 0022 and 0023. Return GO or HOLD with file and line for each finding.

What is complete, and what is not:

| Gate | State |
| --- | --- |
| Local engineering | Finished by the implementer, unreviewed |
| Independent acceptance and CI | Open |
| Hosted check of each provider | Open |
| Legal text, payment channels, product licences | Open, owner |
| Real Tebex test store | Open |
| Delivery from R2, and escrow by Tebex | Open |
| Production cutover | Open. Production has no identity, commerce or database |
| After launch | Account linking, more staff roles, quantities above one, coupons, plans, reviews, product editor |

## Phase 6 decision

Files from this site need one approval: enable R2 on the Free plan, create `fivemdepot-private-dev` for the preview (later `fivemdepot-private`),
and bind it as `FILES`. Both buckets stay private, without a public address. Cloudflare may ask for a payment method when R2 is enabled; stop
there if so. Products delivered by Tebex do not need this.

## Frozen files

Code, tests and scripts only; documents are not part of it. Any change to these files ends the freeze.

| Item | Value |
| --- | --- |
| Base | `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761` |
| Git tree with the candidate applied | `9ed7919c97f9c571b6065f861c68c0fbc3443580` |
| Files | 98 |
| `candidate.patch` | SHA-256 `407ca9076683b4716b33d578f163fd0ec6779e2ef06521677fe6aa9cdf7dff32` |
| `raw.sha256` (Windows working files) | SHA-256 `4ed41e842d223e76098bf0b20b939eeb6994fc1d1bab65c781849d7265488387` |
| `normalized.sha256` (content as Git stores it) | SHA-256 `43401efee47221997f01380d7600d5530a9e875299eb53991c5dd02f4aa02a77` |

The three files are in `.wrangler/25a/freeze/`, which Git ignores: hand them to the reviewer. Not included on purpose: documents, and the
root `PHASE4I_*.md`, `MP18B_FROZEN_CANDIDATE.md`, `PHASE4I_INDEPENDENT_ACCEPTANCE.md`, `test-results.txt` and `memory/`, which are no evidence.
The 24A files are in `.wrangler/24a/freeze/`. The rejected 22B candidate is kept in `.wrangler/22b/` and, with its records, in `.wrangler/24a/before/`.

| File | Normalized SHA-256 |
| --- | --- |
| `404.html` | `ad67f79a33e0641a8d724ce43c0624c349c5e41d30695e73b4c49bdc5f92b8cd` |
| `admin/index.html` | `4c925994b33d520bd90ce752acb19a116d1e651de184b55bee87a7ac5bb58947` |
| `cart.html` | `eaa7115e4c2ab589286e65faedf96ac04d6e87515f627a1ca7b9bab7cc58b596` |
| `category.html` | `8597ec64013a4e16e34536bc6da82a62273ba4dd7c11d0795dd89f18021eb99c` |
| `checkout.html` | `d6fa07935188f78edcd5b4c13880cf1e6548d5ebc4aa89b2c3dffd92b6c1a285` |
| `dashboard/buyer.html` | `3a0409b16220aaed66c0ca63037147510f63a2cc22c57ce200327a91c50a8ef7` |
| `documentation.html` | `4dcdda4131aa6b2268b8bdfe4a8c9be7af81a443f76e41a80edec249050671ee` |
| `index.html` | `b0f77acb6db0f2401ad06af20925a70b3b85285f8bf2c889740b00b6a8b4bd17` |
| `js/account-commerce.js` | `d95f0c557f77e361dbf8c0ced10fce75ba7a5a523e579a6171225e11923178d5` |
| `js/account-new.js` | `c04872be59383c958f0a43df88196c00bda26a52ed65d1b31e06f036179af6b7` |
| `js/account.js` | `6d437c97d47214a751c6bc5b52af05ffcb4e81bca697a49eaf827c06aa9c0efc` |
| `js/auth-client.js` | `d5592391bfb471e37fe6f4dfcfed229d269ba0de27425041a9d796012f710a04` |
| `js/cart.js` | `20947a53cd7112f4ef4bb96f0f5ab7fe723cb2c87fd4507163ba99a7e5fee41c` |
| `js/checkout.js` | `551bd310ff1ca9cba5dde31004e332476612541a2be2b603586038155329f78c` |
| `js/home.js` | `dbb43edbb8e2169cd5b01e3c7d70efc446d9bd2d4b616d5bdf9c9f5fee63ee0a` |
| `js/pricing.js` | `5bf3d7bde8aa3aff3494f97f377151b7130e27f70a028fd8f9b735d8a832d444` |
| `js/product.js` | `5763d0517075e7bf983f432e48d5dc4641c06f0082487776e2e280e009d66143` |
| `js/server-packs.js` | `3a87aec7059df44f8efb659bc32aa37420ce3ebb9fbcff52a3e2a8d51444941f` |
| `js/staff-auth.js` | `018802ae9ecd805648e119a1d4d45148631e0125dc2cbb33c889e43a94c3b4d4` |
| `js/staff-commerce.js` | `b10363367620a7a4e482d3d1c958d8b44f1f55d46f9b270207fb5a6369b68bde` |
| `js/store.js` | `339489bbde25b8b6fbabe0ab3546986591db3684e4efa44916af3a55d0b396d2` |
| `package.json` | `89940f0cf3fbfa71d8a763136d000e7970a043eb1305433dfe5a6ce3db8a4bce` |
| `pricing.html` | `05b82da76f4a609bb19f9079ffad5d0211b8c02c36355904e482136a18f2c502` |
| `product.html` | `62c6e717540cc19be504cc6d60d91d831380464096481b514ad8d1bc96420d70` |
| `scripts/asset-policy.mjs` | `f6eb38a1165f2cab5543f7cdcf01f0582984db98b355930ffd93d0c722bd4b09` |
| `scripts/commerce-ledger.mjs` | `234e886f6079ae1563ca8c89cb947724cfc665331d1106c167c4686d721d44a4` |
| `scripts/identity-chrome.mjs` | `6e9ebde072450dfefc7f8d76eb2e4746b29306a79e622b09c3deb7b8a3eee684` |
| `scripts/identity-lab.mjs` | `cb27d5eea2a6a0620d1c8cc5aa9f420a4ed8746a25284a3bc1485a24fc9b6496` |
| `scripts/owner-provision.mjs` | `31d4ca05475c83cb424cd9de752f3d0854bd9aaa8705911d89ab6b5616883c37` |
| `scripts/test-commerce.mjs` | `6cb05ab8bc81d944effef1729ce1a80eabd4987c39504cddc090098af2fb7ea8` |
| `scripts/test-identity.mjs` | `ded2dce19cd22c4d38e7952928c115e8a0364c6b5ba7e61cbe29849e137aaa7b` |
| `server-packs.html` | `96164d562c6919725b38a8b6c259509519ebd9c5bcf98e0145df95d1f0853e33` |
| `vitest.config.ts` | `3fb356340013252d44d9e1c8883d05a54db9b26872141b1785178ded06802475` |
| `welcome.html` | `d0b622d752b286dfdbab6a46c09ff3154546459df0191ba3c88b375110d4b019` |
| `worker/migrations/0020_commerce.sql` | `067067af99049b93ac71c12d8efd5821200d8eed92ad4ad97b031d8ccae72d01` |
| `worker/migrations/0021_commerce_guards.sql` | `39745ab42a3c53b03e71fb162c98fc463c96fa4d5a13cb86c6059b5756a027c5` |
| `worker/migrations/0022_commerce_operations.sql` | `05414382f239ba957c3c607d850a5dd8c77f8fce6a2871acfac0622b8d5e779a` |
| `worker/migrations/0023_order_disputes.sql` | `5037acbfcca104fd1c94112025ed89ce58cba9e6af32adac22d9e9f77d584cd7` |
| `worker/src/app.ts` | `d61e950c644e266a6d90e5ff56e213e14c4ab90b005d84b58cc97988918083ab` |
| `worker/src/domain/entitlements.ts` | `870980446387406553b4796058efd80d8749c30995ae3872a6c74e4028da2280` |
| `worker/src/domain/orders.ts` | `10f72379fb25c928656994ad3def9ec8a9a6d8b762bc2333a0343046bc1d22aa` |
| `worker/src/domain/payment-check.ts` | `8f9b9e048bd1ea2f61cbd6b6666c016e95362ba467930b33f8e2c32e16cbb64e` |
| `worker/src/domain/pricing.ts` | `4dfa8ee7b288215de34c149050b98f022342dd5b4fc3bc776de984132762fe5d` |
| `worker/src/domain/staff-policy.ts` | `4bb795f36c21a2b36d9918ec62f9cf6f450a25a6bb057de7281bcf8aa2d60486` |
| `worker/src/identity/commerce-scheduled.ts` | `18e897c8f734608fdd47d2b02438c40f0142dd990193efe3ae94f3d2bba2b285` |
| `worker/src/identity/hosted-scheduled.ts` | `7dfe7f28762e3547b97053be133ff921bb8de2d3f16649f5ccd684a50757801f` |
| `worker/src/identity/notices.ts` | `1188ac912bcfa1d8fd217cde4d1b1ff4ba8490d28a410aced30e2d2055d275be` |
| `worker/src/identity/staff.ts` | `87b60b143180932021a5105b7ade51261bd38b1feaf1d64c4c201a96a90b48cd` |
| `worker/src/lib/account-store.ts` | `76ecee63620e7521cd3afb22225fa3e63d10a17dcbefd96ef8565d295b4aae33` |
| `worker/src/lib/commerce-auth.ts` | `1cfcca891747f93d5b4e63ddd869d85c15564660218bd5030800b33168b94407` |
| `worker/src/lib/commerce-catalogue.ts` | `87f7d6e3a37e48db1ce53f39186c5cdf02c0a74f13971ffd6dbb7820efae0ce4` |
| `worker/src/lib/commerce-config.ts` | `c78c9fa1d7764d4cd7bb0f5a5f3cfd00a7ed189497e2d583e4519c8af4ccf682` |
| `worker/src/lib/commerce-ledger.ts` | `2413f1d5e7e32be56ba6c03dca1210669dbd4b1f043788b38f95b2f145d12e10` |
| `worker/src/lib/commerce-reconcile.ts` | `251c4b4f68fb968b7d44d9f1078d87dd45d76dbfee547f3ea48c1b0c1009bdef` |
| `worker/src/lib/commerce-restore.ts` | `41afd1be740f2ccaaf8111db413e9dea77079d1100f234e4c6f6567ddf7f8c00` |
| `worker/src/lib/commerce-store.ts` | `2f2008b84ca6583dc9b43776949499c30191d36e5b336871262a9018c5111d90` |
| `worker/src/lib/config.ts` | `5f80d0f1f4c9eee3daca38f4e40cdecd60b7890ca41580f3e37c85ca371e2c17` |
| `worker/src/lib/errors.ts` | `1dc2ad0987c9075ccb823f5bce4f1d1de36a26abda6d712580c2b3bb1150f27a` |
| `worker/src/lib/hosted-identity-factory.ts` | `95f9d7656f92268c9ea79ee78abaaa0cb910c469edc95e9909747a644fae0d9f` |
| `worker/src/lib/mailer.ts` | `db5ee650afcbaa636b7752fb60e465f273ae25a0f894cc40d17fb40f2c025bd9` |
| `worker/src/lib/rate-limit.ts` | `e6a16607cde93ae3664b3268910df5c1a46f925c09322774887b3dff090c9a65` |
| `worker/src/lib/staff-gate.ts` | `3338fd866fb3ef41424459c881aaec46520a4c342185334311deef4b6737e6a2` |
| `worker/src/lib/staff-operator.ts` | `a3c1ae83816d2c36d3784c6980a429d19e06ce6400d545ffcc4c86bb16710cf9` |
| `worker/src/lib/staff-store.ts` | `b77012817241828a8e14823fbbadc70e3550fad70f476f45a80bdfa2d57179fe` |
| `worker/src/lib/tebex-headless.ts` | `aebc2fc7277ce2c24db571e81aed939fe6d3de5369aacad06376e38391e75183` |
| `worker/src/preview.ts` | `0ebdc5a4824e97a370dc26c80a06b6f2cba83c94fdc5671251ee8c227217893a` |
| `worker/src/routes/admin-commerce.ts` | `e0807dbd315db317d78808f645fbc1a1ebfd7e44db3e2c8eda75f4a319639147` |
| `worker/src/routes/auth-page.ts` | `2daf88541717d05a534c4948517998d8ab9413ebf0dc8ca88a628f701860ab78` |
| `worker/src/routes/catalogue.ts` | `cd51b7d70077c024f4cb4366b65dab6780caef2c9dccd21e6c1b5dcec3f5f5bb` |
| `worker/src/routes/commerce-shared.ts` | `0072b10f192307d96ec07c226df65d6aff3bd0adb4a904a40b50e9e6a86a3687` |
| `worker/src/routes/store-commerce.ts` | `e5152b92077e57ddcc78c28d4678d51c3b2b4dca34f9f0de5ad6eb04f36ce827` |
| `worker/src/routes/webhooks-tebex.ts` | `c319cccea4e5f79acc7284b8d36214fdd4691940cef16c6f0ebc77fe721de68c` |
| `worker/test/node/assets.test.ts` | `771ea25d0a545ad4c0ee4867cf37aeaf7e8cf65f7ba573afa50191321163d23a` |
| `worker/test/node/hosted-commerce-browser.test.ts` | `0bd594f2b0d0dde93d50253b86a949774e93c443645ab9e78e60fd4102318a20` |
| `worker/test/node/hosted-workerd.test.ts` | `16a4f56212cdcd39cc91ad4844a25ae1dcf1f9c7247d2bf82b597d744b3f22ab` |
| `worker/test/node/owner-provision.test.ts` | `73dbf3885c92f9fb3ef1b4662f0e49c7a0aa84f4b1db26260a310027f543bf81` |
| `worker/test/node/support/hosted-world.ts` | `7534296eea751f5ff8ca3cf4b9fa57f074e0e75af963ff2890084e1a488090c3` |
| `worker/test/workers/account-routes.test.ts` | `445657089579fdf11e37a9e01f5369b3517b4e17e5bd21fb357e82c93caeda8e` |
| `worker/test/workers/auth-delivery.test.ts` | `d8c1ee028194136d744a1c183464a82f669dfb2e9adf0e5a79049804772d7491` |
| `worker/test/workers/commerce-correctness.test.ts` | `334f5d7a65e00213b2a6a5b7804e09f5b1d329ac76396f23c3c21fd4f1dab4f9` |
| `worker/test/workers/commerce-domain.test.ts` | `cdaca229c02d6e5e90465b7eb9cb384245b4e87e9c1ba63cb41bc4d402af02d2` |
| `worker/test/workers/commerce-guards.test.ts` | `2fa54736f15cf5d9a32084e30359ab8036712133ae161b9d7b644937e12da611` |
| `worker/test/workers/commerce-integration.test.ts` | `80de886068890d6ec0540a915d23c2a6ab19c6e40c0b25a6f865039f8c65c44d` |
| `worker/test/workers/commerce-operations-upgrade.test.ts` | `bcc1ebb80afca4d4d9664205972b46c301861b3cfb8bd133444da2c8fdc751af` |
| `worker/test/workers/commerce-operations.test.ts` | `e0bd0250c1733e696ff20bdc2f3ba3e1b57d3506ec6e55abb093b6558aa82a2a` |
| `worker/test/workers/commerce-remediation.test.ts` | `a1056007df6952a002cff12227185ba14bc38ead50cb586256c8eb1c280953f3` |
| `worker/test/workers/commerce-routes.test.ts` | `3354d7bf519ab3471960fb8022a8ea566bd1488f5aac571da101191d97151ecd` |
| `worker/test/workers/commerce-staff.test.ts` | `2ed6336b14866b871b729337e02a55f208f5edd77bdb44d1c41d53a727c7da4a` |
| `worker/test/workers/commerce-upgrade.test.ts` | `e61f62d0f58a5bcc904064617a8d191e80b378d96e37091f68661206d5a33e01` |
| `worker/test/workers/identity-upgrade.test.ts` | `bc004e8d5e5f5c9f818d28e240022940a1c58db245693a3f9047adc131a1872b` |
| `worker/test/workers/phase4i-asset-policy.test.ts` | `1ef10904a9e5f7a2634f42f872f90f8b959158eec5ebb16106b955c9f6ab4ea7` |
| `worker/test/workers/staff-authority-upgrade.test.ts` | `6d7e844496cef2f45f9c50fc9493e09e7b6926d44c3e9a732f81c381f63416f4` |
| `worker/test/workers/staff-upgrade.test.ts` | `0df7243779b745ed8308087b68762a56636240c469cfc4742b2bc2aeae988a85` |
| `worker/test/workers/support/commerce-data.ts` | `1bd2592aef5e95e0d5a39f6ededaf2d5b95a932c4c76317b5fbeb985f608f068` |
| `worker/test/workers/support/commerce-fixtures.ts` | `a68905fe8027aed9c867980f431d47621bad5b8fcd9cb771e486caecff334310` |
| `worker/test/workers/support/local-identity.ts` | `5d86ab25ce05a24fb674a533480463c447faa68670db9c5598e63bf51f351a91` |
| `worker/test/workers/support/staff-harness.ts` | `09fd70052e7f321d81b34566c4fd9b437772c7829b933f145258a8e5b42e3863` |
| `worker/test/workers/webhooks-tebex.test.ts` | `46ad6ed72abcc7e171c9d65c18b14f06f4ec142174b0604426759035b1e45d09` |
