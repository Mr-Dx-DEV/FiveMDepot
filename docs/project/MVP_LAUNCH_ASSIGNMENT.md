# MVP launch assignment

17 December 2026. One handoff for the implementing session. Start after the authentication candidate is on
`develop` with green CI. It authorizes local work only. Deployment, remote migration, provider accounts,
real payments, commits and pushes each need their own owner approval.

Read first: [authentication acceptance](HOSTED_AUTH_ACCEPTANCE.md), [commerce candidate](COMMERCE_CANDIDATE.md),
[hosted handoff](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026), `AGENTS.md`.

## Part 1: local implementation, needed for launch

**Current scope.** [MP32A DESIGN GO](COMMERCE_CANDIDATE.md#mp32a-independent-architecture-disposition) covers the [one replacement assignment](COMMERCE_CANDIDATE.md#mp32a-single-implementation-contract). Separate local authorization required. The original task list below is historical where superseded.

**Update, MP32B: items 1–12 are built locally and wait for an independent review ([handoff](COMMERCE_CANDIDATE.md#mp32b-implementation-handoff)).** Earlier state: **Items 1–10 implemented locally. [MP30B HOLD](COMMERCE_CANDIDATE.md#mp30b-independent-disposition) on commerce recovery. Items 11–12 remain unbuilt.** The entry condition above (green CI on
`develop`) was met afterwards, on 17 December 2026: `dc6c14d` is published with green push and PR CI.

Do these in order. Use synthetic providers. Run on Windows, Node 22.

| # | Work | Done when |
| --- | --- | --- |
| 1 | **Join commerce to the accepted base.** Authentication's `index.ts`, commerce's five lines in `preview.ts` | Full check passes, commerce manifest refreshed, and a permanent test proves the production bundle has no commerce or Tebex code |
| 2 | **First-owner script and legal text publication** (H-1, H-2), as designed in the acceptance record | Every refusal case tested. `production` refused. Not in either bundle |
| 3 | **Limit refused staff requests** (H-3) | A flood without an Access assertion writes no rows, or a bounded number |
| 4 | **Staff commerce actions** (C-5). Add commerce actions to the identity code's closed list, with a single-use passkey confirmation tied to the action, target and session, at most five minutes old | Owner can refund, grant, revoke and settle a review. Wrong role, stale, reused and mismatched confirmations are refused. Each write has an audit row |
| 5 | **Public store pages** (C-8). Product, cart and checkout use the new API, with no call to `api/v1.php` | Browser tests for guest, signed-in, empty cart, price change, unavailable product, 390 and 1440 px, keyboard |
| 6 | **Tebex basket sign-in.** The Cfx.re step before products are added, with return addresses from `SITE_ORIGIN` only | Mock round trip, cancel, expiry and replay tested. Real header and quantity meaning stay marked unconfirmed until the test store |
| 7 | **Payment reconciliation.** A scheduled job that finds lost events and stuck checkouts and sends differences to review | Lost, late, duplicate and out-of-order events end in the right state. It never grants access on a mismatch |
| 8 | **Order emails.** Send the queued order, refund and dispute messages through the existing mailer and limits | Each is sent once, failures are recorded, and sign-in mail keeps its reserve |
| 9 | **Product delivery.** Show Tebex delivery to Cfx.re and enforce purchase holds. | Verify ownership and line restrictions locally. Prove actual delivery and withdrawal in the authorized test store. Private files deferred |
| 10 | **Commerce through the preview Worker.** Run the purchase journey against the Wrangler preview bundle, not the lab | Sign-in to delivery passes in a browser with a synthetic Tebex |

Then freeze one candidate with hashes and evidence. A session that wrote none of it reviews commerce and items 2 to 4.

**Still missing, found on 17 December 2026 (MP30A).** Both are small, needed for launch and not part of the frozen candidate. Build them after its review, with approved content only:

| # | Work | Done when |
| --- | --- | --- |
| 11 | **Checked product import.** Local synthetic drafts first. | Dry run, repeat without duplicates, reject production. No verified rights or publication on import. Rights evidence required before sale |
| 12 | **Pages for Terms, Privacy, refunds and contact.** Sign-up records version and fingerprint of the Terms and Privacy, but no page shows them | The text shown has the fingerprint that was published. Linked from sign-up, checkout and footer |

**Owner decision, 17 December 2026:** items 11 and 12 are part of the one implementation package after the [design review](COMMERCE_CANDIDATE.md#mp31-architecture-reviewer-assignment). Until real content is approved, use synthetic fixtures and unpublished placeholders ([limits](COMMERCE_CANDIDATE.md#design-g-mvp-11-and-12)). First launch with products delivered by Tebex only. R2 is deferred.

**Item 11 in detail.** A checked file per release with category, product (slug, title, texts, price, currency), media and Tebex package. The script validates everything first, prints a dry run and then writes in one batch. Products arrive as drafts without verified rights. The owner records the rights, maps the package and publishes through the existing staff pages. Media must pass the asset policy. Tests: bad file, unknown category, second run, changed price, missing rights, production refused. Needs from the owner: licence evidence (9.2), texts, prices, package IDs.

**Item 12 in detail.** Cart, checkout and account pages already link to `terms`, `privacy`, `refunds` and `contact`, and none of these pages exists. Build the four pages from approved text files, show version and date, and test that the Terms and Privacy shown have the published fingerprint. Add the links to sign-up. Update the asset policy and its tests, and the sitemap. Needs from the owner: seller details, support address and approved texts (9.1, 9.3, D9). Structure and tests can be built before the texts are final. Nothing is published with placeholder text.

The state of everything is on the [main board](TASK_TRACKER.md#main-master-task-board).

## Part 2: owner actions

Safe to start now: rotate the exposed credentials and remove the seeded administrator on the legacy site,
collect licence evidence for each product, and get legal advice on payment channels, seller details, refunds,
Terms and Privacy.

After the candidate is accepted and published, each with its own approval:

1. Access on every preview address, with the existing service token and third Access app resolved. Decide on one
   exact-path exception each for the Resend and Tebex webhooks.
2. DNS for `auth-preview.fivemdepot.com` on the preview Worker.
3. Verify actual migration history, independent evidence and authorized backups. Rehearse Option B on an isolated copy. Apply only the separately approved migration set under [step 8](MANUAL_SETUP.md#hosted-handoff-22b-17-december-2026).
4. Google, Discord, Turnstile and Resend test accounts, then their secrets, entered by the owner.
5. Preview deployment, then the first-owner procedure with two physical passkeys and a witness.
6. A private Tebex test store. Confirm its cost first. Test transactions only.

## Part 3: before production

- Hosted check of every sign-in, email, recovery, staff and purchase path on the exact release revision.
- Independent Phase 4J sign-off, and an independent commerce acceptance.
- Rehearsed rollback of the Worker, assets and D1. Commerce data epoch set for production.
- Production configuration designed and reviewed. The production Worker has no identity, commerce or database today, and its
  approved origin list is empty on purpose.
- Only products with recorded rights in the catalogue. `main` protected, with the Windows check required. It is not protected today.
- A written release approval from the owner.

## After launch

Google and Discord account linking, extra staff roles and invitations, quantities above one, wider dashboard and
reporting pages, styled 404 for private paths, passwords, and other payment providers for non-FiveM services.
