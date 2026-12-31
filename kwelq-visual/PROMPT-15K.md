# Kwelq · 15K local corrections and launch decisions

20 December 2026 · **Technical separation is feasible. Publication and hosting remain on HOLD.** No approval was issued. No live lookup, external transfer, install, Git write, workflow activation, database operation or deployment occurred. The [15J](PROMPT-15J.md) migration and rollback results stand without repetition.

**Next owner decision.** Name a reviewer and evidence custodian independent of the implementation and approve read-only access to the [local review instructions](../.wrangler/prompt15k-review-7b04e38a3a/REVIEW.md) and five accompanying files in an agreed restricted setting. Decide whether to pursue the limited informational scope below. This is separate from permission to transfer material, modify settings, create commits, activate CI or release.

## What changed locally

- [Asset policy](../apps/asset-policy.mjs) now types the intermediate result as a Buffer or string. [15B verifier](verify-15b.mjs) decodes the already hashed bytes as UTF-8 before JSON parsing. The three supplemental errors are gone. No filtering, initialization, rendering or access checks changed. Both repository typechecks, the expanded JS check including 15J and the new tools, scoped lint and eight public-site tests passed. All 23 asset hashes matched the frozen release.
- **Source boundary.** The JSDoc annotation changes the working asset-policy source bytes. The frozen 15D export retains its original file. Use only that exact approved 70-file set for B. Including this annotation in B would require a new source manifest, tree and workflow pins. The local helper fix needs no website runtime change.
- [Inactive 15K proposal](ci-15k.yml.proposal) and [offline comparator](compare-15k.mjs) address the gaps in 15I. Use the 15K identities together if this option is approved. The prior proposals and the modified working Actions file were preserved. [15K regression checks](verify-15k.mjs) cover 11 commit-history scenarios and 60 simulated events. All passed. All 13 PowerShell blocks parsed after correcting a here-string terminator. No real proposed commits or hosted checks exist.
- Workflow and comparator now compare the complete tree and exact workflow bytes against an externally approved record. The comparator checks both intermediate A commits, the original base, the two-parent A merge and the single B commit. The job checks the head and immediate parents, PR head/base or main predecessor, stage, repository, workflow bytes and root and nested package manifests and locks before package commands. The real merged A ID is unknown. Never substitute a predicted tree for that commit.
- The job retains read-only contents, SHA-pinned actions, credential persistence off, no shared cache, no deploy secret, install scripts disabled, explicit dev and optional packages and the local preview dry-run. It checks installed x64 esbuild and workerd executables and versions, exercises a TypeScript transform, checks the workerd module's resolved executable and checks Wrangler. The probes passed locally on Node 22.24.0, esbuild 0.28.2, workerd 2026-12-08 and Wrangler 4.173.1. These were existing dependencies. Initial code treated the workerd module as a path. The corrected probe uses its default export. npm offline mode after installation only limits npm. It does not isolate arbitrary code. Clean script-free installation, dependency provenance and actual hosted Windows operation remain unverified.
- **Trust limit.** An editable workflow can remove its own guard. Before any push or PR, an independently controlled copy of the comparator must be authenticated and run outside the candidate. Review precise outgoing changes, commit messages, actor permissions and GitHub automation separately. Repository variables supply comparison data. They cannot substitute for trusted review or protect against administrators changing both records and code.

### Comparison record

| Input | 15K identity |
| --- | --- |
| Original main commit | `5427eab334b8f41efd624ab593e4783bf031b1fd` |
| A1 corrected schema SHA-256 | `f1008c923856fa93d180a51bddd9eacd227470511d8409740f6287b5313df7bf` |
| A1 intermediate tree | `caf8f95e24f98755786a95aef43c14a7c8de4964` |
| A2 LF workflow SHA-256 | `f60775ecbeb249838faa87bab1feae1a9ef44f3da1268b2a53c5eff0bef3e495` |
| A2 workflow blob, mode 100644 | `82994a6b2acb39602dd2a21d3f4607a747b42b96` |
| Proposed A tree | `139d3ead2a02755b45b3511c645cb465ad5d2c54` |
| Website subtree | `db0f0ea9bb6f14c139c4e2747a30fc3f8f4c951f` |
| Proposed B tree | `fc72978b4e289cce3b894ee103bc765a098a23b4` |

