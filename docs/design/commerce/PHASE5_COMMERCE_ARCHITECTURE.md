# Phase 5 commerce architecture (Tebex)

14 December 2026 · **Proposal for owner review. Planning only, no implementation authorized.**
Phase 4E awaits independent security approval. Nothing here changes that gate.

Builds on [MASTER_PLAN](../../project/MASTER_PLAN.md) §4, [MIGRATION_PLAN](../../project/MIGRATION_PLAN.md)
(§4.2, §7 COM-1–11), [ARCHITECTURE_REVIEW](../../project/ARCHITECTURE_REVIEW.md) (webhook and ledger rules),
[SECURITY_AUDIT](../../project/SECURITY_AUDIT.md) (H2, H3) and the
[Phase 4 decisions](../../project/PHASE4_APPROVED_DECISIONS.md).

Evidence labels: **Verified** = stated in Tebex documentation fetched 2026-12-14 (§16).
**Unverified** = not found there; prove it in the spike before depending on it.
**Proposal** = this document's recommendation.

## 0. Summary

- Tebex owns price, tax, discounts, payment, refunds and disputes. Tebex is the seller of record.
- The Worker owns presentation, the local cart, the order ledger, entitlements and reconciliation.
- Hosted checkout redirect only. No card data and no Tebex.js in the first release.
- Buyers need an active site account before checkout. Access is never granted by email match.
- Order of work: spike, then listings, checkout, webhooks, reconciliation, history.
- Selling stays blocked until the catalogue is rights-cleared (D5), whatever the code does.

```
Browser ── cart (localStorage) ──► Worker (Hono) ──► Tebex Headless API (listings, baskets)
   │                                   │  ▲
   └──── redirect to links.checkout ───┼──┼── signed webhooks from Tebex
                                       ▼  └── scheduled reconciliation ──► Tebex Plugin API
                                      D1: ledger, entitlements, outbox
```

Proposed modules, following the existing layout: `routes/store-commerce.ts`, `routes/webhooks-tebex.ts`,
`domain/orders.ts`, `domain/entitlements.ts`, `domain/pricing.ts` (pure, unit tested),
`lib/tebex-headless.ts`, `lib/tebex-plugin.ts` (narrow adapters with mocks).

## 1. Tebex integration and platform requirements

| Topic | Finding | Status |
|---|---|---|
| Headless base | `https://headless.tebex.io/api/accounts/{publicToken}` | Verified |
| Auth | Most calls need none. Protected calls use HTTP Basic: public token and private key. The private key has full account access | Verified |
| Client IP | A server creating a basket must send the customer's real IP (`ip_address`), which needs the private key | Verified |
| Buyer authorization | `GET /baskets/{ident}/auth?returnUrl=`. "Most stores" require it before checkout | Verified generically |
| FiveM / Cfx.re authorization behaviour | Which account, redirect and failure behaviour | **Unverified** (Q5) |
| Test environment | "There is no sandbox mode on Tebex." Test Mode adds an always-successful method; test payments create real records and webhooks | Verified |
| FiveM asset testing | Assets delivered by manual or test payments cannot be revoked | Verified |
| FiveM delivery | Native integration uses `sv_tebexSecret`; the game server polls every 60 s | Verified |
| Asset Escrow delivery to the buyer's Cfx.re account, and revocation on refund | Mechanism | **Unverified** |
| Plan requirement for Headless API or webhooks | Starter is free, Plus is optional | **Unverified** whether either needs Plus |
| Headless rate limits, webhook retry schedule | | **Unverified** |
| Requirements for custom storefront disclosures | None found | **Unverified**, include in legal review |

Compliance boundary (AGENTS.md §2.8): FiveM content is sold and unlocked only through Tebex. The Cfx.re
licence terms were not re-fetched for this document; the owner's legal check (D3, MANUAL_SETUP 7) stands.

## 2. Product and package mapping

- D1 keeps content, SEO, media, licence/provenance. Tebex keeps the package and its price.
- **Proposal:** a separate `product_packages` table, one active package per product and environment,
  `package_id` unique. Mapping is by explicit ID, never by name or slug.
- A product is **purchasable** only if: published, rights verified, mapped, package present in the last
  successful sync, and price currency known. Otherwise show it without a buy button.
- Default quantity 1, gifting and quantity selection disabled in Tebex for scripts and assets. Server
  packs map to one package whose granted products are listed in D1 and **snapshotted on the order**.
- Sync: scheduled Worker (Cron Trigger) plus a manual admin refresh. Upsert into a cache, mark missing
  packages inactive, never delete. On sync failure serve the last good cache; on stale cache beyond a
  set age (proposal 24 h) hide buy buttons.
