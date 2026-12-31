# KWELQ — PROMPT 09 COMPLETION REPORT

20 December 2026 · develop · Local implementation and synthetic review workflow verified. [Prompt 08](PROMPT-08.md) remains intact. Prompt 10 is ready for separately authorized local work. Real reviews, verification badges and external notifications remain disabled.

## Local review

Run `node kwelq-admin/reviews-local.mjs` from the repository root on a trusted machine with the existing tooling. This opens two isolated customer previews and the Reviews screen in the Prompt 08 owner dashboard. Use fictional values only. Close the owner page to discard the in-memory rehearsal and stop the loopback server. No persistent preview was started.

1. Keep the preselected service or product for the simulated evidence match. The Agency rehearsal uses the web service and the Store rehearsal uses the first held product. Other topics can enter the pending queue but have no simulated evidence for approval. This test fixture establishes no real purchase or service history.
2. Choose a rating, start both public alias and feedback with `TEST DATA `, enter 20–800 characters of feedback and acknowledge privacy and publication. Press Submit sample review. Pending submissions are invisible to the customer list.
3. In the owner dashboard, choose Agency services or Store products and Reset to refresh. Search by alias, text, topic or ID. Filter by topic, status or star count. Add a private note, check the evidence and privacy control, then approve manually. Rejecting or hiding requires a reason. A hidden review may be reassessed. An approved review can receive an owner response.
4. Use Refresh reviews on the corresponding customer page to inspect the current projection. Change topics to compare counts. Return to Developer applications from the owner header to check the existing workspace.

## Implementation and privacy

- Both homepages have separate review panels with native 1–5 radio groups, keyboard and touch selection, visible focus, a display name, written feedback, topic, privacy and consent. The public previews cannot submit and clear samples on navigation. The Agency choices share the six existing service titles. The private Store rehearsal uses 29 existing product records. The two free resources remain separate. No held product details enter normal builds.
- A shared renderer supplies responsive cards, distribution meters with text counts, averages rounded for display, owner replies and five reviews per page. The existing calculator counts the full eligible set before pagination. Empty sets show no score. Loading, empty and retry states are exercised in the isolated workflow. The visual overlay uses the same renderer.
- The existing synthetic inbox validates site and topic, display name, star range, consent, field limits and common contact, markup and spam patterns. A honeypot, 30-second cooldown, per-author limits, one review per subject and normalized duplicate comparisons protect submissions. Original feedback is retained verbatim. No scoring of sentiment, automated publication or content rewriting occurs.
- Approved records require consent, a privacy acknowledgement and current subject-specific experience evidence. An owner must separately confirm privacy and authenticity. Approval is checked again for the public projection. Hidden, rejected, pending, expired, withdrawn and evidence-ineligible reviews do not count. An empty or unavailable evidence source cannot grant approval. No badges are rendered.
- Owner actions are scoped to the trusted synthetic principal and workspace. Decisions, reasons, private notes and responses use SQLite transactions. The public projection omits author identity, private notes, history and evidence. No email or telephone field is collected. Replies accompany eligible reviews only. The lab retains the existing 30-day expiry with purge on access or explicit invocation.
- The private owner interface reuses the existing isolated browser session and navigation. There is no public owner listener or private API in the app bundles. This is a simulation of authorization. The real operator server and accounts were left untouched.

## Verification

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs apps/catalogue.test.mjs kwelq-admin/recruitment.test.mjs kwelq-admin/reviews.test.mjs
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

- TypeScript and lint passed. 70/70 tests passed including five new review cases. Five deterministic app builds ran in memory. Checks cover 66 sitemap pages, internal destinations, closed writes and absence of private moderation code, records and ratings in public builds.
- Synthetic tests cover malformed and extra fields, owner and workspace denial, original wording, duplicate submissions after SQLite reopening, notes, responses, evidence mismatch and revocation, hiding and restoration, rejection, withdrawal, expiry and exact per-topic distributions across pages. The restart test used a fresh temporary folder and withdrew its synthetic review after verification.
- Four full review journeys at 320, 390, 768 and 1440 CSS pixels passed 24 layout checks and 20 automated accessibility scans. Tests included all five stars via keyboard, required acknowledgements, rejection of contact details, owner navigation, denial, empty and unavailable states, both themes and reduced motion. A one-star sample was accepted and a five-star sample rejected by explicit manual actions. Neither result depended on sentiment.
- Rendered Agency, Store and private dashboard views were inspected. Long titles now wrap below the selector and the stars are centered on narrow screens. Initial scans caught low contrast during entry and disclosure effects. Keeping text opaque while moving the panels resolved the failures.
- Existing regressions passed across 180 page checks, 224 responsive checks, 208 appearance checks with 16 axe runs, 16 interaction journeys with 32 focus transfers and 28 general accessibility scans. Recruitment passed four journeys, 28 layouts and 24 scans. Six enquiry cases and owner review passed with capture-only messages. N3X passed 117 layouts and nine links, catalogue passed 98 layouts and the Agency walkthrough passed 75 steps and 12 brief journeys.

## Exact files

Updated

- `apps/agency/index.ts`
- `apps/feedback.ts`
- `apps/public.test.mjs`
- `apps/review-panel.mjs`
- `apps/sections.ts`
- `apps/site.js`
- `apps/store/public.ts`
- `docs/project/TASK_TRACKER.md`
- `kwelq-admin/intake.mjs`
- `kwelq-admin/recruitment-browser.mjs`
- `kwelq-admin/recruitment-local.mjs`
- `kwelq-admin/recruitment.css`
- `kwelq-admin/recruitment.html`
- `kwelq-visual/browser.mjs`
- `kwelq-visual/details.css`
- `kwelq-visual/intake.test.mjs`
- `kwelq-visual/motion.js`
- `kwelq-visual/render.mjs`
- `kwelq-visual/reviews.mjs`
- `kwelq-visual/test.mjs`

Added

- `kwelq-admin/review-session.mjs`
- `kwelq-admin/reviews-browser.mjs`
- `kwelq-admin/reviews-local.mjs`
- `kwelq-admin/reviews.html`
- `kwelq-admin/reviews.js`
- `kwelq-admin/reviews.mjs`
- `kwelq-admin/reviews.test.mjs`
- `kwelq-visual/PROMPT-09.md`

## Outstanding production gates

Verify customer identity, completed-service and settled-purchase evidence including revocations, protected owner sessions, storage and recovery, durable abuse limits, privacy review, retention and appeals. Replace in-memory list filtering with bounded database queries before production scale. Pattern checks alone cannot identify every form of private information. Real notifications need verified delivery and consent. All prior catalogue, licence, hosting, payment and release holds remain in force.

Only isolated local tooling and synthetic feedback were used. No live submission or customer evidence was accessed. No full root test or legacy rebuild, other browser engine, physical device or screen-reader certification. Some general axe color-contrast checks need manual review. No downloads, installations, cloud or GitHub operations, staging, commits or deployment. Prompt 10 has not started.
