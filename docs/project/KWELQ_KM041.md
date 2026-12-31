# KM04.1 • Local engineering and security remediation

19 December 2026 · KM04.1-local.1 · Owner review pending · MP34B HOLD

[Review dashboard](http://127.0.0.1:8851/) · [Findings CSV](http://127.0.0.1:8851/Findings.csv) · [Owner checklist](http://127.0.0.1:8851/checklist) · [Independent assignment](http://127.0.0.1:8851/review)

## Decision

The candidate is available for local review. Four findings meet their local verification requirements. Sixteen remain open, including both critical and all ten high findings. No provider has confirmed retirement here. This is same-host engineering evidence from the remediation session. Independent custody, separate re-verification and authorization remain outstanding. No KM05, publication, provider activation, repository mutation or release approval follows from these results.

| Original findings | Disposition | Boundary |
|---|---|---|
| 01, 02, 03, 04, 05, 11 | External evidence required | Issuer, deployment history and commercial eligibility |
| 06 | Independent verification required | Distinct reviewer, runner and trust root |
| 07, 08, 09, 12, 14, 15, 19 | Partially remediated | Hosted enforcement, operational custody and clean-room repeat |
| 10, 16 | Owner decision required | Distribution rights, identity, intake and future hosting |
| 13, 17, 18, 20 | Remediated and locally verified | Redirects, diagnostic attribution, binary handling and distribution defaults |

Findings.csv retains the original nine columns, including severity, evidence and acceptance criteria. The final four columns record work, proof and remaining requirements for each ID. Local disposition does not remove an original release gate. For 17 and 18 the diagnostic classification and test criteria are satisfied locally. The emulator and experimental API warnings remain.

## Candidate boundary and evidence

The prior KM03 Refresh handoff (208 entries), both original 402-file manifests, the KM04 preliminary archive, 489 KM02H hashes, 56 source references, 19 prior tool hashes, 31 old signed-record file references and three sanitized replacement hashes were checked before changes. Historical signature files were preserved. Matching hashes establish consistency only. Previous publisher identity was not independently authenticated.

New tools live in `ops/km041`. The frozen export was generated twice from isolated local KM02H inputs using the original capture tool. New packaging, test and loopback runtime overlays are separate from prior implementations. The only legacy test change is the content-type and exact byte assertion in `worker/test/workers/commerce-operations.test.ts`. The source tree has substantial pre-existing uncommitted changes. Neither the Git HEAD nor a prior signature identifies this whole candidate.

- Both LF and CRLF tool builds produced 402 identical files. The normalized package map SHA-256 is `3647773e14bf11c38306886692390403491803820e0b9db6174e4838005516ef`. The approved projection hash is `2683ee9851a4e91f14109644e6e93d6db8e4f950ead1c27d16ea0a5dabcc1450`.
- Compared with KM03 Refresh, only six Workers and six manifests changed. All 378 asset objects are byte-identical, preserving the sites, admin client, assistant UI, Classic Motion, letter dance and particle artwork. Script and asset parity does not prove visual equivalence on every device.
- Agency 18, Store 89, Docs 10 and Support 10. Preview mirrors the 127 website routes. Admin is a separate gated client. The route verifier checked 10,481 internal link occurrences including preview. Six Miniflare smoke cases, six Wrangler dry runs and six local static mappings passed. There were no dry-run warnings. Raw asset objects, protected endpoints, unexpected package files and altered Workers were rejected. Restoring a pristine package passed.
- Every package has ASSETS only, worker-first delivery, no domain or database bindings, no public worker URL, no alternate preview URL and no automatic release. Noindex and no-store remain. The admin and preview packages deny by default. The separate loopback workspaces use local fixtures and must never be deployed.

## Store compatibility

The original gate failed at /docs. The seven aliases below now emit permanent 301 responses to the approved static targets. For authenticated preview use the matching site prefix within that preview. The local previews use the same path prefixes. GET and HEAD, trailing slash and query cases, exact targets, response body, one-hop termination and anonymous preview denial are covered in `verify-routes.mjs`. All 84 cases passed. Application preview parameters remain reserved. Legacy queries are discarded, including return URLs. No held product is made available.

| Old store path | Destination |
|---|---|
| /docs | https://docs.kwelq.com/ |
| /docs/product-details | https://docs.kwelq.com/compatibility |
| /compatibility | https://support.kwelq.com/ |
| /contact | https://support.kwelq.com/ |
| /support | https://support.kwelq.com/ |
| /services | https://kwelq.com/services/games |
| /server-packs | /c/server-packs |

The more specific product-details mapping follows apps/store/index.ts and apps/test.mjs. It takes precedence over the general docs wording in MIGRATION_PLAN §5. The original history and prior delivery were left intact.

## Security controls and remaining work

**Credentials.** The three existing sanitized config, catalogue and SQL replacements remain in restricted KM03 containment. custody.py checks their recorded hashes, required external bootstrap values and absence of the shared seed, defaults and personal contacts. requirements.json is a value-free configuration template. No legacy PHP, SQL dump, password, owner file or secret bundle was included in the release packages. Historical Git exposure survives source remediation. Follow OWNER.md before any affected operation.

**Identity.** Issuer, audience, key set, review window, token times, algorithm, type, subject and signature are checked in the protected Worker. Synthetic identities exercised a well-shaped token signed with the wrong key, missing attestation, CSRF, origin, role and workspace restrictions, expiry, rate limits, one-use grant consumption, revocation and shutdown. The local service contract starts locked. It requires recent MFA attestation from a trusted issuer, 30-minute idle and four-hour hard limits, hashed session lookup, a five-second request-bound grant and a redacted audit sink. The eight-role policy is exercised separately from the editor. Local authority maps and callbacks are test infrastructure. Production requires private transactional identity and application services, per-object permission checks, durable rate and audit storage, trusted enrolment, key refresh, access logs and separate recovery operators. No operator-file login path is shipped. Require separate admin and preview audiences, mandatory MFA, alternate-origin controls and monitored emergency revocation. Edge enforcement remains unverified.

**Four assistants.** Site, origin, tab, source revision, visibility and session context constrain local retrieval. When a service is eventually bound, the gateway isolates cookies and passes a site-specific snapshot and preview principal. The binding must independently enforce those inputs. Local tests covered cross-tab rejection, opt-in history, clear, hidden and stale sources, restricted content, consent, input and injection handling, quotas, provider failure, shutdown, touch, keyboard and silent microphone fallback. Audio capture and external generation remain off. No actual provider budget or hosted data-deletion guarantee exists.

**Media.** The new runtime validates content and size instead of trusting filenames. It limits raw and output media to 24,000,000 bytes each, uses site-scoped hash names, validates reads and re-encodes approved tracks or rasters. Tested PNG to WebP, MP4, WebM and MP3 decoding, actual browser playback, malformed files, size and type rejection, corruption and cross-site denial. Use trusted absolute local decoder paths only. Limits include 24 MP input, 2200 px image bound, up to 1920 × 1080 video output, 300 s output, two active ingest slots and a local 500 MB aggregate cap. Unsupported encodings or files requiring unavailable seeking can fail closed. The local decoder runs as the local user. Hosted quarantine, sandboxing, malware review, ownership, retention and deletion are still required. Original media stores were never migrated.

## Catalogue and restrictions

The offline snapshot reconciled 72 unique public owner IDs against previously recorded evidence. Agency 29, N3X 31, pending 1 and excluded 11. All 19 private repositories stay outside the selection. The two pins and their notices remain intact. Resolve devyn-backitems placement explicitly. The separate community set contains 52 unique active links, 89 pending, 12 rejected and 3 duplicate decisions. All 29 recorded Tebex IDs, USD integer prices and hold states matched. The live total is unknown. All 14 approved media references matched. Public screening found no held resource routes, private or excluded owner URLs, paid IDs or links, review fixture markers or administrative command markers. This is a scoped check against known records, with no new rights claims.

Keep Stripe deferred, Tebex assigned only to compliant eligible products, free resources outside payments, hosting disabled, enquiries unsent and commercial functions held. Do not infer availability from the local inventory.

## Tests, diagnostics and known limitations

- TypeScript, lint, JS syntax, asset policy, identity and commerce integration passed. The Worker suite passed 1,332 tests in 109 files. All 78 focused application tests passed. The clean Windows installation used 235 installed packages. 237 lock-referenced cache objects matched SHA-512. All 79 missing entries were optional. Dependency origin, advisories, other OS binaries and the proposed inactive CI workflow still require external review. No CI runner or live dependency service was used.
- Packaged browser checks covered seven representative destinations at Chrome 390/1440 and Edge 768. No overflow, page errors or blocked requests were recorded in 21 cases. Fourteen Chrome axe checks and sixteen assistant panel cases at 320/390/768/1440 reported no violations in the configured rules. These are automated samples, not a manual accessibility certification.
- Full managed-site Chrome sweep passed 254 visits across all 127 routes at 390 px touch with reduced motion and 1440 px desktop. Checked status, final path, title, noindex, overflow, page exceptions and outside requests. This pass checked initial rendering, not every permutation of each interactive control. The review dashboard passed links, keyboard expansion, axe and overflow checks at 360, 768 and 1366 px, plus 14 loopback redirect requests. See managed.json and dashboard.json.
- The three isolated suites produced exactly 1/5/1 inputGateBroken messages with 16/13/5 passing tests. The complete suite produced exactly seven. Deferred constraint rejection and rollback cases account for the pattern. Engine internals remain opaque. Fail any future positive-path recurrence, changed count or rollback discrepancy. The octet-stream test passed alone and in the suite with no binary-to-text warning. Node SQLite remains experimental on 22.24.0. Pin the runtime and repeat migration and recovery before upgrades.
- Other diagnostics include offline Request.cf placeholders, a missing oauth4webapi source-map reference, deprecated node-domexception and an expected CSRF rejection. The process guard recorded 42 refused nonlocal attempts at evidence collection. It is not an OS-level egress audit. Logs retain warnings in the restricted lab. No external result was used.
- The prior control-center permission failure did not recur with independent login windows. A counter rehearsal allowed 20 requests, refused 21 and reset next minute. Login-window exhaustion is consistent with the prior shared sequence but the original response trace is absent. First-run launcher path, missing workflow fixture and lint configuration issues were corrected. The anonymous session endpoint intentionally returns null, while protected data returns 401. The lockdown test now verifies both. The dashboard check initially ran before the report files existed. The additional browser sweep needed a CommonJS import correction. Keep these attempts available to the reviewer.

## Recovery, shutdown and rollback

1. For local shutdown place an empty file named `shutdown` or `disable-guide` in the candidate operator directory. The next matching request latches the denial. A restart after removal is required. Stop the process to end in-flight activity immediately. Review redacted audit events, re-establish trusted access and replace compromised credentials before any restart. Restart discards sessions and rotates local access. Do not copy operator keys between profiles.
2. The disposable rehearsal upgraded 0001 → 0002 → 0003, verified failed-batch atomicity, reopen, logical and physical restore, down/up on a throwaway copy, foreign keys, integrity and forced exit during a transaction. Authenticated restore rejected wrong keys and damaged ciphertext. The six-file fixture with four media files restored in 366 ms on the second run. A separate stopped workflow copy restored 160 current rows across four workspaces plus two media files in 378 ms. These small-sample timings are not recovery objectives.
3. For a supervised local backup stop writers. Use backup.mjs seal only on a stopped copy, with a new protected staging path and a separate per-snapshot 32-byte key supplied in memory. Keep the encrypted envelope separate from its custodian and staging, restrict and retire plaintext staging after verification. The in-memory helper caps input at 64 MB. It covers the application D1 file and validated media. Protect settings, approved source and control overlays separately. It excludes credentials and sessions. Test keys were ephemeral. No operator database was backed up or restored here.
4. Use recover into a nonexistent isolated directory with a trusted parent. Verify authentication, hashes, database integrity, role denials, current rows, ownership, playback and an application restart. Quarantine a failed target. Never replace a live database or apply down migrations to an existing environment. For larger or hosted stores require a separate streaming backup, managed keys, independently protected offsite copies and a timed restore test.
5. To discard this local candidate, stop only the KM04.1 listeners and return to the preserved KM02H workspace and original KM03 evidence. Retain the restricted lab for investigation. Do not copy new media indexes onto old databases. The prior packages still lack the seven redirects and are not a release fallback. Do not reset the working tree. The new code is isolated under ops/km041 plus the explicit byte assertion and documentation.

## Next gate

Review OWNER.md and the per-ID CSV. Appoint the reviewer described in REVERIFY.md under separate authority. Require an independently anchored source and artifact mapping, clean repeat, issuer records and all relevant rights and operational evidence before considering another phase. Protected preview, publication, production administration, enquiries, payments, live AI and hosting remain blocked.
