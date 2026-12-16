# Preview Access evidence

13 December 2026 · **Named preview configuration and anonymous enforcement PASS.** The owner confirmed Chrome login. The later [temporary Service Auth run](PREVIEW_HOSTED_VERIFICATION.md#dashboard-service-auth-check) passed after the application attachment was saved. The owner confirmed remote removal and owner-only restoration. [Post-QA checks](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup) verified local credential removal and anonymous enforcement on preview and both sampled production hosts.

## Protected deployment

At 08:03 UTC a fresh read-only account inventory verified `worker` coverage for both production and the named preview. Each had one Allow matching the owner, the approved 15-minute policy override and zero public path exceptions. No separate hostname destinations appeared. The additional preview-only application still targets preview deployments of the named preview. No policy, application or production changes were made by the reviewer.

At 08:05 UTC the approved `npm run deploy:preview` installed version `9a9f1b2a-98bd-46bb-b30d-eac236dbd75e` at 100% on [the protected preview](https://fivemdepot-preview.taneon88.workers.dev/). The guard verified the approved HTTPS origin, preview environment, development D1, ASSETS, version metadata, no custom domains, workers.dev enabled and version URLs disabled. Local routes are empty.

The first GET / returned 404 at the edge without an application request ID. After a bounded retry it redirected to Access. The complete matrix reached **34/34** distinct method and path pairs with 302 Access redirects, 17 GET and 17 HEAD, including HEAD /store. The startup 404 is additional to those 34 responses and did not count as a pass. No application response was observed. No redirects were followed. The named endpoint remained protected and enabled.

## Initial observations before activation

At 03:23 UTC the Cloudflare API mapped the project to the expected account. The separate `fivemdepot-preview` Worker served version `346bf2c0-9904-400c-a1fc-fe12df42cb8f` at 100% allocation with both workers.dev and version URLs disabled, no matching routes or custom domains, no secrets, a blank origin and the expected development DB. The hostname is reserved for this Worker. There is no active preview URL.

Account Access application and reusable policy listings both returned zero records. Zone Access applications returned HTTP 403. This API view cannot establish an attachment, rule contents, precedence or effective session duration. The zero counts cannot establish absence either. Production still referenced version `06d22f52`. Its policy was reported unchanged by the owner. We made no production changes. The [previous 228 production challenges](SECURITY_AUDIT.md#production-access-recheck) are historical evidence for a different Worker.

At 03:31 UTC anonymous HEAD and GET against the reserved preview root both returned 404, without Location or an application request ID. This supports the disabled endpoint status. Neither response demonstrates enforcement of an active Access rule.

## Earlier dashboard evidence

The preview Worker Access view and edit dialog identify `fivemdepot-preview`, **All traffic**, a single **FiveMDepot Owner Access** Allow policy and a six-hour application duration. The shared policy editor shows one exact owner email selector. No Everyone, Bypass, Service Auth, extra identity or service token appears in the displayed attachment or rule. The separate production Worker previously showed All traffic and the same policy with a **24-hour** application duration. The newer REST and anonymous checks supersede this observation. No production or policy edit was made.

**Session duration resolved.** The owner confirmed that the shared policy's **15-minute** override is saved and approved. Under standard browser authentication this takes precedence over both application defaults. The preview application shows six hours and production shows 24 hours. Expiry can cause reevaluation using an existing identity session. The screenshots do not establish interactive login frequency or Cloudflare One Client behavior. Preserve the shared policy.

## Verified account inventory

The table records the state **before the owner restored production protection**. The [30-request check](SECURITY_AUDIT.md#production-access-recheck) confirmed challenges across all six sampled hosts. The refreshed evidence above supersedes the production row.

At 07:47 UTC the dedicated user token verified active. The account API returned three applications and two reusable policies. Worker identifiers matched both known Workers. No hostname, wildcard, alias or path-specific destination and no public override appeared. Neither preview endpoint was enabled and the named preview had no custom domains. Earlier OAuth results did not expose this inventory.

| Worker | Saved destination | Application default | Reusable Allow |
|---|---|---|---|
| `fivemdepot-preview` | `worker` (all traffic) | 6 hours | FiveMDepot Owner Access |
| `fivemdepot-preview` | `preview_worker` | 24 hours | Cloudflare Workers Preview URLs |
| `fivemdepot` | `preview_worker` | 24 hours | FiveMDepot Owner Access |

The named preview standard hostname has one Allow rule matching the verified owner identity. No additional includes, excludes, requirements, Everyone, Bypass or service tokens were present on that attachment. The saved 15-minute policy override supersedes the six-hour default for normal browser authentication. One Client was off in the dashboard. The API omitted that flag. Interactive expiry and alternate identity denial have not been exercised.

**Production scope at 07:47 UTC.** The only production destination covered preview deployments. [Anonymous production responses](SECURITY_AUDIT.md#production-access-recheck) confirm the resulting exposure. Preserve the shared policy and do not change production without explicit authorization.

### Third Access application

The legacy-labelled application is **attached** to preview deployments of `fivemdepot-preview`. The selector appeared blank in the editor, but the saved Worker identifier resolves to the separate preview Worker. Its different policy has one selector that did not resolve to a single owner email. Do not claim owner-only access for version URLs or assume the application is inert. Keep those URLs disabled. Its scope does not cover the standard hostname. No application was edited or deleted.

## Activation and containment

At 07:24 UTC the preview-only deployment installed version `e7500022-4158-4a95-b2f9-4eb112cb38b7` with the approved HTTPS origin. Anonymous requests did not follow redirects.

| Request | First response |
|---|---|
| GET / | Access login redirect |
| HEAD / | Access login redirect |
| GET /store | Access login redirect |
| HEAD /store | 404, enforcement unconfirmed |

The guard stopped and disabled only the preview endpoint. At 07:25 UTC both flags were false, zero custom domains were attached, and the new version remained at 100% with the development binding and origin intact. GET and HEAD for both paths then returned 404. No application content was observed. A bodyless HEAD 404 establishes neither exposure nor an Access challenge. Local GET and HEAD on the store returned 200 with noindex. The cause of the hosted response is unresolved.

The [read-only procedure](MANUAL_SETUP.md#l-isolated-catalogue-preview) established preview configuration and build isolation. The saved scope was verified after the owner repair.

References include [Worker traffic scopes](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), [policy rules](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/) and [session precedence](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).

## Anonymous verification matrix

With no credentials or cookies, send one GET and one HEAD without following redirects to each of the following on the named preview.

- `/`, `/store`, `/products/preview-ferry-job`, `/c/jobs`, `/dashboard`, `/admin`, `/admin/`, `/admin.html`
- `/api/health`, `/api/v2/catalogue/home`, `/api/v2/catalogue/categories/all`, `/js/store.js`, `/css/store.css`
- `/sitemap.xml`, `/robots.txt`, `/images/products/cayo-perico-bridge-1.webp`, `/images/articles/account-and-security.webp`

Require an identifiable Access challenge or edge denial for all 34 requests. Do not accept an application 404, generic redirect or a login page reached by following redirects as proof. If application content escapes, immediately disable only the named preview workers.dev endpoint, preserve Access, verify both flags off, align local config and report. Confirm version URLs remain off. Never log Location query strings or credentials. First attempt ran **4/34** requests. Three confirmed challenges, one inconclusive response and 30 skipped.