- Existing `products.price_cents`, `sale_price_cents` and `currency` remain synthetic display values
  until mapping exists. Once mapped, the Tebex cache wins. Retire the columns later, additively.
- Unmapped or unknown package in a webhook: record the order, grant nothing, raise a reconciliation issue.

## 3. Regional pricing and currency

Verified: Tebex supports country-based regional pricing with per-package overrides, otherwise converts
the store default price. Pay-in currencies are USD, GBP, EUR, AUD, CAD and PLN; without extra currencies
everyone pays the default currency. Conversion carries a fee (2% documented for USD, GBP, EUR). Tax is
collected by Tebex, cannot be disabled, and is added on top unless VAT-inclusive mode is chosen. Package
responses carry `base_price`, `sales_tax`, `total_price`, `currency`, `discount`; `ipAddress` can be
passed when listing packages.

**Proposal**
1. First release: one store default currency. Show the cached base price and state that taxes and final
   currency are shown at checkout.
2. Never convert or calculate tax in the Worker.
3. SEO `Offer` JSON-LD uses the default-currency base price only.
4. Regional display later: cache keyed by country and currency, `Cache-Control: private` for personalised
   responses, no raw IP stored. Confirm the IP parameter's auth and limits first.
5. Store money as integer minor units plus ISO currency. Parse Tebex decimals with exact decimal
   conversion, not float multiplication. Ledger amounts are what Tebex reports, never recomputed.
6. Reports total per currency. Never add across currencies.

Owner decisions: default currency, VAT-inclusive or exclusive display, whether to enable regional pricing.

## 4. Cart and hosted checkout

Cart: `localStorage` list of product IDs only (keeps current vanilla JS style). `POST /api/v2/cart/quote`
returns current names, prices, availability and owned items (COM-1). The quote is informative; Tebex
decides the charge.

`POST /api/v2/checkout` (session, CSRF and Origin checks, rate limit, Zod body of product IDs):

1. Require an `active` user with verified email. Reject owned, unpurchasable or duplicate items.
2. Reuse an open checkout with the same user and item fingerprint; otherwise insert a `checkouts` row
   with a random `order_ref` and idempotency key.
3. Create the basket: canonical `complete_url` and `cancel_url` from `SITE_ORIGIN` (never the Host
   header, M1), real client IP from `CF-Connecting-IP`, `custom = { order_ref }`.
4. Authorize the basket. The return URL goes to a fixed route that looks up the pending checkout for the
   signed-in user. It accepts no caller-supplied basket ID or redirect target.
5. Add packages, apply coupon, re-read the basket, snapshot lines and totals, redirect to `links.checkout`.

Change from MASTER_PLAN §4 (proposal): send only `order_ref`, not `site_user_id`. The server already
holds that relation, and less identity data leaves the site.

The success page is **never** proof of payment. It shows "awaiting confirmation" and polls the order
until a webhook or reconciliation settles it. The cancel page keeps the cart. A local cancel does not
cancel anything at Tebex, so a later payment on an abandoned basket is still accepted and recorded (COM-7).

Remote calls never happen inside a D1 batch. A timeout after basket creation leaves an orphan basket,
which is harmless because no charge exists without the customer completing checkout.

## 5. Discounts, coupons, promotions

- Coupons and sales are created in the Tebex control panel. No site-side discount engine, and legacy
  `price_cart` promos are mapped to Tebex or retired (COM-9, ADM-8).
- The site applies a coupon with `POST /baskets/{ident}/coupons`, removes it with `.../coupons/remove`,
  and displays totals returned by the basket. Active sales come from `GET /sales`.
- Rate limit coupon attempts and return one generic failure to limit code guessing.
- Deferred: creator codes (extra fee, payout obligations), gift cards, automatic coupon creation through
  the Plugin API.
- Promotional wording must be transparent and lawful (Tebex Creator Agreement 4.4). No invented "was" prices.

## 6. Payment and order lifecycle

Checkout: `open → redirected → completed | abandoned | expired`. Abandoned is a UI state, not a fact about money.

Order (created from verified Tebex evidence only):

| From | Event or evidence | To | Access effect |
|---|---|---|---|
| none | `payment.declined` | `declined` | none |
| none, `declined` | `payment.completed`, all checks pass | `paid` | grant |
| none | completed but mismatched or unattributable | `review` | none |
| `paid`, `review` | refund pending (status 21) seen in reconciliation | unchanged, flagged | none |
| `paid` | `payment.dispute.opened` | `disputed` | suspend |
| `disputed` | `payment.dispute.won` | `paid` | restore |
| `disputed` | `payment.dispute.lost` | `charged_back` | revoke |
| any | `payment.refunded` | `refunded` | revoke |

