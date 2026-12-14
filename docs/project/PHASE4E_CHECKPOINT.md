# Phase 4E consolidated checkpoint

14 December 2026 · develop at `9334ec2` plus uncommitted work · **4F HOLD · Production HOLD**

**Local engineering verification passed. Independent security approval remains outstanding.** The [owner record](PHASE4_APPROVED_DECISIONS.md#consolidated-checkpoint-decisions) governs. No implementation or publication authorized beyond this checkpoint. Additional infrastructure cost for this work is **$0**.

## Engineering acceptance and 4F brief

14 December 2026 · **Local checks passed. Security disposition and owner acceptance pending.** The incoming 53-path candidate was `d543ecc946feaef10cd33c2c9dd19d1cc6d9b3a9751517459a324310a6e56c89`. All 58 file hashes, sizes and checksum entries matched, including the five excluded commerce files. The 34 non-project-document paths still hash to `c18af97734e2592a1c76220129d97108740ad3a7deaa6d74baeb55acca167409`. Only this checkpoint, the tracker, handoff and 4F brief were refreshed. Use the [review package](#review-package-14-december-2026) for the resulting digests.

- One fresh `npm.cmd run check` passed both typechecks, lint, build and 477/477 tests across 33 files. The known workerd `inputGateBroken` diagnostic recurred. The [correction table](#independent-review-and-corrections) matches the local migration, store, route, retention and test changes. This checks engineering consistency only.
- Fresh in-memory SQLite replay through 0009 passed integrity and foreign-key checks. The local D1 populated upgrade test applied through 0008 then 0009 twice each with stable snapshots, nine migration records and no foreign-key violations. Earlier standalone D1 evidence is below.
- Both local builds verified 74 allowlisted files. Preview also passed standalone asset verification. The in-memory Worker bundle had 141 inputs, no identity router, tests, fixtures, docs or prototype inputs and no OAuth transaction or rebind schema references. Only the test harness mounts identity. Defaults remain off. Both five-file design sets match the incoming manifest.
- Read-only snapshot before publication approval: GitHub develop matched the base, main was `5427eab`, zero repository webhooks, no active local hooks found and one verification workflow with a preview dry run. Cloudflare showed one main-only production trigger, none for preview. Active versions were production `06d22f52` and preview `317459ca`, each at 100%. This checks deployment routing only. Recheck before publication.

After all [entry gates](#before-local-4f), follow the [4F brief](PHASE4F_READINESS_REPORT.md) within the approved recovery boundary below. Prioritize interrupted onboarding, deliberate proof confirmation and capture-only reconciliation. Stop before 4G.

## Verification evidence

Historical 472-test baseline before C1–C3 follows.

- Windows, Node 26.13.0, existing checkout and dependencies. One complete `npm.cmd run check` passed both TypeScript checks, ESLint, build and **472/472 tests in 33 files** (429 Worker, 43 Node, zero skips). The previously recorded workerd `inputGateBroken` diagnostic recurred without failing a test. The Windows junction test also passed separately. Both local server suites completed. AGY’s junction failure and EPERM did not recur. Their cause remains unconfirmed. No test changes or permission escalation.
- The [prior report](PHASE4E_FINAL_TEST_REPORT.md) supplies the 84-test 4E breakdown, separate migration replay, populated upgrade, rollback, foreign-key and named preview dry-run evidence. No new migration replay or Wrangler dry run here.
- Both local builds and `verify:assets` passed with 74 files each. The public policy forbids docs and rejected all five prototype paths. Neither output contained prototype files or checked fixture and UI markers. A fresh in-memory bundle of `worker/src/index.ts` had 141 inputs, no docs, test, fixture or identity directory inputs and no checked prototype markers. This evidence covers current packaging. Recheck any future entry or allowlist change.
- [AGY prototypes](../design/auth-prototypes/README.md) received design-only fixes for neutral responses, explicit consent, display names, callback mapping, unavailable methods, provider confirmation, session actions, focus, contrast and external fonts. Offline Edge rendered ten views at 390, 768 and 1280 px in light and dark across four state presets. Checked headings, IDs, ARIA references and right-edge overflow outside scrolling navigation. Exercised keyboard tabs, validation, onboarding, rebind, provider and account controls, deletion, logout-all and modal focus return. Only local HTML, two stylesheets and JS loaded. No page or console errors on the final pass. Full WCAG, assistive technology and authenticated browser acceptance remain open.
- The [approved milestones](PHASE4_APPROVED_DECISIONS.md#milestone-interpretation) assign OAuth to 4E, email, verification, magic links and recovery to 4F, profile, sessions, email change, export and deletion to 4G, staff security and mandatory MFA to 4H, all functional frontend integration including token landings and preferences to 4I, and independent audit and owner sign-off to 4J. The mock illustrates intended decisions. It cannot establish backend compliance.

## Remaining work

Use this as the single 4E checklist. Record evidence, reviewer, revision and disposition against each item. Reuse the [correctness findings](PHASE4E_CORRECTNESS_REVIEW.md) and [remediation](PHASE4E_REMEDIATION_REPORT.md). Recheck changed assumptions only.

### Before local 4F

- [x] Owner approved the local recovery boundary and C1–C3. Engineering verified the corrected implementation locally. The historical security pass concerned the earlier 52-path package only.
- [ ] **Authorized independent reviewer** — Record scope, reviewer, exact digest and disposition for F1/C1–C3, including provider intent, D1 ownership and consent, callback/session handling, recovery and abuse budgets. Assess E3 and E4 deferrals for isolated work. Require positive, failure and race evidence for each proposed closure. No independent security reassessment was performed during engineering verification.
- [ ] **Reviewer and owner** — Resolve any critical or high findings in scope, record explicit acceptance of residual medium risks and accept 4E. Keep E1 recovery implementation pending, E2 locally corrected pending review, E3 defensive identity-insert provenance open and E4 linking disabled pending genuine action-specific reauthentication. Preserve C4 for 4I, R3 for 4H and all R1–R11 and AUTH-1–11 gates.
- [ ] **Owner** — Approve the Git checkpoint and separate develop publication after isolation checks. Record green verification CI on the published candidate, then explicitly authorize the [local 4F brief](PHASE4F_READINESS_REPORT.md). No authorization is implied here.

### Later exposure gates

- [ ] **Provider compatibility** — Retain strict Google issuer validation and confirm actual callback and ID-token behavior. Require evidence for Discord confidential S256, callback issuer and verified email semantics. Keep unsupported providers off. Revalidate dependency provenance and advisories only when the release evidence needs refreshing.
- [ ] **Operations** — Before any Phase 4 hosted deployment, obtain the [latest protected browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record), independent pre-host review, separate approvals for infrastructure, isolated migration and rollback, and a $0 capacity plan. No real mail, Turnstile, credentials or provider work in this checkpoint.
- [ ] **Release** — Verify hosted D1, Worker CPU and quotas, edge limits, protected callbacks, mail reconciliation, suppression and notifications, retention, legal text and browser behavior. Require 4J review and owner sign-off. These later gates do not require live setup for local design work.

## Review package (14 December 2026)

The local package is in ignored `.wrangler/review-4e-9334ec2/`: `MANIFEST.json`, `SHA256SUMS.txt`, `REVIEWER_HANDOFF.md`, `BACKUP_VERIFICATION.txt` and `fingerprint.mjs` (recomputes every digest). Base `9334ec279cea428d7e2020fa3ccb952ea69df6c7`, index empty. Keep a second copy before clearing caches.

The original manifest, checksums, handoff and four pre-edit documents are preserved under `incoming-d543ecc9/`. The refreshed `MANIFEST.json` uses `digests.candidate.sha256` for 53 working paths. The two shared files include excluded edits. `STAGING.json` specifies the proposed clean content and separate digest. Hashes use byte-sorted UTF-8 paths, NUL and raw SHA-256 file digests. Reconcile review scope before any commit.

All three earlier ZIPs passed archive, CRC and member checks. The 52-file backup predates the corrections and excludes 0009. The five commerce files still match their reviewed archive.

## Independent review and corrections

14 December 2026 · Review of candidate `8540e0fd…6195d` with the project's security-review workflow. Read-only. One pass identified findings and a separate pass tried to disprove each. The same Claude Code session prepared the package. The owner decides whether a further reviewer is needed for independence.

- **Verdict:** accept with required corrections. No finding reached 8/10 confidence. **F1 (Medium, 7/10)** was confirmed. It was not exploitable in any deployed Worker, because identity routes are mounted only by the test harness.
- **F1:** rebind bound a fresh proof to whichever browser presented the old one. A mailbox holder could forward that proof to a lured victim. The result was either a login CSRF into the holder's account, or adoption of the victim's pending Google or Discord identity into the holder's account.
- **E1–E7 after review:**
  - E1 confirmed. Now inside the approved boundary below.
  - E2 escalated by F1. C3 corrects selection locally pending re-verification.
  - E3 is a schema gap only: both insert paths are tied to a winning operation. A defensive trigger is deferred to the next free migration.
  - E4 confirmed with no bypass. Linking stays disabled.
- **Earlier reviewer observations only:**
  - state, PKCE, nonce and issuer checks
  - exact callback URL
  - single-use claim
  - no cookie set before commit
  - no HTML in callbacks and no secrets in logs

**Corrections (authorized and implemented locally):**

| ID | Change | Evidence |
|---|---|---|
| C1 | `auth_tokens.rebound_from` marks recovery reissues. Migration [0009](../../worker/migrations/0009_rebind_provenance.sql) makes the marker final and validated, requires it on any same-batch reissue, and aborts adoption through a rebound proof. `findPendingSignup` also excludes rebound proofs | `oauth-flow` "review F1 corrections": a rebound proof never adopts, even with explicit selection, and adoption aborts in D1 even when application checks are bypassed. Forged, mutated and unmarked reissues are refused |
| C2 | Each admitted `/register` and `/magic-link` request records a keyed digest of (purpose, address) for the browser in `proof_requests`. It is written before any eligibility check and expires with the proof window. Rebind needs the address in the body, matching the proof's own address and a live request from the presenting browser | Rebind is refused with no request, with a request for another address, and in the login-CSRF variant. `auth-recovery` updated so the legitimate claimant first requests from their own browser. Request records contain no address |
| C3 | `/verify-email` adopts only on `adoptProvider` matching the single eligible pending provider. The event records `selection: explicit` | No selection, or a wrong selection, does not adopt. A correct selection adopts once. An unknown provider value returns 422 |
| C4 | **Mandatory 4I acceptance requirement.** Show the masked target address and, where offered, the provider to attach on every confirmation screen before the POST. Never preselect attachment | Pending 4I. Not implementable without the frontend |

**Approved recovery boundary (isolated local development):**
- **Surviving session:** a browser that still holds its restricted session continues its own onboarding.
- **Lost session:** recovery requires a new proof that this browser requested by entering the address itself. It never adopts unless the claimant explicitly selects the provider, and never through a rebound proof.
- **Lost response:** refresh the session state, then request a new proof. No automatic retry or replay.
- **Delivery records:** capture only, reconciled before any new operation, never re-sent automatically.
- **Stranded onboarding account (E1):** recovered only with fresh proof for the same address, resuming the existing onboarding without attaching any identity.
- **Deferred:** linking activation (needs action-specific reauthentication), real mail reconciliation and suppression, unlinking and last-method protection, staff recovery (4H).

**Verification of the corrected candidate:**
- **Full check:** one `npm run check` passed typecheck, lint, an allowlisted build of 74 files and **477/477 tests in 33 files**, the 472 baseline plus 5 new tests. The known workerd `inputGateBroken` diagnostic recurred without failing a test.
- **Leakage test fix:** the test's bare `eyJ` check was flaky against random base64url sealed data, so it now matches the full JWT structure.
- **Migrations:**
  - Fresh local replay: 9 applied, then nothing to apply, with no foreign-key violations.
  - Populated local upgrade: from 8 to 9, replayed. Catalogue and identity row counts unchanged and no foreign-key violations.
  - The pre-upgrade copy of local state, still at 8, is the rollback point. D1 migrations are forward-only.
  - `auth-upgrade` and `identity-upgrade` cover late-failure rollback and a populated 0008→0009 upgrade.
- **Isolation:**
  - The deployable `worker/src/index.ts` bundle has 141 inputs with no identity, test, docs or prototype code, and no reference to the new schema.
  - `wrangler.jsonc` and `index.ts` are unchanged.
  - The dependency set is unchanged: `oauth4webapi@3.8.9` only.

**Still required:**
- Re-verify F1 against the refreshed candidate in the package.
- Owner acceptance.
- Every Git, publication, CI and 4F gate below.
- E3 defensive trigger, E4 action-specific reauthentication, C4 in 4I, and a configurable callback origin in `startTransaction` before any enablement.

## Proposed owner decisions

The owner approved the proposed rows on 14 December 2026 ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)). **In force** rows restate earlier decisions. Approval does not authorize implementation, installation or 4F.

| Area | Direction | Status | Needed before |
|---|---|---|---|
| Interrupted onboarding | Fresh verified mailbox ownership is required for recovery. A surviving restricted session may continue. No automatic merging or linking | In force | — |
| Provider selection | The claimant explicitly selects a provider before attachment. This replaces inference from browser and proof time (E2) | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) | 4E review disposition, 4F |
| Email templates | Synthetic templates, delivered to capture only, for local development. No final wording | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) | 4F |
| Login notifications | Use the routine mail allocation (4/min, 60/day, 1,500/30 days), never the recovery reserve. Opt-out per OD-17 | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) | 4F notification policy |
| OD-12 deletion | 14-day grace period | In force | — |
| OD-12 lifecycle | Cancellation requires authentication and reauthentication. Hold exceptions must be legally reviewed. Final purge only after the grace period with no active hold | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) | 4G |
| OD-14 retention | Development periods in force. Final legal and privacy approval before any real data collection | In force | Production collection |
| OD-8 admin MFA | Independent primary sign-in plus two independent user-verifying passkeys and ten single-use offline recovery codes. Recovery never grants staff access directly | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) | 4H schema and enrollment |
| OD-9 admin protection | Production admin paths require Cloudflare Access, application MFA and RBAC | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) | Staff workflows, then policy approval before cutover |
| 4H dependency | SimpleWebAuthn preferred, subject to exact-version, provenance and advisory review, then installation approval | Approved ([record](PHASE4_APPROVED_DECISIONS.md#review-package-approvals)) as preferred only. Not approved for installation | 4H |
| OD-13 legal wording | Deferred until the business identity (D9) is confirmed | In force | Real use |
| OD-15 limits | Local policy only. Thresholds, Turnstile placement and spending limits need approval before activation | In force | Activation |
| Passwords, legacy import | Deferred (OD-3, OD-10) | In force | — |
| Budget | Incremental infrastructure budget $0 (OD-2) | In force | Any spend |
| Recovery boundary | [Reviewer boundary](#independent-review-and-corrections) for isolated local development | Approved | 4F authorization |

## Migration numbering

0001–0007 match HEAD. Untracked 0008 matches the original 4E archive. Additive `0009_rebind_provenance.sql` covers rebind only. Preserve all nine. E3 and any later schema work require separate approval and the next free number in authorization order. No reservations.

## Safe Git checkpoint plan

30 modified and 28 untracked paths, index empty. The proposed 53 paths comprise 51 whole files and two selected documents. Use the exact inventory in the ignored review folder. Exclude all five unrelated design paths, the tracker date edit and Phase 5 additions, and the handoff’s historical local inventory section. No broad staging.

1. Reconfirm `develop`, baseline, index and all untracked paths. Preserve original work. Capture a local file manifest and hashes for review. A commit of the baseline alone omits all 4E work.
2. Review the exact package pair, migrations 0008 and 0009, Worker sources, synthetic tests, project docs and five standalone design files together. Exclude credentials, cookies, local environment files, D1 state, generated output, private logs, benchmarks and restricted media. Never stage the entire tree indiscriminately.
3. Only after owner approval, stage reviewed paths explicitly. Inspect the staged patch and file list, check whitespace and sensitive data, and verify no unrelated changes or omitted imports. Preserve the implementation and its tests together. Record a local checkpoint SHA with outstanding review status.
4. Before any separately authorized push, check current branch divergence, deployment triggers, preview isolation, hooks and verification-only CI. If uncertain, retain the local commit. Publish only to develop without force. Record the exact SHA and CI result. No main change or release.

## Parallel AGY design assignment

Delivered as [ten standalone views](../design/auth-prototypes/index.html) based on the [existing UI review](PHASE4_UIUX_ARCHITECTURE_REVIEW.md). The design includes initials and separates optional customer alerts from mandatory critical and staff notices.

Use fictional data and static mockups only. No shipping HTML, CSS, JS, route, flag, provider, API, cookie or session changes. Do not imply successful delivery or recovery. Functional integration belongs to 4I.
