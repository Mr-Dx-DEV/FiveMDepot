# Phase 5 commerce integration sequence

14 December 2026 · **Planning only. No Tebex service configured.** Design and acceptance criteria live in the
[architecture](../commerce/PHASE5_COMMERCE_ARCHITECTURE.md) (§15) and [mock](../commerce/prototypes/README.md);
this page adds only order, gates and file touch points. FiveM sales stay on Tebex.

| Order | Work (architecture step) | Topic covered | Can start when | Blocked by |
|---|---|---|---|---|
| S0 | 5.0 spike on a Tebex **test** store | Cfx.re authorization, `custom` round trip, escrow, refunds, retries, coupon order | Owner creates test store (**OQ19**) | owner, D3 legal |
| S1 | 5.1 schema, mock adapters, pure `orders` / `entitlements` / `pricing` domain | Order states, refunds, disputes | Separate authorization; no Tebex account needed | none technical |
| S2 | 5.3 webhook endpoint with synthetic signed fixtures | Payment, refund, dispute events | S1 | spike confirms signature casing and payloads |
| S3 | 5.2 listing sync and product↔package mapping | Product integration | S0, S1 | rights-cleared catalogue (D5) |
| S4 | 5.4 cart quote and checkout | Cart, checkout, coupons, promotions | S3 | 4C–4E sessions mounted; coupon order from S0 |
| S5 | 5.5 entitlements; 5.6 reconciliation | Purchase reconciliation, refund and dispute effects | S2 | Plugin API secret decision |
| S6 | 5.7 order history, refund requests, admin view | Order history | S5, 4I | 4H for staff actions |
| S7 | 5.8 preview end to end | All | S0–S6 | deployment, Access bypass for `/webhooks/tebex`, review approvals |
| Later | Phase 6 signed downloads | Download entitlements | Phase 5 accepted | R2 enablement |

S1 and S2 are the only parts that do not wait on Tebex answers or Phase 4; running them early is **OQ20**.

## Touch points to plan for

| Area | Change |
|---|---|
| `worker/src/routes/` | `store-commerce.ts`, `webhooks-tebex.ts` (outside CSRF and session middleware) |
| `worker/src/domain/`, `lib/` | `orders.ts`, `entitlements.ts`, `pricing.ts`; `tebex-headless.ts`, `tebex-plugin.ts` |
| Migrations | New files at the next free number; reuse `webhook_events` |
| `wrangler.jsonc` | `/webhooks/tebex` in `run_worker_first`; Cron Trigger only when approved |
| `js/cart.js`, `js/store.js` | Cart keeps ids only; remove the stored legacy promo code (`fivemdepot-promo`), Tebex coupons replace it |
| `js/checkout.js`, `checkout.html` | Hosted redirect only; success page waits for webhook or reconciliation |
| Account | Orders and library screens; export gains orders; deletion keeps the financial ledger |
| Config | `TEBEX_PUBLIC_TOKEN`, `TEBEX_PRIVATE_KEY`, `TEBEX_WEBHOOK_SECRET`, `TEBEX_SERVER_SECRET`; fail closed if any is missing |

## Rules that must not be weakened

Success page is never proof of payment · no access by email match · `refunded` and `charged_back` are terminal ·
revoke only the affected order line · event, transition and grant commit in one batch · unmapped packages grant nothing ·
a deletion-pending account cannot check out · selling stays off until D3, D5, legal pages and owner release.
