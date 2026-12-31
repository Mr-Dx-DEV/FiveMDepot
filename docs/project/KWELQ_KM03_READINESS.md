# KM03 · Infrastructure readiness decision

19 December 2026 · **Local build verified. HOLD private conversion, publication and hosted preview.**

The owner approved the [final KM02C visuals](KWELQ_KM02C_FINAL.md) and authorized KM03. The engineering review below covers local packages, proposed Windows CI steps and read-only checks of GitHub and Cloudflare. Independent K10 review and release owner sign-off are pending. No remote setting changed.

## Candidate for independent review

The local checkout contains unrelated unpublished changes, including commerce commands in package.json and additional entries in the root asset policy. A first isolated build reproduced KM02C from 58 selected inputs. A second build reproduced the same five hashes with all 15 shared files read from published develop at `dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761`. The additional 43 application and storefront files suffice for the build.

The final CI rehearsal added two Git attribute files, two verification scripts and the proposed workflow to those 43 files. The [48 proposed blobs](../../.wrangler/km03/rehearsal/outgoing.json) were compared to Git's filtered bytes without staging. This manifest is the review scope. Its SHA-256 is `c39b65c57d776aeb59ba0da6568e4f3baee2697c50e9c7be3e1d03745231e328`. The [63 input digests](../../.wrangler/km03/rehearsal/inputs.json) and [individual output digests](../../.wrangler/km03/rehearsal/outputs.json) are local evidence. The output inventory SHA-256 is `003765269fa07de59822adefa9845db0a09b82458ae82f64acbf6d8c9903dbaf`.

| Target | Files excluding manifest | SHA-256 of sha256.json |
| --- | ---: | --- |
| kwelq-agency | 7 | `d9dfe1fa5899dbda23384632cb01890e1a4fa741de79c06f41f0c0baf6350927` |
| kwelq-store | 17 | `f299e216a4444bc7643d71208bca52c332869de400f1bd1e3ea0c5c7a13a65a1` |
| kwelq-docs | 5 | `67666274d17660f1e6f1f9a294561a0eba5c12ab9d6384fc4dfc1f3e863ff456` |
| kwelq-support | 5 | `d4f5cd992463f40ad47d8e970a47615e340f46ad27c2ba4960f9187b442b965d` |
| kwelq-preview | 18 | `725de6c11e3d3fd2f54619c9814bdecc2d865f6cea77a0dda54744d8fc812e42` |

### Verification and CI

- The [Windows job](../../.github/workflows/ci.yml) retains the protected check name and adds host tests, builds, manifest verification and [closed package checks](../../apps/verify-closed.mjs). Git uses automatic CRLF conversion here. [App attributes](../../apps/.gitattributes) pin raw CSS and JavaScript to LF. The separate media attributes preserve binary assets and licence bytes.
- [Local CI rehearsal](../../.wrangler/km03/rehearsal/windows.log) used Node 22.24.0, a locked offline install and separate build and verify commands for each target. The four added CI commands then passed together. All 61 pages, 58 internal destinations, packaged assets, POST rejection and blocked routes were exercised. Of 251 local requests, 47 tested default preview denial. Zero outbound calls. The new steps run on the job's existing triggers. There is no automatic publication step. The hosted job and the full root suite on the prospective commit remain unverified.
- Both local typechecks, scoped ESLint and [25 focused tests](../../.wrangler/km03/focus.log) passed. Full inventory tests stay private. No owner data, inventory, review demo, gallery, backend entries, migrations or credentials enter the 48 proposed blobs. The worktree's separate tests and local harness depend on private fixtures. Do not stage the whole tree.
- GitHub resolved Employment v1.2.0 to `6bad454b56787e3a7cb0c37bb2511e372865824f`. The Devyn fork and credited upstream resolved `a48684effb24ed54a5f25ada8217fc5ae75e2721`. Retain link-only access. The 29 Tebex assignments passed offline price and exclusion checks. The Stripe and Tebex approval sets remain empty. No live purchase or provider verification occurred.
- The frozen MP34A package, both exports and the 39-entry MP34B review manifest verified. The archived storefront passed two identical local starts, 24 pages, 12 assets and 44 blocked paths. Preserve the [MP34B hold](MP34B_ACCEPTANCE.md).

### Build inputs to watch

Start in the repository root with the locked installation. Run `node apps/build.mjs build <id>` then `node apps/build.mjs verify <id>` for agency, docs, support, store and preview. The corresponding config is apps/&lt;id&gt;/wrangler.jsonc or apps/preview.jsonc. The preview is the union. Each independent app has only ASSETS. All five disable workers.dev and version URLs. The preview without ACCESS_TRUST denies access.

Recheck all targets on runtime, lockfile, manifest, shared host, site, UI, build, policy, sanitizer or verification changes. Include the four app origin files. Recheck scoped entry points, themes, media, fonts, notices, the seven credited photos and their attributes. Agency and support use forms. Agency and store use providers. Store and docs consume the free resource data. Store also needs the original catalogue router and domain helpers. The current proposal runs all five every time. Keep [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) separate from Wrangler verification.

