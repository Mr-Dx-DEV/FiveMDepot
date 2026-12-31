# Consolidated owner decisions

14 December 2026 · Only open items. Already approved decisions are not repeated. "Reviewer" means the independent
security reviewer should also agree.

**OQ1–OQ20 were decided on 14 December 2026. See [OWNER_DECISIONS_RECORD](OWNER_DECISIONS_RECORD.md), which governs.
G0 remains open.**

## Now

| ID | Decision | Recommendation |
|---|---|---|
| G0 | Name the independent reviewer for 4E, then accept or reject; approve commit and `develop` push | A reviewer who did not prepare the package |

## Before 4F (batch A)

| ID | Decision | Recommendation | Reviewer |
|---|---|---|---|
| OQ1 | Onboarding with an attached identity whose 24 h deadline passed: what then? | Fresh mailbox proof removes the never-activated row and its identity, then restarts. Needs explicit approval because it deletes an identity | yes |
| OQ2 | Approve a `mail_deliveries` migration | Yes; reconciliation cannot survive restarts without it | |
| OQ3 | May a user resend (after 60 s) while the previous delivery is `unknown`? | Yes, as a new operation that supersedes the old proof; the server itself never resends | |
| OQ4 | What triggers a "new sign-in" notice without stored device or country? | Notify on every new magic-link or provider sign-in, opt-out allowed, unless OQ9 adds coarse data | |
| OQ5 | Add non-consuming `proof/inspect` so C4 can show the masked address | Yes, same-browser only, rate limited | yes |
| OQ6 | Budget for mandatory critical notices | Combined + routine pools, never the recovery reserve; queue if exhausted | |
| OQ7 | Authorize 4F and 4G as one batch with an internal checkpoint | Yes (the current brief says stop before 4G) | |

## Before 4G

| ID | Decision | Recommendation | Reviewer |
|---|---|---|---|
| OQ8 | Deletion grace: stay `active` with a restricted request record, or true `pending_deletion` status | Restricted record; far smaller schema change, but enforcement is in the application | yes |
| OQ9 | Store coarse device label and country for the session list | No for now; show method and times | |
| OQ10 | Include unlinking in 4G (currently deferred) | Defer until linking is enabled | yes |
| OQ11 | Offer "cancel this change" from the old address | No in first release; notify only and give a support route | yes |

## Before 4H

| ID | Decision | Recommendation |
|---|---|---|
| OQ12 | SimpleWebAuthn exact version and installation | After provenance and advisory review |
| OQ13 | Enrollment and bootstrap procedure | As in the 4H checklist |
| OQ14 | Break-glass when every factor and code is lost | Offline, audited, one-off operator runbook through the Cloudflare account |
| OQ15 | Roles and permissions at launch, and who is staff | One `owner` role plus permission map; add roles when a second person exists |
| OQ16 | Are synced passkeys acceptable as one of the two factors? | Yes for one; the second must be a separate device or hardware key |
| OQ17 | Exact Access policy and admin path list (approve before cutover) | All `/admin*` and `/api/v2/admin*` aliases, owner identity only |

## Before hosted work and commerce

| ID | Decision | Recommendation |
|---|---|---|
| OQ18 | 4J reviewer, scope and any spend; preview host | Separate reviewer; try the protected `workers.dev` preview first |
| OQ19 | Create a Tebex test store for the spike | Yes, after the D3 legal check |
| OQ20 | Allow commerce offline core (S1–S2) before Phase 4 finishes | Optional; yes only if it does not delay review capacity |

## Still open from earlier records (not new)

Passwords (OD-7, deferred) · legal wording and business identity (OD-13, D9 master plan) · retention legal review
(OD-14) · Turnstile placement, hosted thresholds and spending limits (OD-15) · payments legality (D3) · subscriptions
(D4) · rights-cleared catalogue (D5) · currency, VAT display and regional pricing for Tebex · refund policy wording.
`D3`–`D5` and "D9 master plan" above are master-plan IDs; the `OQ#` items are the new questions from this preparation.
