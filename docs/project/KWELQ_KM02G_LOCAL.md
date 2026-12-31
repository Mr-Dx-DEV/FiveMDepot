# KM02G · Local assistant review

19 December 2026 · Awaiting local owner review. The owner accepted KM02F.2 for continued local development. KM02H has not started. This is a local development candidate. MP34B HOLD and the previous release gates continue.

## Open the candidate

| Workspace | Open chat | Try a public topic | Manage |
|---|---|---|---|
| Kwelq Studio | [Agency](http://127.0.0.1:8841/agency/?assistant=open) | Web application quote · ক্লাউড সার্ভার চাই · Automation lagbe | [Settings](http://127.0.0.1:8840/#agency/assistant) |
| N3X Scout | [Store](http://127.0.0.1:8841/store/?assistant=open) | Compare free FiveM QBCore scripts · Minecraft Java free map | [Settings](http://127.0.0.1:8840/#store/assistant) |
| Guide | [Documentation](http://127.0.0.1:8841/docs/?assistant=open) | Employment v1.2.0 install · Backitems ki lagbe | [Settings](http://127.0.0.1:8840/#docs/assistant) |
| Kwelq Help | [Support](http://127.0.0.1:8841/support/?assistant=open) | অর্ডার পাইনি · Refund kibhabe korbo | [Settings](http://127.0.0.1:8840/#support/assistant) |

Open [Administration](http://127.0.0.1:8840/) on this machine. Select `E:\Project\FiveMDepot\.wrangler\km02g\operator\owner.key` in the local file picker. This file rotates at restart. Keep it private. Open the desired workspace and choose AI control center. Apply changes with the local publish workflow. Save a draft only when you want to stage changes. The assistant requires an active published profile. Emergency disable writes the off setting to the saved profile after confirmation and discards unsaved form edits.

[Voice simulation](http://127.0.0.1:8841/support/?assistant=voice) · [Private gallery](http://127.0.0.1:8840/#store/tour) · [Desktop MP4](http://127.0.0.1:8840/evidence/guide-desktop.mp4) · [Mobile MP4](http://127.0.0.1:8840/evidence/guide-mobile.mp4) · [Admin screenshot](http://127.0.0.1:8840/evidence/guide-admin.png). The evidence links require the owner session in the same browser. Silent local Chrome captures contain synthetic questions. Desktop runs 21.43 seconds at 1440 × 960 and phone runs 14.33 seconds at 390 × 844. The recordings precede the final welcome button accessible-name correction.

## What works

The new `kwelq-assist/server.mjs` extends the existing admin and managed preview generator with guarded source replacements. Both profiles have separate local D1, operator keys and generated modules. The original F.2 administration and records remain recoverable separately. The new operator uses a fresh seed with local assistants enabled and reads prior directory preferences when no new override exists. No production scripts, frozen evidence or deployments changed.

- A scoped floating control opens a desktop conversation or mobile modal, with a quiet once-per-tab greeting, dismissal, suggestions, minimize, Escape, copy, regenerate, stop, clear, session history and deletion. Four color systems, configurable theme, animated symbol and waveform respect reduced motion. No automatic playback.
- Local retrieval reads the current authorized managed page projection and eligible community directory. It scores approved titles, paths and visible sentences using terms and language aliases. The local adapter returns deterministic formatted answers. English, Bengali and Banglish support covers common intents, prompts and selected grounded phrases. Original titles, code and unmatched source text can remain English. Some controls use English. This is not general translation or free-form inference.
- Agency matches published services and process information, offers a brief or quotation draft and a contact route. Support guides delivery, order, product and refund troubleshooting. Drafts require confirmation and remain unsent. There is no order lookup, ticket transmission, refund decision or account action.
- N3X remembers game, framework or edition and budget within a session. It compares a shortlist of eligible free items, surfaces published requirements, links the product and available GitHub source and points to install guidance. Bundle suggestions are candidates for private compatibility testing. Joint compatibility is not certified. No paid records are cleared for this assistant. Paid requests get an availability explanation. No sales or bundle actions occur.
- Documentation retrieves by product and topic, checks requested version text in the published title, and presents cited steps and inert examples. The Employment start example is derived from the published resource name. An absent version or unmatched topic has a fallback. The search examines at most 24 candidate pages per question.
- AI control center extends the existing Assistant record per workspace. It manages name, approved image avatar, launcher text, welcome, suggestions, theme, languages, voice, response style and length, instructions, knowledge paths, local escalation, rate and daily limits, budget ceiling, retention, scheduling, enable and emergency off. Paths include child paths and can only narrow the eligible set. An empty list disables retrieval. The mock recognizes brief, detailed, checklist and summary for editorial answers. Arbitrary instructions do not execute. Store results use a dedicated format. Prior [F.2 template and permission limits](KWELQ_KM02F2.md) remain. Safety wording, mappings, iconography and provider rules remain in code.
- Voice is an explicitly silent simulation with hold, sample, cancel, listening, processing, editable transcript, simulated speaking, mute and text fallback. The sample uses prepared text. There is no microphone capture, transcription, audio synthesis, browser speech service, recording or transmission.

## Security and data boundaries

The loopback-only assistant endpoint requires a same-origin browser context and tab header. POST uses origin, a workspace session, a CSRF header, strict request schemas, bounded bodies and a 480-character question cap. Session cookies are Secure, HttpOnly and SameSite Strict. Responses use no-store and noindex. Only Owner and appropriately scoped Administrator grants can edit assistant settings. The widget receives limited display configuration. It has no admin tools or model credentials.

Source selection excludes private management data, tickets, reviews, pending items and payment inventory. Hidden or unlisted pages are withheld even if an unlisted page still permits direct browsing. The server checks the current projection on requests and again before returning answers. Changed revisions invalidate stale turns. Open clients recheck every five seconds and on visibility return. Existing screenshots or copied text cannot be revoked. Injection and sensitive-pattern checks are conservative heuristics. Text is rendered as text and code is inert. Never enter personal data or credentials.

The default session lasts 30 minutes. The page keeps at most 15 turns in memory. Persistent conversation storage is off. A positive retention setting permits explicit opt-in for the last eight ordinary turns in server memory, bounded by session expiry or restart even if the configured maximum is longer. Clear, opt-out and forget remove session history. Only usage and failure aggregates persist in D1. Daily limits reset by UTC date. Defaults are 100 requests per site per day, 20 per site per minute and eight per session per minute. A local per-site generation lock rejects overlap. This is single-process protection. Failures can consume quota. Only the zero-cost local adapter can run. A nonzero configured ceiling never enables spending.

## Verification and evidence

| Check | Local result |
|---|---|
| Typecheck, lint, focused regression | Passed. 67 tests including six assistant tests, then six assistant tests and scoped lint repeated after the final label edit. The full separate legacy Worker suite was not repeated |
| Managed preview | 61 original routes returned 200. 130 store width checks across 360, 390, 768, 1366 and 1920 px with no horizontal overflow or application console errors |
| Accessibility | 16 open-widget axe scans across all four sites at 320, 390, 768 and 1440 px, plus 16 full-page store scans. No reported violations in the final runs. Earlier greeting label mismatch fixed. 15 blocked inline-style attempts traced to injected axe-test.js during scans and retained in final-matrix.json. CSP unchanged for styles. No claim of full accessibility conformance |
| Browser workflows | Twelve language/site prompts with citations, consent drafts, keyboard, touch, reduced motion, clear, cancel, regenerate, clipboard stub, silent voice status, mute and denied microphone fallback with zero capture calls. Site motion checks included live canvas changes, slides, letter dance, keyboard, rapid cancellation, Bangla and touch |
| Isolation and failure | Tested invalid requests and CSRF, stale sessions, hidden sources on four sites, BlueMap removal, unlisted/private docs, malicious input and retrieved text, absent versions, disabled sources, concurrent quota, kill, history withdrawal, simulated provider outage and denied admin roles. Existing navigation, docs palette and store interactions remained usable |
| Operator and recovery | Reopened the operator after restart, verified all four managed previews, private gallery playback and anonymous denial. 156 community rows, 52 active and 89 pending. F.2 passed 55 checks, F.1B verified 59 files and the original admin verified 56 hashes and nine HTTP boundaries. Two approved pins, 72 owner decisions and 29 known Tebex records retain previous restrictions. No live inventory query |
| Build isolation | Existing dist/public checked for local assistant and evidence markers across filenames and 40 text files. No matches. No release rebuild, hosted security test or new signature |

## Repeat or roll back

Use Node 22 from the existing local project toolchain at repository root. Keep the local evidence directory private. Start `node kwelq-assist/server.mjs` only when the operator ports are free. For disposable tests start `node kwelq-assist/server.mjs --qa --simulate-failure` on 18840 and 18841. This creates the QA runtime required for `node --test kwelq-assist/test.mjs`. The simulated failure trigger exists only in that mode. QA and operator databases are separate. Do not run QA writes against the operator.

The protected `.wrangler/km02g/` folder holds QA scripts, logs, videos, screenshots and `resume.md`. Verify the local checksum record with `python .wrangler/km02g/record.py`. This record is not a launch signature. For rollback, stop only the process whose command is `node kwelq-assist/server.mjs`, preserve its operator folder and overrides separately and start `node kwelq-compose/server.mjs` with the previous F.2 operator profile. Changes in the new isolated profile do not flow back automatically. Never mix owner keys.

## Owner review and future requirements

1. Open the four chats, inspect source links and try the language selector and an unsent draft.
2. Try the silent voice sample and decide whether the local interaction is acceptable. Review usage, knowledge paths and emergency off in the control center.
3. Accept or request changes to this local candidate. No later block is authorized by this report.

For future inference, first benchmark the same redacted multilingual examples against separately authorized server-side OpenAI and Workers AI adapters. Both interfaces currently fail closed. Compare grounding, latency, regional handling, retention and cost before selection. Require separate authorization, server-held credentials or a scoped binding, restricted egress, hosted identity and MFA, distributed quotas and atomic spend reservations, output and citation validation, deletion tests and a tested rollback. Keep voice silent until local-only processing is verified or an explicitly consented provider is separately approved. No external provider, audio or payment call is required to review this candidate.
