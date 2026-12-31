# KWELQ — PROMPT 10 COMPLETION REPORT

20 December 2026 · develop · Support, documentation and meeting workflows verified locally. [Prompt 09](PROMPT-09.md) remains intact. Prompt 11 can proceed after separate authorization for local work.

## Local review

Run `node kwelq-admin/support-local.mjs` from the repository root on a trusted computer with the existing local tools. This opens three isolated browser contexts, one Agency client, one Store client and one owner. Use synthetic details exclusively. Closing the owner page ends the rehearsal and discards its in-memory records. No server is left running.

1. In a customer view choose New support request. Choose a workspace-specific category and enter a subject and message starting with `TEST DATA `. Acknowledge private review and open the request.
2. In the owner dashboard, use Support & meetings. Choose the same workspace and Refresh all. Search by topic, category or reference number. Read the conversation, send a manual reply or close the request. A requester can reply to reopen a closed ticket. Refresh to see changes across contexts.
3. Choose Meetings and Request a meeting in the customer view. Use `sample@example.invalid` and fictional text. Enter a future date, local time, named zone and duration. This creates a pending proposal. No slot is offered as available.
4. The owner can confirm, reject with a message or propose another time. Replacing a confirmation explicitly releases the earlier interval. The requester must agree to a replacement and the owner must confirm again. Confirmation applies to the local simulation only. No calendar connection, meeting URL, mail or message delivery exists.

The regular Support note at `/support/contact#support-note` and Agency meeting preview at `/agency/contact#meeting` remain unsent. Search terms are part of local search URLs. Use topic keywords only. All private work stays in the synthetic dashboard. Reserved browser origins are intercepted locally and there is no public ticket or scheduling listener.

## Implementation

- Support now offers search on FAQ and Knowledge base pages, clearer results and fallback links, crash and project follow-up guidance, and direct paths to product documentation, support notes, project briefs and meeting preparation. Existing order and payment guidance remains unchanged.
- The five existing planning guides now include breadcrumbs, in-page contents, deeper troubleshooting advice and blank JSON worksheets with keyboard-accessible copy controls and a manual selection fallback. Search includes checklist and worksheet content with title matches first. Product documentation explains how to check an existing version and where to get help. Product-specific commands, listings and downloads remain on hold.
- The existing private dashboard and SQLite inbox now handle site-scoped tickets and meeting requests. Requesters see only their own records. Trusted owner identities are supplied separately by workspace. Conversation history contains each manual action, role, timestamp and status. Updates check record versions inside a transaction. Search lists omit conversation messages, contact fields and actor identifiers.
- The scheduling implementation round-trips named-zone wall times to UTC and rejects skipped, repeated, past and invalid times. It supports 15, 30 and 60 minute durations. The lab assumes one owner calendar shared across Agency and Store. Atomic overlap checks allow adjacent intervals and return a generic conflict without disclosing the other booking. Pending requests do not reserve a slot.
- Simulation limits are 20 retained requests per person, type and site, a 30-second creation cooldown per type and 200 events per thread. Existing inbox cleanup expires records 30 days after the latest activity or the stored meeting end, whichever is later. These settings require production review.

## Verification

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs kwelq-admin/support.test.mjs
node kwelq-admin/support-browser.mjs
node kwelq-admin/reviews-browser.mjs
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

- TypeScript and lint passed. 76/76 targeted tests passed. Five deterministic builds were checked in memory across 66 sitemap pages and 176 unique internal destinations. Public checks include missing private routes and assets, denied writes, documentation searches and valid empty worksheets.
- Six new tests cover isolation, role and workspace denials, validation, reopening, stale writes, persistence after SQLite restart, UTC conversion, fractional offsets, daylight-saving gaps and folds, rejection, confirmation conflicts, adjacent appointments, rescheduling and expiry. The restart test uses a new temporary folder with synthetic records only.
- Four complete browser journeys passed 36 layout checks and 36 automated accessibility scans at 320, 390, 768 and 1440 CSS pixels. Tested keyboard navigation, both themes, reduced motion, simulated clipboard success and denial, customer replies, rescheduling, owner decisions, conflict errors and loss of access. No system clipboard contents were read or overwritten.
- Inspected rendered customer, owner, meeting, FAQ and guide views. Fixed narrow breadcrumb wrapping and low contrast during the product guide entrance and meeting disclosure. Repeated checks passed.
- Existing regressions passed across 180 page checks, 224 responsive checks, 208 appearance checks with 16 scans, 16 interaction journeys, 32 keyboard transfers and 28 general accessibility scans. Reviews and recruitment passed four journeys each. Six capture-only enquiry cases and owner review passed. N3X passed 117 layouts and nine links. Catalogue passed 98 layouts. Agency passed 75 steps and 12 brief journeys.

## Exact files

Updated

- `apps/docs/public.ts`
- `apps/docs/theme.css`
- `apps/public.test.mjs`
- `apps/site.js`
- `apps/site.ts`
- `apps/support/index.ts`
- `apps/support/theme.css`
- `docs/project/TASK_TRACKER.md`
- `kwelq-admin/intake.mjs`
- `kwelq-admin/recruitment-browser.mjs`
- `kwelq-admin/recruitment-local.mjs`
- `kwelq-admin/recruitment.css`
- `kwelq-admin/recruitment.html`
- `kwelq-admin/reviews.html`
- `kwelq-visual/contact.mjs`
- `kwelq-visual/details.css`
- `kwelq-visual/four-sites.mjs`
- `kwelq-visual/guides.mjs`
- `kwelq-visual/motion.js`

Added

- `kwelq-admin/requests.css`
- `kwelq-admin/requests.html`
- `kwelq-admin/requests.js`
- `kwelq-admin/support-browser.mjs`
- `kwelq-admin/support-local.mjs`
- `kwelq-admin/support.mjs`
- `kwelq-admin/support.test.mjs`
- `kwelq-visual/PROMPT-10.md`

## Remaining gates

This workflow uses simulated identities. Production requires verified customer and owner sessions, protected storage and recovery, approved retention, access and abuse controls, an agreed scheduling policy and verified delivery channels. There is no live order lookup, external scheduling, outbound communication or automated confirmation. Product-specific documentation still depends on rights clearance and reliable versioned instructions. Prior release holds remain.

Only isolated synthetic data, installed tooling and local builds were used. No root legacy rebuild, real login, physical-device test, other browser engine or screen-reader certification. Some general automated contrast checks require manual review. No downloads, installations, credentials, cloud or GitHub actions, staging, commits or deployment. Prompt 11 has not started.