Rules: `refunded` and `charged_back` are terminal and no later completion or dispute win revives them.
`payment.dispute.closed` has no documented outcome: record it and reconcile the status, change nothing.
Events may arrive in any order; a refund or dispute for an unknown transaction creates the order in that
state so a late completion cannot grant.

Checks before granting: `transaction_id` unused, `order_ref` matches a checkout of this environment,
every package mapped, quantities and currency match, amounts plausible against the basket snapshot
(discounts and tax come from Tebex). Any failure goes to `review`.

Recurring events: record and ignore until D4 is decided. Do not sell recurring packages before then.

## 7. Refunds and chargebacks

- Tebex is seller of record and responsible for chargebacks on licensed products. It can recover the
  amount and a fee (up to USD 20) from the creator when the fault is the creator's. Seller protection has
  conditions, including a USD 1,000 transaction cap and verifiable delivery.
- **Unverified:** who can initiate a refund and how. No site button moves money. Confirm in the panel.
- Site flow (COM-11): customer files a refund **request** on an owned order; staff with MFA review it;
  the refund is performed in Tebex; only the webhook or reconciliation changes order state.
- Revocation affects only grants from that order line. Another purchase of the same product keeps access.
- Partial refunds: no documented payload. Hold for manual review.
- Local revocation does not remove an already delivered file or escrow grant. Record external delivery
  state separately and verify escrow revocation in the spike.
- Keep evidence for disputes: order lines, terms version accepted, download log (Phase 6).

## 8. Webhook requirements

`POST /webhooks/tebex`, outside CSRF and session middleware, added to `run_worker_first`.

| Step | Requirement |
|---|---|
| Source | `CF-Connecting-IP` is `18.209.80.3` or `54.87.231.232`, else 404. Keep in configuration |
| Size and type | Cap the body (proposal 64 KiB), read raw bytes once |
| Signature | `X-Signature` equals HMAC-SHA256(webhook secret, hex SHA-256 of the raw body). Confirm hex casing with a test send. Constant-time compare before JSON parsing |
| Validation | `validation.webhook`: reply 200 with `{"id":"<received id>"}` |
| Schema | Zod on envelope `id`, `type`, `date`, `subject`; tolerate unknown fields; unknown types recorded as `ignored`, 200 |
| Idempotency | `UNIQUE (provider, event_id)`; same ID with a different `payload_hash` raises an alert, no action. Grants are also unique per order line |
| Commit | Event, guarded transition, entitlements, outbox row in **one** `db.batch()`. Each dependent statement is gated on the same transition marker, because a zero-row update does not fail a batch |
| Response | 2xx only after durable commit. Transient failure returns 5xx so Tebex resends |
| Logging | Event ID, type, outcome. No bodies, emails, IPs or secrets |

The existing `webhook_events` table fits and stores no body. Recovery of a lost event therefore relies on
resend and reconciliation (§10). Retries are finite, so MIGRATION_PLAN §6's "no payment events are lost"
must not be relied on.

Hosted preview blocker: preview is behind owner-only Cloudflare Access, which would reject Tebex. A
bypass limited to `/webhooks/tebex` on the preview host is needed, with owner approval. IP and signature
checks remain the control. Local tests use synthetic signed fixtures.

## 9. Purchase history

`GET /api/v2/account/orders` and `/orders/:id`, plus library entries from active entitlements.

- Filter by session user in SQL. Another user's ID returns 404. Paged, `no-store`, noindex.
- Show date, lines as snapshotted, Tebex amounts and currency, status, masked transaction reference.
- Open checkouts appear separately with resume or dismiss.
- Receipts and tax invoices come from Tebex. The site does not issue them.
- Legacy orders: import only after D7, read-only, never matched by email (MIGRATION_PLAN §4.3, OD-10).

## 10. Reconciliation and download entitlements

Reconciliation (Plugin API, `X-Tebex-Secret` = game-server secret key, 500 requests per 5 minutes):

- `GET /payments/{transaction}` to confirm a given order; `GET /payments?paged=1&page=N` to find missed ones.
- Cron, small bounded pages within Free-plan per-invocation limits, with a stored cursor. Also run after outages.
- Re-check `review`, `disputed` and recent `paid` orders for status changes.
- Apply corrections through the **same** transition function as webhooks. Never downgrade a terminal state.
- Unclear differences create a `commerce_issues` row for audited manual resolution.
- **Unverified:** whether responses carry `custom.order_ref`. If not, unknown payments stay in review.

