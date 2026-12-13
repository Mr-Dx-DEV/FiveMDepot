# Restricted preview browser verification

13 December 2026 · **Hosted browser PENDING**. The owner confirmed successful sign-in to the protected preview in regular Chrome. The verification error occurred in the temporary automated browser. The runner stopped at personal sign-in with zero authenticated requests. The exact cause was not independently established. Do not retry a production challenge in Playwright. The [48 earlier checks](PHASE3_BROWSER_TEST_REPORT.md) used a different local fixture.

## Supported owner sign-in

1. Open a current Microsoft Edge window yourself. Select **Profile → Browse as guest** following [Microsoft's Guest instructions](https://support.microsoft.com/en-us/edge/sign-in-and-create-multiple-profiles-in-microsoft-edge). Keep it separate from personal profiles and browser automation.
2. Open [the protected preview](https://fivemdepot-preview.taneon88.workers.dev/) in that guest window. Verify the Cloudflare Access sign-in page. Stop on an unexpected redirect. Use the configured owner login. If a PIN is already offered, request one for the approved address and enter it only on the Access page.
3. Confirm the browser returns to the same preview hostname. Open [health](https://fivemdepot-preview.taneon88.workers.dev/api/health) in the same guest session. Require preview environment and version `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e` for this checkpoint. If the challenge returns, reauthenticate manually. A different deployment needs its own results.
4. Use the checklist below in the guest window. Do not connect Playwright or export browser state. Record only route, first status, viewport and pass/fail observations. Do not share credentials, login URLs, request headers, HAR files, console dumps or identity information. Close every guest window when finished.

If the challenge fails again in an ordinary browser, stop. Check the time and denial reason under Zero Trust → Logs → Access authentication logs if available. A challenge can fail before an Access login event exists. See the [authentication options](MANUAL_SETUP.md#hosted-qa-authentication). Do not weaken protection.

## Separate local preview-fixture evidence

13 December 2026. Chrome 159.0.8154.59, Wrangler on loopback, existing synthetic Miniflare state, preview mode and the approved HTTPS canonical origin. The browser was restricted to loopback. No remote data writes or profile reuse.

- **32 HTTP checks** passed across health, 25 exact published slugs in two pages, category, search, framework and amount filters, related products, featured, free and pack sections, 422 and 405 responses, hidden and missing pages and API responses, held-back media 404s, sitemap, robots and four 301 redirects.
- **28 page checks** passed across seven pages and four target viewports. No broken images, horizontal overflow, unhandled exceptions, incidental console errors or failed API responses were observed in that matrix. Store, Jobs and Ferry SSR included the expected canonical and Open Graph URLs, title, description, JSON-LD and no invented offer or review schema.
- Further local checks verified all six sort options against the API, rating fallback, price bounds, ESX, QBCore, filter clearing, history, pagination, related navigation, theme toggle, empty states, loading and simulated 503 recovery. A first mobile check tried to close the already closing drawer. Waiting for the automatic close verified the keyboard menu, mobile search and related navigation. PHP, SQL and environment samples returned 404. Admin, dashboard redirect, JS, CSS, API and crawl responses carried noindex.

### Local Lighthouse 13.8.0 on /store

One cold navigation per preset with temporary Chrome profiles and external HTTPS requests blocked. The store API returned 200. Measurements exclude the Access flow, remote D1 and network latency. Do not compare them directly to hosted performance.

| Preset | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Mobile | 86 | 93 | 100 | 66 | 1.41 s | 1.60 s | 0 ms | 0.259 |
| Desktop | 95 | 94 | 100 | 66 | 0.40 s | 0.40 s | 0 ms | 0.130 |

A diagnostic run identified a shift of the main store container, footer badge text at 4:1 contrast, a footer heading skip and product button accessible names that omitted the visible phrase “Add to cart”.

### Local storefront regression

13 December 2026. The store now reserves space for navigation and renders child category links in the initial HTML. Footer badges use the secondary text color. Filters and footer sections use level-two headings. The cart buttons include their visible label and product title. A desktop diagnostic also found and prompted removal of an inconsistent accessible name on the Sign in link.

The rebuilt preview fixture passed 28 page checks in Chrome 159 across the four target sizes. The matrix covered the shared header and footer, store filters and pagination, mobile navigation, empty states, error recovery and SSR metadata. There were zero observed layout overflows, broken images, unexpected console errors, page exceptions or API failures in the seven-page matrix. The final desktop diagnostic after the Sign in fix cleared the remaining label mismatch.

| Local store preset | Performance | Accessibility | Best practices | SEO | FCP | LCP | TBT | CLS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Mobile | 99 | 100 | 100 | 66 | 1.40 s | 1.61 s | 0 ms | 0 |
| Desktop | 100 | 100 | 100 | 66 | 0.40 s | 0.40 s | 0 ms | 0 |

Lighthouse 13.8.0 measured one cold local navigation per preset with external HTTPS blocked. The mobile sample preceded the desktop-only Sign in adjustment. Both presets flagged the intentional crawl restriction. Hosted performance, remote application behavior and the deployed version's accessibility still require an authorized run.

## Manual checklist for the hosted preview

Record browser version, deployed version, viewport, status and redacted observations. Use 1440×900, 1280×800, 768×1024 and 390×844. Leave checkboxes open until witnessed.

- [ ] Inspect homepage, store, breadcrumbs, back/forward navigation, mobile menu and both themes. Check keyboard focus, labelled controls, contrast, broken assets, console errors and horizontal overflow.
- [ ] Open `/store` and `/api/v2/catalogue/categories/all`. Expect 25 published products, 24 then one, with no duplicates. Try newest, featured, price up/down and popular. Rating currently falls back to featured.
- [ ] Navigate Scripts → Jobs. Confirm 24 scripts, two jobs, one free item and one server pack. Search for ferry, check QBCore (two), ESX (one), price bounds and clearing filters. Check filter persistence in navigation.
- [ ] Open `/products/preview-ferry-job`, confirm the fictional sale price 19.99 and related products. Test `/c/free-assets`, `/server-packs`, `/c/coming-soon` and a no-match search. No checkout, claim or download.
- [ ] Inspect the first response for `/product.html?slug=preview-ferry-job`, `/category.html?c=jobs`, `/shop.html?category=script&search=ferry` and `/sitemap.php`. Expect 301 to clean same-origin targets and retained search.
- [ ] Confirm missing slugs and preview-draft, preview-unverified and preview-archived return 404 on product HTML and API. Verify authorized requests for both held-back WebPs return 404.
- [ ] Use browser-only throttling and temporary request blocking on a catalogue fetch to test loading, recoverable error and retry. Clear overrides immediately. Do not cause server failures.
- [ ] Inspect raw HTML before client rendering. Check one title and description, canonical and Open Graph URLs on the preview origin, JSON-LD matching visible content, no invented reviews, seller or price offers. Verify static, dynamic and private response noindex, robots disallow all and sitemap lists 25 product URLs without hidden, private or production URLs.
- [ ] Only if a normal authenticated browser supports measurement without automating challenge completion, run one mobile and one desktop Lighthouse navigation against the store. Stop if a challenge appears. Verify the measured URL, title and screenshot show the store. Discard login-page runs. Record scores, LCP, CLS, TBT, environment and date without uploading reports. Do not interpret a noindex SEO warning as authorization to remove noindex.
- [ ] Check the actual session lifetime and denial for an unauthorized identity with owner participation. Do not change policy to facilitate testing.

See the [restricted test plan](PREVIEW_TEST_PLAN.md) for API and parity follow-up.
