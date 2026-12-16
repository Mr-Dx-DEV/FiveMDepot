# Phase 4 readiness and owner runbook

14 December 2026 | **Architecture approved. Local 4B verified. Local 4C reviewed (309/309 including 283 baseline).** Local 4D reviewed (388/388). Local 4E correctness changes tested (472/472). Independent security sign-off, hosted setup, paid services, 4F and production remain outstanding.

## Evidence in hand

- [x] Local [4A independent review](PHASE4_INDEPENDENT_REVIEW.md), [UI reconciliation](PHASE4_UIUX_ARCHITECTURE_REVIEW.md), [cost and milestone mapping](PHASE4_FINAL_RECOMMENDATIONS.md) and [19 recommendations](PHASE4_DECISION_MATRIX.md) recorded. See subsequent approvals below.
- [x] [Local-only benchmark](AUTH_LOCAL_BENCHMARK_REPORT.md) complete. It answers feasibility questions for Windows and local workerd only.
- [x] Existing local baseline on develop `21203c2` passed `npm.cmd run check` including both TypeScript projects, lint, 74-file allowlist build and verification, 17 test files and 232 tests. No Phase 4 functionality covered.
- [x] Owner reports latest preview API health verified. The [handoff](NEXT_PHASE_HANDOFF.md) records application `286732e` and protected version `317459ca-3207-4e45-9d0b-c43e125b2875`. Prior browser results apply to the earlier revision.

## Before starting local 4B

- [x] Record [owner decisions](PHASE4_APPROVED_DECISIONS.md) OD-0 through OD-5 and OD-10. Remaining decisions have owner deadlines.
- [x] Approve [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) R1-R11. All findings remain open pending implementation and tests.
- [x] Owner deferred the authenticated browser gate after two stalled MCP attempts. No browser result inferred.

## Owner browser record

- [ ] Mandatory before Phase 4 hosted deployment and final security verification. Review every item and resolve gaps. No MCP retry.