## GitHub controls

[Private rules and metadata export](../../.wrangler/km03/github.json) · [PR #1](https://github.com/Mr-Dx-DEV/Kwelq/pull/1)

| Control | KM03 observation |
| --- | --- |
| Repository | Mr-Dx-DEV/Kwelq is public and user-owned. **1384783106 is the repository ID.** Fetch and push point to the renamed URL. One admin collaborator, zero forks, stars or subscribers and no Pages site. Traffic for 4–17 December recorded 311 clones and 124 unique cloners. This does not identify who retains a copy. |
| Refs | Local and remote develop match the base above. Main `5427eab334b8f41efd624ab593e4783bf031b1fd` and feat/phase3-cloudflare-infra `387ad90e51dce558084cc8dc5236578bef5552e9` match KM01. PR #1 is open from develop to main with auto-merge off. |
| Enforcement | Effective rules matched active rulesets 29883552 and 29883558. Both prohibit deletion and force pushes and have no bypass actors. Main requires a PR, resolved discussions and strict Windows verification from Actions 15368 with zero required approvals. Develop permits direct updates. Classic branch protection returned 404. |
| Integration | No repository hooks, deploy keys, Actions secrets or variables returned. Workflow permissions default to read. Public secret scanning and push protection are enabled. The authenticated owner profile returned no plan name. GitHub denied the installation listing with HTTP 403. |
| Private eligibility | [GitHub rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets) require an eligible private plan. [Secret scanning](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning) has separate private eligibility. No evidence establishes continued scanning or push protection on this personal repository. Confirm seats, Actions usage and cost within the zero-spend ceiling. [Visibility changes](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility) cannot recall distributed copies. |

## Cloudflare controls and rollback

Read-only observations match KM01 on the two active versions and both disabled Builds flags. No after-change state exists. The following versions are baselines for the occupied services only.

| Surface | Observation |
| --- | --- |
| fivemdepot | 100% on `06d22f52-572c-4eb1-bc11-a72b89a274d2`. Existing apex custom domain. Development and [version URLs](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/) enabled. Worker Access policy allows selected users. |
| fivemdepot-preview | 100% on `02bbab84-93cb-41f1-845c-4ffb53f589f3`. Development URL enabled, version URLs disabled. Allow and Service Auth policies. A third Access app targets preview versions of this Worker. Zero build triggers and no Builds configuration returned. |
| Anonymous access | HEAD requests to the apex, both development roots and current production version root returned 302 to Access. The named preview version returned 404. No redirects followed. This sample gives no signed-in or full path coverage. |
| Workers Builds | Both automatic builds and build previews are off. No deploy hooks returned for either Worker. One main trigger includes all paths at the repository root. Production and trigger commands agree. They still copy images recursively and target the legacy Worker with ./dist. The latest returned success refers to `5427eab`. Keep this job disabled. |
| Connection | The saved owner and repository ID match, with the old FiveMDepot label. The token reference matches a Builds token entry. The response omitted effective permissions and supplied no usable grant ID. A private checkout under the new path remains unproved. |
| Kwelq | Both zones reported active on Free Website plans with Full SSL. No A, AAAA or CNAME record appeared for the sampled Kwelq apex, www, docs, store, support or preview. No Kwelq Worker, route, custom domain or Access destination was observed. Names are unreserved. Registrar contact, actual preview TLS, Access capacity, named reviewers and key rotation ownership remain open. |

## Decision and handoff

1. **K02–K05** — complete the [restricted owner checklist](KWELQ_OWNER.md). The public main seed, credential reuse and historical media still require custody and remediation evidence. Obtain rights, identity, support and policy decisions. Continue holding all sales.
2. **K03** — verify private protections, cost, GitHub App repository access and token scope. Resolve the legacy recursive command under separate authority. Recheck both switches and effective rules immediately before any approved change. On enforcement loss freeze writes and escalate privately. Never reopen visibility automatically.
3. **K10–K11** — independently review the proposed blob list and five manifests. Any change requires fresh evidence. Checkpoint and develop publication each require authorization. Verify the exact pushed revision and PR CI before any preview. Keep PR #1 open.
4. **K12** — only after K11 and separate approval, establish full-host Access on preview.kwelq.com with named reviewers, default denial, no bypass aliases and approved trust rotation. Test anonymous, denied and allowed identities, static assets, deep links and historical media behind Access. There is no prior Kwelq deployment to restore. First withdrawal must deny access, then isolate the new preview under authority. Never substitute either occupied Worker. Independent K12 acceptance and K13 release remain open.

**Engineering disposition by Codex, 19 December 2026 — HOLD.** The [local integrity record](../../.wrangler/km03/attestation.json) binds the evidence to this review. Its one-time verification key provides file integrity only. Independent reviewer and owner release signatures are outstanding. No staging, commit, push, merge, visibility change, deployment, DNS change, provider activation or remote mutation occurred.