This key can also act for the game server. Store it only as a Worker secret and confirm whether a
separate or narrower key exists. If unacceptable, fall back to a manual panel-export comparison.

Entitlements (Phase 5 records them, Phase 6 delivers files):

- One row per order line and product: `active | suspended | revoked`, with source `tebex_purchase`,
  `staff_grant` (audited, reason required, not for paid FiveM content) or `free_claim`.
- Access = user is active and at least one active row exists. Phase 6 checks this on every signed URL.
- Escrowed assets are delivered by Tebex/Cfx.re; the site row is a record, not the delivery mechanism.
- Free claims (COM-8) need confirmation that they are permitted for the item's licence.

## 11. Database proposals

Additive migrations only, numbered after the last one applied when Phase 5 starts (0008 is still
uncommitted). Text UUIDs, integer money, ISO-8601 UTC, `CHECK`ed enums, `ON DELETE RESTRICT`.

| Table | Key columns | Constraints |
|---|---|---|
| `tebex_packages` | package_id, name, base_minor, tax_minor, total_minor, currency, active, synced_at | PK package_id |
| `product_packages` | product_id, package_id | PK product_id, unique package_id |
| `checkouts` | id, order_ref, user_id, basket_ident, fingerprint, lines JSON, status, expires_at | unique order_ref, basket_ident |
| `orders` | id, transaction_id, checkout_id?, user_id?, status, currency, total_minor, tax_minor, gateway_fee_minor, last_event_at, last_op | unique transaction_id |
| `order_lines` | id, order_id, package_id, product_id?, title snapshot, quantity, paid_minor | unique (order_id, package_id) |
| `entitlements` | id, user_id, product_id, order_line_id?, source, status, granted_at, revoked_at | unique (order_line_id, product_id) |
| `refund_requests` | id, order_id, user_id, reason, status, decided_by | one open request per order |
| `email_outbox` | id, dedupe_key, template, user_id, status, attempts | unique dedupe_key |
| `commerce_issues` | id, kind, order_id?, transaction_id?, status, note | indexed by status |
| `webhook_events` | existing (0001/0002) | reuse |

`webhook_events` allows provider `tebex` only and has no environment column; separate databases provide
isolation. Keep buyer email, name and IP out of the ledger. A deleted account keeps an anonymised user
row (AUTH_DATABASE_DESIGN), so financial records survive; retention periods need legal review.

## 12. Development, preview, production

| | Development | Preview | Production |
|---|---|---|---|
| Tebex | Mock adapters, synthetic fixtures | Dedicated private **test store** in Test Mode | Live store (n3x.tebex.io) |
| D1 | local | `fivemdepot-dev` | `fivemdepot-db`, created only at approved cutover |
| Secrets | `.dev.vars`, fake values | `wrangler secret put --env preview` | owner sets |
| Webhooks | signed fixtures | preview URL with scoped Access bypass | live URL |
| Selling | impossible | test only | gated flag, off by default |

- Do not enable Test Mode on the live store: its test payments create real records, and test-delivered
  assets cannot be revoked. **Unverified:** whether a second store is allowed and free.
- Test packages should carry no real assets.
- Commerce is off unless an explicit flag and all secrets are present (fail closed). Routes stay unmounted
  until approved, as identity routes are now.
- `preview` and `development` environments only. No bindings added without real IDs.

## 13. Costs and owner requirements

Cost: target incremental spend **$0** on the Workers and D1 Free plans (OD-2). Cron Triggers and D1 fit
there at low volume, but CPU, query-per-invocation and daily write limits must be measured; disable what
exceeds them. Tebex takes transaction and conversion fees (current rates not checked; see Tebex pricing).
Plus is optional and not approved. R2 belongs to Phase 6.

Owner actions, none performed here:

1. D3 legal check, D4 subscriptions (recommend: none at launch), D5 rights-cleared catalogue, D9 identity.
2. Confirm the Tebex account: FiveM store type, approvals, payouts, currency, VAT mode (D16).
3. Create the test store and packages; map package IDs.
4. Set secrets: `TEBEX_PUBLIC_TOKEN`, `TEBEX_PRIVATE_KEY`, `TEBEX_WEBHOOK_SECRET` (D17–18), plus a new
   name for the Plugin API secret (proposal `TEBEX_SERVER_SECRET`). Never paste values into chat.
5. Approve the preview D1 migration, deployment, Access bypass and webhook registration.
6. Publish reviewed Terms, Privacy and Refund pages; decide refund policy wording.

