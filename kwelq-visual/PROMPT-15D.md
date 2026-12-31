# KWELQ — PROMPT 15D COMPLETION REPORT

20 December 2026 · Brand migration and Cloudflare verification · **Release HOLD**

The owner selected **Kwelq**, GitHub `Mr-Dx-DEV/Kwelq` and Cloudflare. N3X is the gaming showcase inside Kwelq Store. FiveMDepot and 5MDepot are legacy identities. Neither is a Kwelq publication destination.

## Clean monorepo and build results

The new local workspace is `E:\Project\Kwelq-15D-gOv90Z\`. Use only `monorepo/` as the proposed repository layout. Its single `kwelq-public/` subtree contains 70 reviewed files and no Git metadata or installed dependencies. The separate `candidate/` directory contains four host-specific evidence copies, 35 files in total. Do not publish the workspace or upload a complete candidate folder.

| Host and purpose | Worker | Entry under `kwelq-public/` | Config under the same root | Sitemap |
| --- | --- | --- | --- | ---: |
| kwelq.com · Main Agency | kwelq-agency | `apps/agency/index.ts` | `apps/agency/wrangler.jsonc` | 16 |
| store.kwelq.com · Gaming and Digital Store | kwelq-store | `apps/store/public.ts` | `apps/store/wrangler.jsonc` | 34 |
| docs.kwelq.com · Documentation | kwelq-docs | `apps/docs/public.ts` | `apps/docs/wrangler.jsonc` | 7 |
| support.kwelq.com · Customer Support | kwelq-support | `apps/support/index.ts` | `apps/support/wrangler.jsonc` | 9 |

The workspace contains `publication.tsv` with exact destination paths, sizes, line endings and SHA-256, `cloudflare-plan.json` with separate disabled jobs, `release-manifest.json` with input/output checksums, exclusions and open findings, and `SHA256SUMS.txt`. Manifest SHA-256 is `9534c3a28b25280123d9de530607d7dd8e770e567ae06eba546a75fe02817cc2`. Use these new records for this candidate. The [15C list](publication-15C.tsv) and [15C plan](build-plan-15C.json) cover the earlier candidate and remain historical evidence.

Each proposed job builds from `kwelq-public/` using `node apps/build.mjs build <id>` followed by `node apps/build.mjs verify <id>`. IDs are `agency`, `store`, `docs` and `support`. Always specify the ID. Each Worker uses only its own `apps/<id>/dist/index.js` and `apps/<id>/dist/assets/`. Only `ASSETS` is required. No live variables, secrets, DB bindings, admin, preview, checkout, mail or intake service is wired. Worker-first routing and the noindex policy remain. No domain assignment or automation was created.

## Brand and route changes

- The reviewed four-host source and output already excluded both legacy brand names. Store metadata still pointed to `storefront-local/worker.ts` and described the entire storefront as N3X. `apps/store/app.json` now identifies Kwelq Store and the verified public entry.
- `apps/ui.ts` uses Kwelq Store in platform navigation, header and footer branding, titles, Open Graph site names and homepage WebSite data. Preserved KQ and the N3X mark, carousel, code view and independent gaming attribution. Agency contact navigation now labels the contact route accurately. The address `support@kwelq.com` and delivery caution remain.
- `apps/agency/index.ts` clarifies N3X’s role on About and Legal. Canonical origins, sitemaps, existing routes, approved external help links and the www Agency redirect were already correct. No redirects were added to legacy domains.
- `apps/hosts.test.mjs` checks the public Store entry and denies both legacy hosts as Agency aliases. `apps/public.test.mjs` checks names, metadata, sitemap, brand exclusions, platform links, support address and N3X presence. `kwelq-visual/release-15d.mjs` assembles a fresh monorepo, independently runs each job locally and compares its bytes against the tested packages. Other changes are this report and `docs/project/TASK_TRACKER.md`.
- Historical references remain in root `wrangler.jsonc`, `package.json` and 17 legacy root HTML files including `index.html`, `shop.html` and `documentation.html`, the legacy application, tests for separation, older manifests and internal reports. They are excluded. No legacy website, Worker, original export, licence notice, third-party attribution or historic review was rewritten. The existing hosted site was not replaced or rebranded.

## Read-only Cloudflare observations

Recorded on 20 December 2026 around 07:01–07:03 UTC via the authenticated Cloudflare connector. Scope is the account serving `kwelq.com`. Worker, Pages, custom domain, DNS, Email Routing, zone settings, D1, Access, Builds and deployment metadata were read. No direct visitor probes, GitHub login, secret retrieval, private mailbox inspection, mail tests, DNS changes or provider writes.

| Area | Observations and consequence |
| --- | --- |
| Worker and Pages conflicts | Three Workers, zero Pages projects, two Worker custom domains, one D1 database. None of the four proposed Worker names or hosts was assigned in the returned inventory. No Kwelq zone Worker routes. No web A, AAAA, CNAME or HTTPS record at the four hosts, www or wildcard. No conflicting redirect or origin ruleset phase returned. Recheck before any change. |
| Domain | Kwelq zone active, Universal certificate active for apex and wildcard. SSL mode Full, minimum TLS 1.0, Always Use HTTPS off. These are existing settings. Review stricter TLS, HTTPS enforcement and origin compatibility under separate authority. The certificate does not prove a live website. |
| Kwelq mail | 12 DNS records. Three Cloudflare MX records, five Brevo CNAMEs (`brevo1._domainkey`, `brevo2._domainkey`, `mail`, `img.mail`, `r.mail`) and four TXT records covering Cloudflare DKIM, SPF, DMARC and Brevo verification. Email Routing was enabled and ready. One of two returned rules was enabled, forwarding `support@kwelq.com`. No destination or verification values recorded. Preserve all 12 records and both rules. Delivery, mailbox custody and outgoing Brevo service remain unverified. |
| Legacy service | `fivemdepot.com` remains an active Cloudflare zone with an existing Worker custom domain. No `5mdepot.com` zone appeared in the authorized lookup. No inference about ownership elsewhere. The former zone still has a ZAP-directed MX. Treat possible mail and recovery continuity as unresolved. Do not repoint or remove it automatically. |
| Production dependency | `fivemdepot` still serves version `06d22f52-572c-4eb1-bc11-a72b89a274d2` at 100%, with assets and version metadata and no DB binding. Its custom domain, workers.dev and version URL are configured. |
| Preview dependency | `fivemdepot-preview` still serves `02bbab84-93cb-41f1-845c-4ffb53f589f3` at 100%, with `ASSETS`, version metadata and `DB` → `fivemdepot-dev`. Its workers.dev address is configured and version previews are off. Preserve both occupied Workers and their rollback records. |
| GitHub integration | The production Builds connection still has the old display label FiveMDepot, matching GitHub owner and repository ID `1384783106`. The saved all-path main trigger uses the legacy root copy and legacy deployment target. Automatic and preview Builds are disabled. No deploy hooks returned. Named preview had no trigger or deploy hook and its Builds settings returned 404. The other Worker's enabled trigger maps to a different repository ID. No dedicated Kwelq build jobs were observed. No current GitHub App grant or private checkout was proven. Keep the recursive legacy job disabled. Build preview automation and Worker version URL settings are distinct. |
| Access | Three self-hosted apps carried legacy names. Returned destination metadata did not establish the exact hostname coverage. No verified Kwelq Access application or real MFA/denial evidence. Preserve Access, including alternate hosts. Do not infer anonymous access or protection from labels. |

## Owner decision and unresolved security gates

**Owner-confirmed:** the former ZAP account no longer exists. This supersedes the earlier request to find the subscription in the dashboard. The former Plesk account is no longer the assumed control path. Keep Cloudflare as the intended host. The legacy MX alone cannot establish working mail or continuing hosting.

- **01 Critical** — obtain dated provider closure or equivalent custodian records covering database grants, cutoff of sessions, surviving applications, replicas, scheduled jobs, backups, restore defaults and reuse across panel, file transfer and mail. Account disappearance alone cannot prove retirement. No old value should be tested.
- **02 Critical** — require per-copy seed non-import evidence or named recovery, disabled shared access, revocation of sessions and tokens, privilege audit and recovery safeguards. No database was opened.
- **03–05 High** — NextAuth deployment and trust withdrawal, distinct Resend and Google issuer dispositions, historical hosting and recovery continuity, repository exposure, branch controls and installation scopes remain open. Disabled Builds narrow one uncertainty only. See [owner actions](PROMPT-15C.md) and [retirement plan](RETIREMENT-15A.md).
- **06–09 and 12 High** — separate trusted build review, CI provenance, hosted owner identity, MFA, alternate-origin denial, assistant isolation, private storage and independently recoverable backups remain outstanding. This machine cannot independently attest its own output.
- **10–11 High** — keep all 29 paid and two free records held. Preserve Employment for LB Phone as a third-party FiveM resource with Mr-Dx-DEV credit and outstanding notices. Preserve upstream attribution and the Devyn Backitems placement dispute. Rights and provider approval are unresolved. MP34B, payments, real intake and delivery remain blocked.

## Verification and next authority

Node 22.24.0 rebuilt and verified four public targets plus a separate test preview. All four individual monorepo builds matched the isolated public outputs across 35 files. Only four Worker bundles and their checksum files changed from 15B. All 23 assets and the four closed configurations remained byte-identical. The 15B workspace still matched all 109 files. PowerShell verified the new 70 source and 35 candidate hashes, evidence, plan and exact destination paths. No proposed paths were ignored. Preserve 66 LF, one CRLF and three binary files in any independently approved checkout.

- 84 integrated tests and four packaged app tests passed. The closed verifier covered 66 pages, 245 checks including preview, 110 internal targets and zero outgoing Worker requests.
- Browser verification passed 384 layout checks, 120 menu checks and 32 accessibility scans across the tested matrix, including 320–1920 px, both themes and reduced motion. No problems reported. The browser test runner emitted the existing experimental SQLite warning.
- Root and app typechecks, lint, separate release script lint and 16 syntax checks passed. Historical full legacy suites were not repeated. No independent hosted test or installation.
- Scratch runs `.wrangler/prompt13-apps-9rLkjQ` and `.wrangler/prompt15d-AInuCL` are excluded from publication. A repeat requires the new isolated test directory name as the final argument.

```powershell
& .\.wrangler\32b\node22\node.exe --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs kwelq-admin/owner.test.mjs
& .\.wrangler\32b\node22\node.exe kwelq-visual/isolate.mjs apps
& .\.wrangler\32b\node22\node.exe kwelq-visual/compare.mjs check
& .\.wrangler\32b\node22\node.exe kwelq-visual/release-15d.mjs 'E:/Project/Kwelq-15B-ngNy6q' prompt13-apps-9rLkjQ
$env:npm_config_offline='true'; $env:npm_config_update_notifier='false'; npm.cmd run typecheck; if($LASTEXITCODE){exit $LASTEXITCODE}; node node_modules/typescript/bin/tsc -p apps/tsconfig.json; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run lint; if($LASTEXITCODE){exit $LASTEXITCODE}; npm.cmd run check-js-syntax
& .\.wrangler\32b\node22\node.exe node_modules/eslint/bin/eslint.js kwelq-visual/release-15d.mjs
```

**Next authority** — first obtain owner-approved evidence for retired access and legacy recovery mail, then independent review of the exact new tree, repository protections, installation scope and release custody. Any visibility change, retirement of the old build job, source publication, Git operation, live DNS or TLS change, hosted preview, mail test or deployment needs distinct authorization. Preserve PR #1, legacy routing and rollback targets. Do not publish from the dirty checkout. No cloud resource was changed and no publication or subsequent phase has begun.
