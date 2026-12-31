# KM02F · Local administration acceptance

19 December 2026 · Owner review open · Local candidate only

[Open administration](http://127.0.0.1:8840/) in Chrome on this computer. In the file picker select `E:\Project\FiveMDepot\.wrangler\km02f\owner.key` and choose **Unlock workspace**. Keep the file on this computer. It rotates after use and at startup. An unused owner key expires after 24 hours. The login file is separate from Cloudflare, GitHub and Tebex credentials.

| Destination | Administration | Managed website |
| --- | --- | --- |
| Kwelq Agency | [Overview](http://127.0.0.1:8840/#agency/home) · [Services](http://127.0.0.1:8840/#agency/business) | [Agency](http://127.0.0.1:8841/agency/) |
| N3X | [Catalogue](http://127.0.0.1:8840/#store/catalogue) · [Private studio](http://127.0.0.1:8840/#store/studio) | [Store](http://127.0.0.1:8841/store/) |
| Documentation | [Articles](http://127.0.0.1:8840/#docs/articles) · [Search and SEO](http://127.0.0.1:8840/#docs/seo) | [Docs](http://127.0.0.1:8841/docs/) |
| Support | [Tickets](http://127.0.0.1:8840/#support/tickets) · [Feedback](http://127.0.0.1:8840/#support/reviews) | [Support](http://127.0.0.1:8841/support/) |

## Review the experience

[Acceptance gallery](http://127.0.0.1:8840/#agency/tour) has four silent Chrome recordings, full-size captures and links into the corresponding tools. The demonstrations used the separate QA database. Counts and activity in those recordings include test records. The owner instance started with 142 seeded workspace records across four sites, zero test edits and the existing catalogue.

| Recording | Duration | Still |
| --- | --- | --- |
| [Search, revise and restore a product](http://127.0.0.1:8840/evidence/product.mp4) | 10.5 s | [Desktop](http://127.0.0.1:8840/evidence/product-detail.png) |
| [Theme editing and phone preview](http://127.0.0.1:8840/evidence/theme.mp4) | 9.75 s | [Editor](http://127.0.0.1:8840/evidence/theme-editor.png) |
| [Publish, hide, restore and archive](http://127.0.0.1:8840/evidence/visibility.mp4) | 9.15 s | [History](http://127.0.0.1:8840/evidence/history.png) |
| [Mobile navigation and filtering](http://127.0.0.1:8840/evidence/mobile.mp4) | 9.3 s | [Mobile dark](http://127.0.0.1:8840/evidence/mobile-dark.png) · [Library](http://127.0.0.1:8840/evidence/mobile-library.png) |

Sign in before opening direct media and studio links. The [historical website gallery](http://127.0.0.1:8840/studio#visual) remains separate. The active owner desk supersedes the former unauthenticated local operator process. Port 8832 aliases managed sites, 8833 requires an Owner session for held details and 8834 redirects to the protected studio. Historical links expecting anonymous operator access may now require login. KM02E.2 had zero editorial revisions, zero decisions, zero custom categories and only the baseline import when switched. No source databases were migrated in place.

## Management inventory

| Surface | Local scope and limits |
| --- | --- |
| Workspace shell | Four sites, independent grants, switcher, collapsible navigation, breadcrumb, favourites, appearance, saved filters, recent events, loading and notifications. Ctrl/Cmd+K searches allowed workspace records and actions. Alt+N opens creation. Escape closes dialogs. Tables support horizontal scrolling and native resizing of the title column. The library pages in groups of 12, supports selection, bulk status changes, context actions, row drag and numeric order. |
| Overview | Active records, private inventory, hidden and approved items, drafts, feedback, tickets, source status, link checks, audit events, local storage and simulated usage. Click a chart column to filter. Optional daily page views count local requests including previews. Revenue and genuine traffic are unavailable. |
| Editorial | [Content library](http://127.0.0.1:8840/#agency/content) manages original routes, top navigation and homepage sections. Add structured sections, hero, banner, button, footer, social, contact, announcement, FAQ, blog and legal content. Edit, duplicate, reorder, feature, archive, hide, schedule or append a restored revision. Use **Replace template content** to override an original body or block. Otherwise edits preserve the original and can append structured content. The original layout remains recoverable. Nested template components are not individually editable. |
| Publication | Changes apply only on local request or reload. Scheduled times are UTC. A save creates a new current revision. Draft or scheduled changes on a live item can take it out of view immediately. Duplicate when preparing a parallel draft. Valid titled drafts autosave privately to the current session. Save explicitly before signing out. The separate legacy catalogue form requires explicit save. |
| Theme | [Theme studio](http://127.0.0.1:8840/#agency/themes) preserves the locked KM02E preset. Duplicate, edit, preview at three sizes, compare values, publish and hide to revert. History restores older revisions. Controls cover colours, fonts, logo, favicon, cover art, section spacing, cards, buttons, navigation, footer, mode, motion, hover, transitions, sculpture, particle budget and opt-in sound, music and video. Contrast and range checks are server-side. Existing artwork controls apply where the template has that effect. New colours and backgrounds still need visual review. |
| Agency | Sixteen editable starter service categories are disabled. Services, packages, price text, portfolio, case studies, team, technology, process, open source, availability, forms, enquiries and quote records. No customer or project claims added. Forms and conversations are local simulations. |
| Products | [Catalogue](http://127.0.0.1:8840/#store/catalogue) edits source-linked revisions, compatibility, installation, versions, descriptions, visibility and featured state. [Advanced studio](http://127.0.0.1:8840/studio#work) retains original media, categories, evidence and bulk tools. Duplicate into a proposal for a new local product. Proposal fields include tags, subcategories, dependencies, recommendations, guides, ownership, ordered screenshots, captions, poster, before/after, trailer and opt-in YouTube preview. The latter contacts YouTube only on confirmation. Product proposals, bundles, comparisons and recommendations remain private. New source choices cannot create payment eligibility. |
| Categories | Twenty optional game and asset categories start disabled. Custom categories support parent validation, image, icon, order and visibility. Empty category blocks stay hidden until linked to a visible record through Category. CMS categories do not modify the provider taxonomy. |
| Documentation | Escaped Markdown subset with headings, emphasis, lists, local links, fenced code and keyword emphasis. Safe preview, categories, versions, installation and troubleshooting, approved resource links, feedback, revision history and local search. Search at `/docs/search?q=...` uses active records. Original search widgets retain their shipped index. Internal link checks cover managed local paths, not external link health. |
| Support | Ticket creation, categories, priority, escalation, assignee, internal notes, conversation, media references, saved replies, search, business hours, channels, knowledge base, FAQ and feedback. Use only synthetic details. No email, customer retrieval, delivery, SLA or public intake. |
| Feedback | Per-site moderation, association, duplicate text guard, consent before approval, response, reported/spam status, evidence reference and distribution. No receipt verification or public reviews. The owner-only [review lab](http://127.0.0.1:8840/studio#reviews/agency) has 1,247 Agency, 1,583 Store, 1,086 Docs and 1,329 Support synthetic entries. Lab interaction state is separate from saved moderation records. Feedback settings control wall visibility, rows, speed and star threshold. |
| Media | [Library](http://127.0.0.1:8840/#agency/media) per workspace, folder labels, tags, search, upload progress, previews, content-based duplicate checks, replacement, usage references, alt text, ownership and licence. Rights evidence required to publish. Archiving blocks referenced media and keeps original bytes for recovery. 24 MB file limit and 500 MB local quota. JPEG, PNG and WebP are decoded, resized and re-encoded. MP3, WebM and MP4 have signature checks only. No antivirus, transcoding, hard purge or remote storage. R2 read and approved Stream playback interfaces are unbound. |
| Assistant | [Mock control panel](http://127.0.0.1:8840/#agency/assistant) per site. Enable the mock, clear emergency off and publish locally to try a fixed response. Daily and per-minute limits are exercised. Avatar, greeting, instructions, sources, languages, voice, retention, budget and escalation settings are preparatory. No model, audio generation, customer conversations or paid usage. |
| Discovery | Title, description, social image, canonical, redirects to existing local pages, sitemap, robots, campaign and scheduled content, local counters and preview-only Product schema with no offers or ratings. All local responses remain noindex. Hiding a built-in route or block conservatively disables the original interactive script on affected previews to prevent stale references. Basic navigation remains available. Test originals again after restoring content. |

## Catalogue reconciliation

[Owner selection](http://127.0.0.1:8840/#store/github) revalidated 72 unique public IDs, names, owner and visibility through the read-only GitHub API. Of 61 retained entries, zero changes were detected in the three compared fields, push time, archive status and licence label. This does not establish code safety or redistribution rights. The earlier [source review](KWELQ_SELECTION.md) remains the evidence base.

| Group | Disposition |
| --- | --- |
| 29 Agency and 31 N3X | Owner placement retained. Use the private profile and record a proposed revision or placement without changing GitHub. |
| 1 pending, 11 excluded, 19 private | superpowers stays locked. Excluded and private repositories do not enter publication candidates. |
| 2 eligible, 59 held | Employment for LB Phone v1.2.0 and Devyn Backitems keep the approved pin and attribution. 43 absent or unclassified licence labels and 21 server collections overlap with other holds. |
| 29 historical Tebex packages | Stable IDs, original USD amounts, provider and evidence retained. 90 source records including the pending repository. All 29 require current visibility, rights and fulfilment evidence. 79 media references lack gallery permission and three packages lack framework claims. |

[Reconciliation](http://127.0.0.1:8840/#store/tebex) retains import previews, category and package matching, missing and changed rows, dry runs and history. [Conflict records](http://127.0.0.1:8840/#store/content/Conflict) capture decisions without replacing verified prices. Recovery can restore earlier observations, retaining missing items for review. No connected Creator export or configured store identifier was available. Live completeness is unknown. Never bypass a 403. The [official Headless catalogue endpoints](https://docs.tebex.io/developers/headless-api/endpoints) require a store identifier. The [KM02E.2 import instructions](KWELQ_KM02E2.md) still apply.

Stripe remains planned for eligible Kwelq offerings, Tebex for designated gaming products. The two GitHub releases stay free. MP34B HOLD continues. No change to payment routing, deployable applications, remote infrastructure, PR #1 or release permissions.

## Security and recovery

Run as a trusted local operator. The server binds IPv4 loopback, checks Host and Origin, requires same-origin POSTs and session-bound CSRF on admin APIs, protects the older desk with its own nonce and Owner checks, and denies arbitrary file paths. Access files and session tokens are random. The server uses hashes in memory and an HttpOnly Secure SameSite=Strict host cookie. Keys are in a restricted, ignored directory. Sessions expire after 30 idle minutes or four hours and can be revoked in [People and access](http://127.0.0.1:8840/#agency/access). One-use operator grants expire after ten minutes and cover one site. Restart invalidates sessions and grants.

| Role | Authority |
| --- | --- |
| Owner | All four workspaces, grants, private studio, source operations, backups and evidence |
| Administrator | All record types and editorial catalogue changes in the assigned site |
| Store Manager | Store inventory, proposals, categories, media and selected merchandising records |
| Content Editor | Allowed editorial drafts, no replacement of active or scheduled items |
| Documentation Editor | Documentation pages, categories, guides, feedback and media |
| Support Agent | Synthetic ticket workflows, channels, knowledge, FAQ, feedback and media |
| Reviewer | Scoped feedback and associated display settings |
| Read-only Auditor | Scoped read access excluding ticket, enquiry, form, quote and assistant records |

Local-only boundaries matter. Cookies share the loopback host across ports. Use a trusted browser profile and avoid untrusted local servers. Managed published previews can be read by processes on this computer. The admin shell and login assets are visible before sign-in. Sessions, drafts, historical evidence, the studio and management APIs are protected. Never enter secrets or real personal data. Plain-text validation, escaped rendering, CSP, rate limits, revision checks and audit trails reduce exposure. Local audit records are not externally tamper-proof. Media and configuration input still require human review.

For a separately authorized hosted implementation, put the entire admin origin behind Access with default deny and require [MFA](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/mfa-requirements/). Validate the [Access assertion](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) at the Worker boundary including signature, issuer, audience, expiry and identity. Map stable identities to explicit site grants. Disable any alternate origin and local key path. Require step-up for backup, grants and publication. Reject missing or stale claims. Run independent denial tests before exposure. This local Node adapter is not a deployable Worker. It uses Miniflare, local files, [D1 prepared statements and batches](https://developers.cloudflare.com/d1/worker-api/d1-database/) and local-only migrations. No Access or MFA change was made.

1. From the project root use Node 22.24.0 and `node kwelq-admin/server.mjs` if stopped. Current local Node is `.wrangler\32b\node22\node.exe`. The existing project dependencies and local KM02E.2 materials are required. Linkedom 0.18.12 (MIT) is isolated under `.wrangler/km02f` with its own lockfile. Restore with `npm.cmd ci --prefix .wrangler/km02f --ignore-scripts --no-fund --no-audit` if needed. Leave the root lockfile unchanged.
2. In [Recovery](http://127.0.0.1:8840/#agency/recovery), export the site configuration or create a local database snapshot. Importing same-site configuration appends draft revisions. Review before republishing. Restore an item through History, restore original inventory fields in Catalogue or hide a custom theme to return to KM02E.
3. Simulate restore recreates the ten data tables in a disposable database, compares the serialized digest and tests down/up migrations. This snapshot shares the database volume. It excludes media bytes, sessions, scratch drafts and earlier backups. For independent recovery, stop the local process and preserve the entire `.wrangler/km02f/d1` and `media` folders together in a separate restricted location. Never distribute the key or backups.
4. For recovery testing copy that pair to a fresh, private QA root and launch `node kwelq-admin/server.mjs --qa`. Do not overwrite existing QA evidence. Check restored routes and rights before any separately approved replacement. Never run `0003_down.sql` on the working database. It removes the admin tables and is used only against disposable copies. To return to the old operator application, stop KM02F, preserve its files and use the unchanged KM02E.2 startup instructions on an isolated computer. That earlier application lacks the new authentication boundary.

## Verification

- `npm.cmd run check` exited 0. TypeScript, ESLint, JS checks, asset allowlist and secret scan, 1,332 Vitest tests in 109 files, identity and commerce suites passed. Seven local workerd `broken.inputGateBroken` log occurrences remain a warning. No failed assertion. The final admin-only edits were followed by targeted ESLint, the 42 focused tests and browser checks.
- Eight admin test groups are included in the 42. Tests covered denials, grant reuse, timeouts, wrong site, stale revisions, media validation, configuration import, durable restart, provider replay and mock throttling. All eight roles were exercised in Chrome including unauthorized requests and revocation.
- 19 admin screens at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 and 2560 px, plus 61 managed pages at 320, 390, 768 and 1440 px. All 434 combinations passed the overflow and browser-error checks. 20 automated axe samples, including dark mode, reported zero violations in the selected WCAG tags. This is a local Chrome sample, not a complete accessibility audit or field performance measurement.
- 20 edit and visibility sequences, both approved pin controls across websites, direct asset denial, upload and hide, template body replacement and exact restoration, review wall row change, keyboard search and a synthetic escalation persisted across a full server restart. The restore simulation matched 771 QA rows. All four MP4s played in the owner session. Unauthenticated media requests were denied.
- Prior verification before port handoff passed KM02E.2 (344 hashes), selection (181), KM02E.1 (75), KM02E (322), KM02D (81), KM03 and MP34B. `node kwelq-admin/seal.mjs` checks the separate KM02F record in `.wrangler/km02f/acceptance.json`. It excludes live data and credentials. This is local integrity evidence, not a signed checkpoint or owner approval.

## Owner checklist

1. Review the [gallery](http://127.0.0.1:8840/#agency/tour), the managed previews and access boundaries. Accept KM02F locally or identify revisions. No release authority follows from local acceptance.
2. For current inventory coverage, provide a catalogue-only [sanitized JSON or CSV import](http://127.0.0.1:8840/studio#imports) with capture time, complete category tree, package IDs, names, currency, amounts, visibility and hidden or disabled rows. Alternatively configure the authorized Headless store identifier server-side for a read-only comparison. Creator evidence is still needed for nonpublic inventory. Keep credentials and customer information out of chat.
3. Keep all unresolved items private until authorship, licences, alerts, distribution rights, media permissions, compatibility and delivery evidence are resolved. No repository reselection is needed. Review [KM02G](KWELQ_KM02G.md) after local acceptance. The [KM03 owner gates](KWELQ_OWNER.md) and independent K10 remain separate.