### Confidential package

`.wrangler/prompt15k-review-7b04e38a3a/` is a Git-ignored, owner-context-only local directory. Six regular files were checked by allowlist, digest, sensitive-pattern scan and Windows ACL. The current operator alone has an explicit access grant. Do not broaden it or copy material without separate authority.

- `administrator.sql.txt` contains the pinned clean postimage. `windows-ci.yml.txt` contains the inert proposal.
- `compare-15k.mjs` performs read-only comparisons. `evidence.json` contains the structural synthetic 010 specification, dated masked rule evidence, package scripts, lock digests and selected native integrity records.
- `REVIEW.md` gives review steps and limitations. `SHA256SUMS.txt` covers the other five files. Its SHA-256 is `eaafe8a46a7b65e62e9137ec7a41694c3a3bceeadac42da267e7ce15b7a3d8bd`. Authenticate it separately before trusting the contents.

No historical SQL, removal patch, credentials, operator details, private customer records, raw logs, databases, installed modules, complete checkout or website payload is included. The reviewer needs independently authenticated access to the matching source, exact lockfiles and controlled tools for reproduction. The two-file comparison passed on the packaged copies. The manifest is a local integrity record only.

## Who requires independent review

| Authority | What actually applies |
| --- | --- |
| GitHub configuration | [15H evidence](PROMPT-15H.md#github-evidence), 20 December, main ruleset 29883552, recorded a PR, resolved threads, strict current **Windows verification** from GitHub Actions app 15368 and **zero required approving reviews**. No bypass actors were listed. This is dated evidence. A genuine current check remains necessary. No evidence establishes a GitHub or Cloudflare requirement to hire an outside auditor. |
| Owner and repository instructions | [AGENTS.md](../AGENTS.md) §§2–3 reserve publication, branch actions, phase changes and releases to the owner. [Git workflow](../docs/project/GIT_WORKFLOW.md) lines 3–13, 31–37 and 46–52 require owner review, normally develop → main, protected preview, rights, containment and recovery. The sole-owner policy explicitly retains zero required approvals and calls for one if another maintainer joins. A separate security decision cannot replace the owner's release decision. |
| Project security evidence | [KM04](../docs/project/KWELQ_KM04.md) lines 3 and 53–56 and [KM04.1 re-verification](../docs/project/KM041_REVERIFY.md) lines 3–8 and 53 require independence for K10 attestation. The local [KM04.2 report](E:/Project/K10-042-20261219/results/KM04.2.md) lines 15, 30–32 and 129 records the shared-host limitation, failed gate D and required custody work. Its [next assignment](E:/Project/K10-042-20261219/results/NEXT.md) lines 3–9 requires owner appointment and separate control for finding 06. These records assessed an earlier candidate. |
| Application to the current sites | [15A](PROMPT-15A.md) lines 9 and 22 carried forward custody finding 06. [15C](PROMPT-15C.md) lines 112–119 applied independent sign-off to informational publication. [15I](PROMPT-15I.md) and [15J](PROMPT-15J.md) proposed separate A1/A2 reviews. These are project review conditions and recommendations. They do not establish a new GitHub vote, outside firm, paid audit, or mandatory rerun of every historical private-feature test. Preserve the security hold until the owner records the applicable scope and the evidence supports it. |

**Acceptance evidence.** A competent reviewer independent of implementation and the earlier operator can be internal. Record who controls the machine, runner image, toolchain, dependency cache and authenticated source. Review A1 for safe defaults, intended ownership, recovery and disclosure. Review A2 for exact code and history, action and dependency provenance, negative controls, isolated installation, execution and no release authority. For B independently reproduce the exact four outputs and assess public boundaries and recovery. Record signed, dated, separate decisions per scope, reviewer identity and independence, digests, commands, expected and observed results, exceptions, unresolved risks and supporting evidence references. Shared custody or unsupported assertions leave the decision preliminary. No sign-off exists here.

## Informational scope decision

**Yes, the four websites can operate without the private stack.** The approved design uses only each site's own static ASSETS binding. No MariaDB import, privileged identity, migration 010, customer database, D1 binding, recruitment, mail sending, assistant, payment, download, private admin or cloud Git build integration is needed to serve the pages. Preserve the 29 paid and two free holds. Keep MP34B and private features closed. Existing mail routing, Brevo, D1 and unrelated integrations remain separate.

**No public launch is cleared today.** An informational decision must still address shared publishing and recovery access, history exposure, trust, rights, origin controls and rollback. A1 is a security correction for the proposed repository path, not an application runtime dependency. No alternate channel is authorized to bypass the project gates. Prepare the four packages separately and expose them together. The 15J partial state left seven navigation targets closed.

## Remaining launch checklist

Only outstanding actions are listed. Steps 1–3 and content preparation can proceed in parallel once authorized. Keep the four-site release closed until the scoped conditions pass.

| Step | Responsible party | Outstanding action and authority |
| --- | --- | --- |
| 1 | Owner and security custodian | Approve the informational-only scope, designate independent custody and authorize the restricted review location. Record which disconnected controls remain blocked. Resolve shared risks 01–05 with masked issuer, operator, restore, registrar, support and recovery evidence or an independently supported, explicit scope disposition. Require separate authority for any provider changes. |
| 2 | Owner and repository administrator | Approve confidential handling of historical diffs and the broad app grant. Confirm protections, visibility eligibility, current base, automation isolation and PR #1 impact. Decide the exception for the two main-based branches and sequencing of protected preview before main. If the normal preview requirement cannot be met, hold the merge pending an explicit owner decision. No public removal diff or relaxed rule. |
| 3 | Reviewer and owner | Issue separate A1 and A2 dispositions. Validate action provenance, clean dependency execution and controls in a credential-free isolated environment. Approve the temporary branch filters, two-parent merge method and successor CI plan. Authorize isolated local commit preparation separately from any push. |
| 4 | Repository administrator and owner | For A, compare the exact two commits with the trusted checker, approve and set the non-secret `KWELQ_REVIEW_A` record before publication. Separately authorize CI activation, protected branch publication and PR. Require genuine passing current Windows verification, resolved threads and owner merge decision. Recheck actual merged tip, tree and PR #1. Stop if history or effective rules differ. |
| 5 | Content owner and build custodian | Complete rights and privacy review for the five included media/notice files, Kwelq and N3X copy, code, links, business disclosures and support contact. Reproduce the exact frozen 70-file subtree and 35 output files under independent custody. Approve only that scope, including dependency and portability evidence. |
| 6 | Repository administrator and owner | Authorize B preparation on actual merged A. Run the checker against separately confirmed A head and merged tip. Approve and set `KWELQ_REVIEW_B`. Authorize add-only branch push and PR separately. Require current checks, review, protected verification and distinct merge authority. Preserve PR #1. No production deploy on merge. |
| 7 | Hosting owner and independent verifier | Before applicable merges, separately authorize protected verification of the exact candidate outside production. Confirm Access/MFA and alternate-host denial, TLS and HTTPS behavior, all 66 pages, cross-site links, blocked actions and rollback from independently retained packages. Agree a witnessed recovery target and operator. Record clearance for public controls 06, 08, 10 and 12 plus applicable 14, 15 and 19. |
| 8 | Owner and release operator | Approve exact Worker versions and closed fallbacks, then DNS/TLS deltas and coordinated cutover. Preserve existing integrations and verify routing, certificates, headers, navigation and disabled features after cutover. Roll back on drift. Retain noindex unless separately approved. |

The new two-record mechanism and two-parent merge convention are proposed technical choices. They require owner approval and compatible settings. No variable, workflow or branch was created remotely. All 12 prior findings remain open pending scoped disposition. Stop at 15K.
