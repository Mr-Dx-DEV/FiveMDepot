# FiveMDepot commerce UI/UX prototype (Phase 5)

> **Non-shipping design deliverable. Synthetic data only.** No payments, payment fields, network
> requests, storage or cookies. It does not authorize Phase 4F or Phase 5 implementation.

Design basis: [PHASE5_COMMERCE_ARCHITECTURE](../PHASE5_COMMERCE_ARCHITECTURE.md).

## Preview

Open `index.html` in a browser (double-click, or `start docs\design\commerce\prototypes\index.html`).
No server or build. Keep the folder in place: colours and type come from
`../../auth-prototypes/tokens.css`.

Review controls: theme, accent, viewport (1280 / 768 / 390), buyer (active / guest / unverified),
data (normal / loading / empty / service error / stale cache), currency, design notes, reset.
State lives in memory; reload resets it.

## Screens

| Screen (`#hash`) | Covers |
|---|---|
| `#product` | Details, purchase options, sale price, ownership / suspended / unavailable states, optional hypothetical quantity package |
| Cart drawer | Remove, undo, quantity, excluded items, totals |
| `#cart` | Full cart, estimate before tax, empty state |
| `#checkout` | Guest and unverified gates, review, coupon (`DEMO10`; five bad codes lock it), terms |
| `#redirect`, `#authorize`, `#hosted` | Basket creation, Cfx.re authorization and hosted checkout stand-ins |
| `#result` | Pending, paid, delayed, review, failed, cancelled |
| `#orders`, `#order/<id>` | Open checkout, history, receipt details, refund request, refund / dispute / chargeback transitions |
| `#library` | Active, suspended and revoked entitlements; disabled download placeholders |

Happy path: Cart → Checkout → accept terms → Continue → Simulate authorization → Simulate payment →
`payment.completed` → Library.

## Capability status

On-screen notes carry one of three labels, taken from the architecture document.

- **Verified** (Tebex documentation): hosted checkout redirect, basket coupons, the six pay-in
  currencies for regional pricing, payment / refund / dispute webhooks.
- **Unverified**: Cfx.re authorization behaviour for FiveM, Asset Escrow delivery and revocation,
  refund initiation and partial refunds.
- **Proposal**: login required (no guest purchase), single currency first, ID-only cart, refund
  *request* workflow, entitlements in Phase 5 with downloads in Phase 6.

Quantity controls appear only for a clearly labelled hypothetical package: scripts and assets are
fixed at quantity 1. Subscriptions, gift cards, gifting and creator codes are not designed.

## Accessibility design

Skip link, one `h1` per screen with focus moved on navigation, native modal `<dialog>` for the drawer
and refund form (Escape and focus return), labelled controls, `aria-live` announcements, errors tied
to fields, `prefers-reduced-motion`, `forced-colors`, narrow layouts by container query.

## Verification (14 December 2026)

Headless Chrome, `file://`, driven by a temporary script outside the repository: 91 checks passed,
0 failed. Covered: main flows and failure paths, terminal refund state, double-click producing one
order, focus and Escape behaviour, unnamed controls, duplicate IDs, one `h1`, horizontal overflow at
1280 / 768 / 390 / 320 px, no console errors, no network requests.

Independent offline Edge recheck after corrections passed 280 layout cases (seven main views ×
five presets × four widths × two themes), 59 interaction assertions and 40 additional flow checks
with reduced motion. Checked keyboard navigation, dialog focus, validation, cart changes, interrupted
checkout, payment outcomes, refunds, disputes and library access labels. Only the HTML, two local
stylesheets and script loaded. No page or console errors. Screen readers, measured contrast, Firefox,
Safari, real touch devices, 200% zoom and forced colors remain unverified.

Shipping isolation: `docs/` is in `FORBIDDEN_TOP_DIRS` (`scripts/asset-policy.mjs`) and not in
`PUBLIC_FILES`; no shipping file refers to this folder.

## Limitations

- Prices, tax, discount, ownership and order events are invented. Real amounts must come from Tebex;
  the mock arithmetic must not be copied into the Worker.
- Tebex pages are stand-ins and do not reflect their real appearance.
- Legal wording, licence text and artwork are placeholders.

## Before integration

1. Tebex spike (architecture step 5.0): authorization, `custom` round trip, escrow, refunds, retries.
2. Phase 4 sign-in, sessions, CSRF and account UI approved and mounted.
3. Owner decisions: default currency, VAT display, regional pricing, subscriptions (D4), rights-cleared
   catalogue (D5), legal check and policy pages.
4. **Coupon sequencing remains open (COM-9).** The mock previews a fictional discount before
   authorization. Architecture §4 proposes creating a basket, authorizing the buyer, adding packages,
   applying the code and reading back totals. Confirm the store-specific ordering during the approved
   spike. Decide whether to collect the code early or after authorization and when to show revised
   totals for confirmation. Only the refreshed Tebex basket can supply real amounts.
5. Replace the mock with server data: `POST /api/v2/cart/quote`, order history and entitlements.