## 14. Dependencies on unfinished Phase 4 work

| Need | Phase 4 item | State | Without it |
|---|---|---|---|
| Sessions, CSRF, Origin on buyer routes | 4C foundation, mounted routes | local only, not mounted | no checkout |
| Verified active accounts | 4D, 4E approval | 4E unapproved | no checkout |
| Recovery, interrupted onboarding, purchase email | 4F | on hold | buyers can lose access; no confirmation mail |
| Profile, export, deletion, holds with orders | 4G (OD-12 14-day grace) | not started | deletion rules for buyers undefined |
| Staff roles and mandatory MFA | 4H (OD-8 open) | not started | no admin order view or refund handling |
| Sign-in and account UI | 4I | not started | no purchase history pages |
| Independent audit, hosted verification, browser record | 4J, OD-0 | open | no hosted or production commerce |

Can proceed earlier with separate authorization: adapters and mocks, state machine and pricing domain,
schema design, webhook verification tests, the read-only listing cache.

A Cfx.re authorization on a Tebex basket identifies the delivery recipient. It does not prove ownership
of a site account and must not link or merge accounts.

## 15. Sequence and acceptance criteria

Each step needs its own authorization. `npm run check` passes at every exit.

| Step | Work | Accept when |
|---|---|---|
| 5.0 | Spike against the test store (needs owner setup) | Written answers for Cfx.re authorization, `custom` round trip, escrow delivery and revocation, refund initiation, retry behaviour, store plan needs. Real payloads saved as sanitised fixtures |
| 5.1 | Schema, adapters, pure domain | Fresh and populated upgrades pass; every transition and shuffled event order tested; decimal parsing tested |
| 5.2 | Listing sync and mapping (COM-2) | Prices match Tebex; unmapped, inactive or stale items cannot be bought; sync failure keeps the last good data |
| 5.3 | Webhook endpoint (COM-4, H3) | Bad IP, bad signature, oversize, replay, concurrent duplicate, conflicting duplicate and mid-batch failure all safe; validation handshake passes |
| 5.4 | Cart and checkout (COM-1, COM-3, COM-9) | Unauthenticated, bad CSRF, tampered items and owned items rejected; redirect targets fixed; double click yields one checkout |
| 5.5 | Entitlements, refunds, disputes (COM-5, 6, 8; H2) | One grant per line; refund revokes only that grant; no revival; no grant by email |
| 5.6 | Reconciliation | A deliberately dropped webhook is recovered once; rate and CPU limits respected |
| 5.7 | History, refund requests, admin view (COM-7, 11) | Cross-user access returns 404; admin writes need MFA and are audited |
| 5.8 | Preview end to end | Test purchase grants, refund revokes, results recorded; independent security review passed |

COM-10 stays out until D4. File delivery is Phase 6. Production selling additionally needs D3, D5, legal
pages and owner release.

## 16. Sources

Tebex documentation, fetched 14 December 2026. Re-check before implementing.

- [Webhooks](https://docs.tebex.io/developers/webhooks/overview)
- Headless: [endpoints](https://docs.tebex.io/developers/headless-api/endpoints.md), [authorization](https://docs.tebex.io/developers/headless-api/authorization.md), [create basket](https://docs.tebex.io/developers/headless-api/guides/baskets/create-a-basket.md), [authorize basket](https://docs.tebex.io/developers/headless-api/guides/baskets/authorize-a-basket.md), [coupons](https://docs.tebex.io/developers/headless-api/guides/coupons/apply-coupon.md), [checkout](https://docs.tebex.io/developers/headless-api/guides/checkout.md), [testing](https://docs.tebex.io/developers/headless-api/testing.md)
- Plugin API: [authentication](https://docs.tebex.io/plugin/authentication.md), [rate limits](https://docs.tebex.io/plugin/rate-limits.md)
- [Regional pricing](https://docs.tebex.io/creators/tebex-control-panel/settings/checkout/regional-pricing.md), [VAT](https://docs.tebex.io/creators/tebex-checkout/vat.md), [chargebacks](https://docs.tebex.io/creators/tebex-checkout/seller-protection-and-chargebacks.md)
- [FiveM integration](https://docs.tebex.io/creators/tebex-control-panel/game-servers/fivem.md), [testing packages](https://docs.tebex.io/creators/tebex-control-panel/how-to-create-packages/how-to-test-a-package.md), [pricing plans](https://docs.tebex.io/creators/pricing-overview.md)
- [Creator Agreement](https://www.tebex.io/terms-creator-agreement)
