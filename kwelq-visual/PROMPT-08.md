# KWELQ — PROMPT 08 COMPLETION REPORT

20 December 2026 · develop · Local synthetic workflow verified. [Prompt 07](PROMPT-07.md) remains intact. Prompt 09 can proceed as a separately authorized local task. Public recruitment and operator integration remain closed.

## Review locally

From the repository root, run `node kwelq-admin/recruitment-local.mjs` with the existing local tooling on a trusted machine. This opens isolated browser contexts with two prefilled sample panels and one simulated owner dashboard. Use fictional entries exclusively. In the Agency panel choose the built-in PDF. In Store use a fictional CV link such as `https://example.invalid/sample`. Acknowledge privacy in each and submit. In the owner screen choose the workspace and press Reset to refresh the list. Close the owner page to end the rehearsal and discard in-memory records. No preview is left running.

The regular `/agency/#developers` and `/store/#developers` previews have no form action, submission endpoint, usable file input or dashboard. The rehearsal uses the same panels with an isolated browser binding to Node and ephemeral loopback pages. It intercepts a reserved owner origin entirely in memory. There is no owner HTTP listener. Only trusted synthetic identities are supplied by the lab. The dashboard is separate from the existing operator server. This is a local access-control simulation, unsuitable for sharing or deployment.

## Changes

- The Agency panel focuses on client software and infrastructure. Store covers FiveM scripting, game interfaces and server tooling. Both include preferred name, reply email, specialization, availability, introduction, skills, experience, optional portfolio and GitHub fields, optional CV and a required privacy and roster acknowledgement. Closed samples clear on request and page transitions. Existing themes, keyboard navigation, reduced motion and KQ branding are preserved.
- The existing inbox now validates application fields and workspace choices in Node. It accepts marked synthetic text, sample email addresses and inert HTTPS paths on reserved example hosts. CV link and document are mutually exclusive. The 2 MiB PDF ceiling, name, MIME type and exact byte allowlist permit only one server-generated fictional PDF. No user file is read. The owner can explicitly reveal its verified text or an inert CV link. Nothing automatically opens links, renders an arbitrary PDF or returns a public object URL.
- Private SQLite stores links or bytes separately from application payloads. Decisions, notes and assignment writes are transactional. Owner-only reads enforce the synthetic principal’s site and record type. Search includes name, email, skill, specialization and application ID. Status filters, private notes, review, confirmed acceptance or rejection, event history and manual draft assignment are available. The owner must separately accept the same-workspace brief and supply a positive price in minor units and currency. There is no AI processing, ranking, automatic selection, hiring commitment, payment or communication.
- CV viewing records only the action, actor, item and time. The text hides on dismissal, view changes, backgrounding or a 30-second timeout. A decision clears CVs, notes and contact fields. Rejection clears the profile. Acceptance keeps only the name, skills, experience, specialization and availability. Withdrawal removes related history and plans. `retentionDays` allows each of `pending`, `accepted` and `declined` to be set from 1 to 365 days. Defaults are 30 days from submission including review, 90 from acceptance and 7 from rejection. Expiry runs on access or explicit purge. These are test settings.

## Verification

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs
node kwelq-admin/recruitment-browser.mjs
node kwelq-admin/enquiry-browser.mjs
node kwelq-visual/browser.mjs --sources
node kwelq-visual/four-sites.mjs --sources
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/interactions.mjs
node kwelq-visual/audit.mjs --sources
node kwelq-visual/game-stage.mjs
node kwelq-visual/catalogue-journey.mjs
node kwelq-visual/service-journey.mjs
```

- TypeScript and lint passed. 65/65 tests passed. Five deterministic builds were verified in memory across 66 sitemap pages and 160 internal destinations. Public tests now exclude private code and document markers and check inaccessible application, CV and recruitment paths.
- Six dedicated tests cover malformed inputs, mixed CV modes, unsupported content and size, unauthorized and cross-workspace access, private SQLite restart, duplicate submissions, search, history, rejection, acceptance, withdrawal, retention and rollback on storage failure. The restart test uses a new temporary directory and withdraws the fictional profile after reopening. No user storage is used.
- Four complete recruitment journeys exercised Agency and Store at 320, 390, 768 and 1440 CSS pixels with light, dark, keyboard, touch emulation and reduced-motion coverage. 28 layout checks and 24 axe scans passed. Tests verified consent, failure recovery, private reveal and timeout, decisions, draft assignment and access loss. The first scan found a transient tab contrast issue. Removing the background transition resolved it. Light and dark applicant and owner views were inspected visually.
- The broader runs passed 180 pages, 224 responsive checks, 208 appearance checks with 16 axe scans, 16 interactions with 32 focus transfers and 28 general accessibility scans. Six enquiry cases and owner review passed using capture-only messages. N3X passed 117 layouts and nine links. Catalogue passed 98 layouts. Agency passed 75 steps, 12 briefs and 97 layouts.

## Exact files

Updated

- `apps/public.test.mjs`
- `docs/project/TASK_TRACKER.md`
- `kwelq-admin/intake.mjs`
- `kwelq-visual/browser.mjs`
- `kwelq-visual/details.css`
- `kwelq-visual/developers.mjs`
- `kwelq-visual/intake.test.mjs`
- `kwelq-visual/motion.js`
- `kwelq-visual/test.mjs`

Added

- `kwelq-admin/recruitment.mjs`
- `kwelq-admin/recruitment-local.mjs`
- `kwelq-admin/recruitment.html`
- `kwelq-admin/recruitment.css`
- `kwelq-admin/recruitment.js`
- `kwelq-admin/recruitment.test.mjs`
- `kwelq-admin/recruitment-browser.mjs`
- `kwelq-visual/PROMPT-08.md`

## Remaining gates

Real recruitment requires verified owner and applicant identity, session protection, abuse limits, private storage and backup controls, PDF quarantine and scanning, approved privacy and retention terms, scheduled deletion, independent audit review and verified notification channels. Existing release, catalogue and licence holds remain in place. No real intake, uploads, downloads, link fetching, delivery or transactions were enabled.

Only installed tooling and isolated synthetic data were used. No full legacy rebuild or root npm test, live operator session, physical-device test, other browser engine or screen-reader certification. Some general axe color-contrast checks require manual review. No cloud or GitHub operations, staging, commits or deployment. Prompt 09 has not started.
