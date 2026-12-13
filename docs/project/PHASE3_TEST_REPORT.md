# Phase 3 regression results

13 December 2026 · Windows native PowerShell · Node 26.13.0 · npm 11.20.0 · Wrangler 4.173.1

| Check | Observed result |
|---|---|
| `npm ci --offline --no-audit --no-fund` | PASS. Clean lockfile install, 208 packages. Cached packages used. npm flagged deprecated node-domexception and install scripts for workerd and esbuild. Both native tools ran. No dependency advisory audit inferred. |
| Original `npm run check` | PASS, 209/209 across 16 files |
| Final `npm run check` | PASS, 223/223 across 16 files, including TypeScript, ESLint, build, 182 Worker and 41 Node tests |
| `npm run verify:assets` | PASS on both builds. 74 allowed files, 2.01 MiB. Source, manifest, forbidden types and secret patterns checked. |
| `npm run cf-typegen -- --check` | PASS. Generated types current. |
| `npm run db:migrate:local` twice | PASS. Fresh isolated state, 8, 17 and 15 statements for 0001 through 0003 respectively, zero pending on replay. |
| `npm run db:seed:local` twice, `npm run db:migrations:list:local` | PASS. Eight statements per replay, zero pending migrations. |
| `npm run build:preview`, `npx --no-install wrangler deploy --dry-run --env preview` | PASS. 881.74 KiB bundle, 151.08 KiB gzip. Wrangler listed 82 entries including directories. ASSETS, CF_VERSION_METADATA and three variables only. No upload. |
| [Playwright](PHASE3_BROWSER_TEST_REPORT.md) | PASS, local Chrome. Four viewport sizes, 48 page checks, interaction, error, link and pagination runs separate from Vitest. |
| Hosted Windows CI | Pending at commit time. Match the exact pushed SHA and push event in [Actions](https://github.com/Mr-Dx-DEV/FiveMDepot/actions/workflows/ci.yml?query=branch%3Adevelop). Earlier 82-test runs cover a different revision. |
| Cloudflare preview | Not run. No remote database or preview deployment approved. |

D1 CLI runs used `--persist-to .wrangler/p3qa/final-state` for the final replay and `.wrangler/p3qa/state` for browser checks. D1 allowed `foreign_key_check` and returned zero rows. Local D1 denied `integrity_check` with SQLITE_AUTH. Read-only SQLite against the isolated local file reported `ok`. Six published synthetic rows, two drafts (one unverified), one archived. Upgrade tests compare existing settings and activity rows across migration and replay. Constraints cover keys, foreign keys, restrict/cascade, invalid values and publication rules.

## Coverage and failures during review

The original 209 tests remained. Ten additional Worker tests failed before the fixes. Four Node tests cover catalogue-only behavior, fallback claims, local build isolation and storefront integration. A first validation edit incorrectly chained Zod number limits after a pipe. TypeScript and workerd rejected it. Moving the limits inside the number schema restored the suite. The first new Node assertion expected no startup requests. The adapter legitimately requests v2 navigation. The corrected test requires exactly that request and no legacy identity request.

The suites exercise product and category visibility, literal search, grouped and price filters, sorting, featured, free, related and pack responses, empty results, paging, unsafe input, method restrictions, 404/405/422/500/503 behavior, output projection, HTML and JSON-LD escaping, canonical and crawl policy, redirects, static exclusions and the legacy 503 guard. Production-mode tests used local bindings. No live API, payment, customer data or provider credentials were needed.
