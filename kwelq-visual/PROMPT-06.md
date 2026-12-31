# KWELQ — PROMPT 06 COMPLETION REPORT

20 December 2026 · develop · Local Agency work complete. Prompt 07 can proceed locally and remains pending.

## Recovery and scope

The active task list showed no other running Prompt 06. The prior Kwelq task, [tracker](../docs/project/TASK_TRACKER.md) and local checkpoint files ended at [Prompt 05](PROMPT-05.md). The [KM02E interaction record](../docs/project/KWELQ_KM02E.md) and `kwelq-studio/studio.js` documented six service demonstrations with three stages each. The separate review overlay still had this behavior. A fresh loopback render of the current sources had three homepage panels, zero interactive steps on all six service pages and six identical links to an unselected enquiry form.

I prioritized restoring that journey in the current Agency sources. No older bundle, portfolio case study, Store data or held resource was brought back.

## Verified behavior

- Choose Web apps, AI repair, Automation, Cloud, Games or Consulting on the Agency homepage. Left and right move between choices. Up and down switch rows. Start example advances through a three-step illustration with a highlighted step, status text and corresponding tile on the KQ model. Switch services or reset to start again. There is no automatic advance or live action.
- Follow the workflow link to the existing service page. The same three steps are available there. The AI completion and infrastructure sections now use the full available width below the example. At 960 and 1024 pixels the original narrow layout broke individual words across multiple lines.
- Prepare a brief opens the local checker with an editable topic and relevant questions. The AI-started project link has a separate completion topic. Only a fixed fragment such as `#brief-cloud` travels with the link. Changing the topic updates guidance while preserving typed text. Clear resets the draft. Public intake stays disabled.
- Reduced motion keeps immediate manual controls. Without canvas, static artwork and the text walkthrough remain. Without JavaScript, the directory, static step lists and targeted brief guidance remain readable. Dynamic selection and checking require JavaScript.

## Local verification

The browser suites used installed Chrome with isolated contexts, loopback or in-process responses, and synthetic inputs. The following commands run from the repository root.

```powershell
npm.cmd run typecheck
node node_modules/typescript/bin/tsc -p apps/tsconfig.json
npm.cmd run lint
node --test apps/hosts.test.mjs apps/providers.test.mjs apps/feedback.test.mjs apps/public.test.mjs kwelq-integrate/test.mjs kwelq-visual/test.mjs kwelq-visual/intake.test.mjs kwelq-admin/enquiry.test.mjs
node kwelq-visual/service-journey.mjs
node kwelq-visual/interactions.mjs
node kwelq-visual/four-sites.mjs --sources
node kwelq-visual/appearance.mjs --sources
node kwelq-visual/browser.mjs --sources
node kwelq-visual/enquiry.mjs --sources
node kwelq-visual/audit.mjs --sources
node kwelq-admin/enquiry-browser.mjs
```

- Both TypeScript checks and lint passed. 55/55 tests passed, including seven public candidate tests. Five deterministic in-memory builds, 66 sitemap pages and 120 distinct internal links including fragments passed. Existing disk builds and frozen evidence were preserved.
- Service journey passed 75 step checks, 12 service-to-draft journeys, 97 layout checks and four targeted accessibility scans. Tested widths ranged from 320 to 1920 CSS pixels. Also covered change of service, reset, AI completion, unknown fragments, empty storage, no canvas and script-free navigation.
- The first tap-size check misread a fractional transformed rectangle as less than 44 px. The test now checks layout height. An early accessibility scan caught temporary low contrast during the page fade. Direct draft links now skip the fade. The immediate and settled checks both passed.
- Existing suites passed 16 motion journeys, 32 focus transfers, live reduced-motion switching, 224 layouts, 24 menu checks, 16 reflow checks, 208 appearance checks, 16 contrast runs, 180 page checks, 18 game links and 78 disclosures. The 28 general accessibility scans reported no violations. Some contrast checks still require manual review.
- Draft regression passed 18 cases and 18 button states. The isolated enquiry regression passed six client cases, database reopening and the owner journey with seven captured messages. No real delivery.

## Exact file record

Edited existing working files

- `apps/agency/art.ts`
- `apps/agency/enquiry.ts`
- `apps/agency/index.ts`
- `apps/agency/theme.css`
- `apps/agency/theme.js`
- `apps/site.js`
- `docs/project/TASK_TRACKER.md`

Added

- `kwelq-visual/service-journey.mjs`
- `kwelq-visual/PROMPT-06.md`

## Limits and handoff

No hosted or release approval. The full legacy rebuild and root npm test were excluded to preserve existing outputs. Physical devices, other browsers and assistive technology were not certified. No persistent preview was started. Existing preview processes may still show earlier source snapshots.

Public enquiries, booking, delivery, checkout and payments remain closed. Production identity, privacy, retention, delivery verification and licensing remain unresolved. The [Prompt 02 activation checklist](../kwelq-admin/AGENCY-ENQUIRIES.md) and Prompt 05 media holds still apply. Store-specific sources and configuration are unchanged. No credentials, external services, staging, commits or deployment were involved. Prompt 07 has not started.
