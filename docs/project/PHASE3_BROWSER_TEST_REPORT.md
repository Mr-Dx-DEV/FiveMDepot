# Phase 3 browser verification

13 December 2026 · Windows · Local Worker only · **PASS for the review scope**

Playwright Core 1.66.0 launched installed Chrome 159.0.8154.59 headless with fresh browser contexts. No personal profile, extension, provider credentials, payments or production traffic. Requests outside localhost were intercepted. Google Fonts did not load, so the screenshots show fallback fonts. These are Chromium viewport tests, not physical-device, Safari, screen reader or full accessibility certification.

The server used `npm run dev -- --persist-to .wrangler/p3qa/state --port 8787 --ip 127.0.0.1` with Wrangler development, local D1 and synthetic rows only. The same persistence directory was passed to the migration and seed scripts. The local harness and PNGs are ignored under `.wrangler/p3qa/`. Files prefixed with `initial` predate fixes. Examples of final captures include `1440-1.png` (store), `1280-light.png`, `768-4.png` (product), `390-drawer.png`, `390-filters.png` and `390-page2.png`.

| Viewport | Page checks | Navigation, search, sort and filters | Paging, reload and back | Theme |
|---|---:|---|---|---|
| 1440 × 900 | 12/12 | Pass | Pass | Dark and light |
| 1280 × 800 | 12/12 | Pass | Pass | Dark and light |
| 768 × 1024 | 12/12 | Pass, drawer and filters | Pass | Dark and light |
| 390 × 844 | 12/12 | Pass, drawer and filters | Pass | Dark and light |

- Each size covered home, store, Scripts, Jobs, police job, starter pack, free assets, empty category, server packs, draft, missing product and malformed sort/page fallback. Inspected representative captures. Checked headings, image alt attributes, basic control names, image loading, document width, canonical and Open Graph metadata, structured-data blocks and the empty state. No unexpected console errors, exceptions, failed catalogue requests, missing images or horizontal document overflow on the final matrix.
- Exercised category search, QBCore filtering, exact $19.99 range, clearing, both price orders, browser Back, header search, product installation and review tabs and related product navigation. Checked drawer open, Escape and selection at narrow sizes. The local cart item link resolves to the product without calling checkout.
- Added 26 temporary matching synthetic products to this isolated test state. Next showed the remaining two, page 2 survived reload, Previous restored 24 and retained search and sort. Canonical and collection metadata reflected page 2. A separate JavaScript-disabled context followed the SSR Next link. Removed only the temporary rows and rechecked the nine fixtures.
- Followed five 301 chains from product, category, shop, free-assets and sitemap.php. All 27 distinct same-origin link targets collected from the final matrix resolved after redirects. This checks HTTP destinations, not the availability of later-phase services behind legacy HTML pages.
- Negative cases intentionally logged HTTP errors. Draft and missing product pages returned 404. Playwright delayed and injected a 503 on each of the listing, product and home reads. The store showed a busy skeleton, then the pages displayed safe failures. Real missing-binding and D1 failures were tested separately in workerd.

## Findings and limits

The original cart drawer duplicated the origin. Category art requested a nonexistent nested image. The price form disallowed cents, client metadata overwrote SSR, desktop showed a redundant mobile filter button and the promo strip covered the drawer. The original public pages probed unavailable v1 identity and quote routes. The initial link pass found missing contact, terms, privacy and refunds pages. Catalogue pages no longer advertise those missing destinations or promise purchases. Their content, live authentication, legal approval, delivery and payment integrations remain pending. The legacy API guard still returns 503. No Cloudflare preview, external font rendering, live login, purchase or real file access was tested.