Use regular Chrome Guest through [existing Owner Access](https://fivemdepot-preview.taneon88.workers.dev/) on 286732e, version 317459ca-3207-4e45-9d0b-c43e125b2875. Health already confirmed. No repeat health, infrastructure checks or prior QA suite. Stop if the target changes. Record date, version reference, pass/fail and brief observations only. Keep credentials, cookies, screenshots and exports private.

- [ ] Disable cache in DevTools and hard reload. On / switch Featured, New, Popular and Free by keyboard. Follow Resources > Docs > product guide.
- [ ] Check View packs on /server-packs and the unavailable notice on /pricing.
- [ ] At 390 and 1440 px inspect /store and /c/scripts for clipping, child navigation, readable headings and labels, and keyboard focus.
- [ ] View Source on both pages for child links, correct preview canonical, noindex and JSON-LD.
- [ ] In Network verify /documentation.html?type=doc&slug=product-details returns 301 to /docs/product-details. Confirm that target in /sitemap.xml.
- [ ] On authenticated /store run mobile and desktop Lighthouse with Clear storage off. Record accessibility score and CLS for each only if the final page is the store. Discard Access results.
- [ ] After the 15-minute interval record Access reevaluation. A prompt may be silent. Leave uncertain results inconclusive.
- [ ] If an authorized non-owner test identity exists, verify denial in a separate isolated session. Otherwise record unavailable and leave denial unverified. Do not create identities, tokens or policy exceptions.

## Local 4B exit criteria after authorization

- [x] [Local contracts and dependency review](PHASE4B_LOCAL_SETUP_REPORT.md) recorded. No install.
- [x] Checked Wrangler separation, synthetic mocks and bounded capture. Turnstile mocked without keys. Hosted isolation and browser cookie behavior unverified.
- [x] Tested disabled defaults and strict local opt-in. Recorded secret names, route coverage, logging and rollback requirements.

## Subsequent gates

- [ ] Before adoption, verify locked tree, bundle, runtime and provider interoperability.
- [x] Met the [4C prerequisites](PHASE4B_LOCAL_SETUP_REPORT.md#before-local-4c): OD-6 approved, OD-11 approved, OD-14 provisional, schema reconciled, explicit local 4C authorization.
- [x] Local 4C: [migration 0004](PHASE4C_MIGRATION_VALIDATION.md), [session, guard, CSRF and rate-limit foundation](PHASE4C_SECURITY_FOUNDATION.md), [45 new tests](PHASE4C_TEST_REPORT.md). Nothing exposed.
- [x] [Independent 4C review](PHASE4C_INDEPENDENT_REVIEW.md) with 0005 forward guards, [security matrix](PHASE4C_SECURITY_AUDIT.md) and [final tests](PHASE4C_FINAL_TEST_REPORT.md). Restricted 15 min / 1 h and onboarding 24 h confirmed. OD-13 technical design approved and OD-15 approved in principle.
- [x] [Independent local 4D review](PHASE4D_INDEPENDENT_REVIEW.md) including 0006, 0007 and test-only isolation. All AUTH parity IDs remain open.

- [x] [Controlled-development decisions](PHASE4_APPROVED_DECISIONS.md#consolidated-checkpoint-decisions) recorded for OD-12/14/15/16/17. No implementation or activation approval.
- [ ] Require final OD-13/14 legal review, hosted OD-15 approval, OD-8/9 before staff work and OD-18 for independent review. Passwords remain deferred.

See [deadlines](PHASE4_APPROVED_DECISIONS.md#owner-gates-still-open).

## Host decision before any provider console work

**Proposed preview origin** is `https://fivemdepot-preview.taneon88.workers.dev`, the existing named Worker. Keep version URLs disabled. Never exempt callbacks from Access. Validate allowed and denied paths, an expired Access session mid-flow and exact callback routing. If login interception loses state, code or fragment, abandon that attempt and restart. Do not forward private URLs to support or logs.

| Environment | Google web redirect URI | Discord redirect URI | WebAuthn RP ID |
|---|---|---|---|
| Local only if real local clients are later approved | `http://localhost:8787/auth/google/callback` | `http://localhost:8787/auth/discord/callback` | `localhost` |
| Named preview candidate | `https://fivemdepot-preview.taneon88.workers.dev/auth/google/callback` | `https://fivemdepot-preview.taneon88.workers.dev/auth/discord/callback` | `fivemdepot-preview.taneon88.workers.dev` |
| Dedicated preview alternative | `https://auth-preview.fivemdepot.com/auth/google/callback` | `https://auth-preview.fivemdepot.com/auth/discord/callback` | `auth-preview.fivemdepot.com` |
| Future production only | `https://fivemdepot.com/auth/google/callback` | `https://fivemdepot.com/auth/discord/callback` | `fivemdepot.com` |

- [Google web redirect rules](https://developers.google.com/identity/protocols/oauth2/web-server) and [domain policy](https://developers.google.com/identity/protocols/oauth2/policies) require a valid registered URI and authorized domain use. The exact named HTTPS host is a candidate for testing. Its registration, proof of control and brand review are unverified. [Discord](https://docs.discord.com/developers/topics/oauth2) requires matching configured redirects. No evidence here that Discord requires a dedicated custom domain. Confirm actual console acceptance and round trips before calling either usable.
- [WebAuthn RP rules](https://www.w3.org/TR/webauthn-3/) permit the exact effective domain over HTTPS. The [public suffix list](https://publicsuffix.org/list/public_suffix_list.dat) includes `workers.dev`. Never select that suffix, a shared parent or the production RP for preview. Use one exact expected origin including scheme and any non-default port. Test registration and assertion on supported devices. A dedicated subdomain is unnecessary for WebAuthn alone.
- Prefer choosing the dedicated host **before** credential enrollment if provider verification requires it or long-lived testing needs domain control. It is a proposal only. Require separate DNS, certificate, routing and Access coverage approval before exposure. Use a single canonical preview origin, reject other auth hosts, update provider redirects and widget together and re-enroll preview passkeys after host change. A preview subdomain under production is same-site with the apex. Maintain exact origin checks, host-only cookies and separate keys even there.

## Manual owner steps for an independently authorized preview

Follow the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md). Preserve the protected rollback target. Staff enrollment and bootstrap require OD-8, 4H controls, usable enrollment UI and separate operator authorization.

## Verification gates still open

- [x] [4D baseline](PHASE4D_TEST_REPORT.md) reproduced and [final checks](PHASE4D_FINAL_TEST_REPORT.md) passed locally. Owner authorized develop-only synchronization after verification.
- [x] 4E local implementation authorized with `oauth4webapi@3.8.9` and [tested locally](PHASE4E_TEST_REPORT.md) (462/462 across 33 files). Mock providers only.
- [x] [Local correctness changes](PHASE4E_REMEDIATION_REPORT.md) passed [472 tests](PHASE4E_FINAL_TEST_REPORT.md), local migration replay and bundle inspection. Original implementation reports retained.
- [ ] Follow the [consolidated 4E checklist](PHASE4E_CHECKPOINT.md) for authorized security review, local handoff and subsequent exposure gates.
- [ ] [4F HOLD](PHASE4F_READINESS_REPORT.md).

- [ ] Before any hosted identity exposure, pass local negative, race, audit, privacy, asset and accessibility gates, independently review the candidate, prove preview-only routing and rollback, and obtain explicit deployment approval. No real customer data or legacy import. No remote migration under this review.
- [ ] Record protected browser evidence for both providers, contact verification, email login and recovery, duplicate prevention, session revocation, privileged denial, staff enrollment, Access interruption, CSP and safe logs. Measure per-route CPU, memory errors, D1 query cost and daily peaks. No hosted password experiment without a separate decision.
- [ ] Verify fresh/upgrade and restore drill on disposable local data, confirm irreversible lifecycle controls and document deferred parity. Close security and parity IDs only on evidence. Require fresh 4J review, zero open critical/high findings, written medium dispositions and owner sign-off.
- [ ] Production remains separately blocked by the [existing release gates](NEXT_PHASE_HANDOFF.md), including historical credential and admin containment, media exclusion, rights, legal identity, branch safeguards and recovery. Leave all protections active.
