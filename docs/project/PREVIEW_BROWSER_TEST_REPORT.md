# Restricted preview browser verification

13 December 2026 · **PENDING**. The protected preview passed 34/34 anonymous cases after an initial edge retry. A fresh Playwright Chrome session reached the owner sign-in challenge. No authenticated test result is inferred from that page. The [48 earlier checks](PHASE3_BROWSER_TEST_REPORT.md) were local.

## Owner sign-in after activation and anonymous checks pass

In a fresh browser session open the exact HTTPS workers.dev address confirmed under Workers & Pages → fivemdepot-preview → Settings → Domains & Routes. Confirm the Cloudflare Access challenge before continuing. Sign in personally with the configured verified identity and complete any email or MFA prompt directly in the browser. Verify return to the same preview hostname. Stop on an unexpected domain, public page before login or request for a production credential. Do not export a profile, cookies, JWTs, login URLs, network archives or OTPs.

## Manual checklist if an authorized automation session is unavailable

Record browser version, deployed version, viewport, status and redacted observations. Use 1440×900, 1280×800, 768×1024 and 390×844. Leave checkboxes open until witnessed.

- [ ] Inspect homepage, store, breadcrumbs, back/forward navigation, mobile menu and both themes. Check keyboard focus, labelled controls, contrast, broken assets, console errors and horizontal overflow.
- [ ] Open `/store` and `/api/v2/catalogue/categories/all`. Expect 25 published products, 24 then one, with no duplicates. Try newest, featured, price up/down and popular. Rating currently falls back to featured.
- [ ] Navigate Scripts → Jobs. Confirm 24 scripts, two jobs, one free item and one server pack. Search for ferry, check QBCore (two), ESX (one), price bounds and clearing filters. Check filter persistence in navigation.
- [ ] Open `/products/preview-ferry-job`, confirm the fictional sale price 19.99 and related products. Test `/c/free-assets`, `/server-packs`, `/c/coming-soon` and a no-match search. No checkout, claim or download.
- [ ] Inspect the first response for `/product.html?slug=preview-ferry-job`, `/category.html?c=jobs`, `/shop.html?category=script&search=ferry` and `/sitemap.php`. Expect 301 to clean same-origin targets and retained search.
- [ ] Confirm missing slugs and preview-draft, preview-unverified and preview-archived return 404 on product HTML and API. Verify authorized requests for both held-back WebPs return 404.
- [ ] Use browser-only throttling and temporary request blocking on a catalogue fetch to test loading, recoverable error and retry. Clear overrides immediately. Do not cause server failures.
- [ ] Inspect raw HTML before client rendering. Check one title and description, canonical and Open Graph URLs on the preview origin, JSON-LD matching visible content, no invented reviews, seller or price offers. Verify static, dynamic and private response noindex, robots disallow all and sitemap lists 25 product URLs without hidden, private or production URLs.
- [ ] In a signed-in browser run one mobile and one desktop Lighthouse navigation against the store with session storage preserved. Verify the measured URL, title and screenshot show the store. Discard login-page runs. Record scores, LCP, CLS, TBT, environment and date without uploading reports. Do not interpret a noindex SEO warning as authorization to remove noindex.
- [ ] Check the actual session lifetime and denial for an unauthorized identity with owner participation. Do not change policy to facilitate testing.

See the [restricted test plan](PREVIEW_TEST_PLAN.md) for API and parity follow-up.
