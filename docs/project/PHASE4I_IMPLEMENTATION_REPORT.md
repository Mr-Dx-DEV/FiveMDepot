# Phase 4I engineering return · 16 December 2026

**HOLD for independent review.** This record supersedes the 15 December implementation report and root-level completion claims. The accepted base is develop `a11c3d180a98b75268e9b2c80046e5d9e1b0c3dd`. No acceptance, checkpoint, branch publication, deployment or change of hosted settings is implied. No Phase 5 work.

## Reproduction

Use Windows Node 22.24.0, the locked dependencies, a free loopback port 8787 and installed Chrome or Edge. Run `npm run check`. The final step, `npm run test:identity`, requires built assets. It launches a separate Wrangler development entry, empty env-file list, disposable D1, synthetic catalogue, ephemeral keys and a browser profile under ignored `.wrangler/identity-*`. Its local control binding drains only captured fixture mail. The browser receives no injected login cookies or fabricated HTTP success responses. Deliberate network failures use Chrome interception.

For exploratory local customer review, `npm run dev:identity` opens a fresh browser. Use only `@example.invalid` addresses. Enter in that terminal opens the most recent captured proof. Exit ends the lab. This convenience command shares the runner and was not separately exercised interactively. Ordinary `npm run dev` continues to exercise the shipping entry. The static build excludes all eight files in LOCAL_IDENTITY. Only the isolated entry embeds them. The legacy store, admin and buyer scripts no longer issue PHP auth requests. Legacy account and administration APIs remain disabled. No PHP or SQL migration sources changed.

## Contract and evidence matrix

All API paths below start with `/api/v2`. Evidence refers to the local run in the private 11A package.

| Area | Implemented contract | Observed result |
|---|---|---|
| Routing and isolation | Explicit auth, staff and account pages, nonce CSP, no-store, no-referrer, noindex, exact legacy account tab mapping. Unsupported tabs fall back to account home. | Real GET and HEAD, aliases 307, dashboard 301, unknown paths 404, callback 303, catalogue 200. Shipping configurations separately refused identity routes. |
| Client | Session GET, HttpOnly browser cookies, current CSRF, allowed actions, deadlines, single refresh on failure, same-origin navigation, explicit resubmission. | CDP interrupted a committed PATCH and removed CSRF from another. Browser re-read state after each, no replay. Real 419, field 422, revocation and tab resume observed. |
| Signup, login and C4 | Register, magic link, inspect, verify, consume, rebind, onboarding and synthetic OAuth. Server-issued current consent versions, explicit optional provider. | Captured links, fragment removal, history and reload, expired and replayed links, cross-browser rebind, 409 and renewed consent. Google adoption selected, Discord left unchecked. Actual Google sign-in after adoption. E4 remains disabled. |
| Account | Profile, initials, read-only providers, own events, notification preferences, session UUIDs and deadlines. | Profile and alerts saved. Other session revoked, revoke-others and both logout operations verified. |
| Lifecycle | Added session, CSRF, browser and time bound POST account/reauth/inspect. Confirmation remains separate from the final action. | Masked preview, JSON file parsed, 429 repeat export, typed DELETE, Escape and focus return, immediate sign-out, restricted grace and reauthenticated cancellation. A staff-member deletion attempt during development was blocked by the existing offboarding guard and returned generic 503. No purge scheduler. |
| Staff | Same-origin customer primary followed by Access-gated admin/session commands. Fixed localhost RP only in the lab. Active loopback sessions can select their own factor IDs. Fresh options and finish share the same intent. | Offline invitation and bootstrap, interruption, restricted enrollment and recovery, ten codes, native assertion, logout, rotation, replacement and loss of privilege during recovery. See the attestation limitation below. |
| Accessibility | Skip control, account navigation with arrow and Home/End keys, native confirmation dialogs, visible focus and live status/error regions. | Tab, ArrowRight, Escape, focus restoration, field focus, text insertion, accessibility-tree headings and 200% CSS zoom reflow checked. Both themes at 320, 390, 768 and 1280 across 13 views, 104 captures. Forced colors and reduced motion emulated. |

## Verification and limits

One Windows Node 22.24.0 check exited 0. TypeScript, ESLint, 15 syntax checks, 693 tests in 76 files and the integrated Chrome 159 suite passed. This includes the 652-case baseline, the 40 previous routing and policy cases adapted to separate local and shipping expectations, and a new reauthentication inspection test. The Chrome suite runs additionally. Seven recurring workerd inputGateBroken diagnostics are unresolved. D1 applied 0001–0018, replay was empty, integrity was ok and foreign key checks returned no rows before and after browser operations.

Chrome's native virtual registration returned packed attestation with a certificate. The 4H verifier correctly refused it. The registration fixture supplies fresh signed packed self-attestations through a test-only replacement of navigator.credentials.create. It registers those synthetic keys with CDP for native navigator.credentials.get. The Worker checks real challenges, signatures, counters, user verification and restrictions. This proves the restricted synthetic contract only. Compatible native enrollment, physical devices and general authenticator support remain open. Do not widen the verifier without review.

Manual screen reader, real touch, Firefox, actual browser zoom and OS clipboard paste remain unverified. Color evidence covers the sampled palette. Full WCAG conformance, every role or hold operation in the browser, every transport error, physical separation of factors, real Access and provider behavior are unverified. The approved backend regression suite remains the evidence for invariants outside the browser matrix. The mock challenge is local only. No real credentials, remote migrations, paid resources or remote checks were used.

## Review gate

Use `.wrangler/11a/HANDOFF.md` and verify both inventories before and after review. Keep unrelated intake out of any staging decision. The owner must confirm reviewer independence. The reviewer decides disposition under [the existing acceptance criteria](PHASE4I_ACCEPTANCE.md). Keep 4J and all hosted authentication blocked.
