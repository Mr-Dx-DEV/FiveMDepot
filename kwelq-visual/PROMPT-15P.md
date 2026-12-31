# Kwelq · 15P · Cloudflare-first release

20 December 2026 · **Ready for isolated local A preparation only.** This supersedes the 15O sign-in request. Keep Mr-Dx-DEV/Kwelq, Cloudflare DNS/TLS, four Workers with Static Assets, D1 for applications, private R2 for files, Email Routing and Brevo. No Vercel, Shopify, ZAP or VPS dependency, subscription, dashboard approval or new integration. Reopen a provider issue only if a Kwelq-specific hook, mapping, build or deployment appears.

**Next authorization** — Create only A1 and A2 in a new isolated local bare Git repository from pinned main with the owner's GitHub noreply attribution. Permit local object and ref writes in that directory only. No checkout changes, remote fetch, push, exposed diff, workflow activation, settings, PR or deployment. Keep the directory confidential because its ancestry includes the legacy version.

## What is executable

- [Git preparation](commits-15p.mjs) derived A1, A2 and B exactly in memory. [GitHub runner](github-15p.mjs) separates record, push, PR, merge and merge verification. No default writes. Local A uses only the local object store and approved postimages. B accepts only the verified two-parent A merge.
- The frozen config calls a source-tree verifier absent from standalone artifacts. [Package adapter](pack-15p.mjs) created four independent configs at `E:\Project\Kwelq-15P-loVpqP`. Local integrity guards replace that unavailable command. Bundling is disabled. All 31 dist files retain their original bytes including both dependency notices. Only the four configs in this copy were adapted. ASSETS only, Worker first, alternate URLs disabled and no routes. Inventory SHA-256 `dca7cd971f7ac109d935e07eb0f9d83c1192397baa64ad4b57f7956f46c540fb`.
- [Closed packages](closed-15p.mjs) at `E:\Project\Kwelq-15P-closed-Hz5e6P` use the previously rehearsed 15J response and no bindings. Inventory SHA-256 `cb4dd07a4a394c8684d945d5d506992c089e85b6784cf947745bc3467e18cc70`. Preserve both sets independently. The [15M original](PROMPT-15M.md) at `E:\Project\Kwelq-15M-pKpOCe` and its 71 source files and 35 release artifacts remain unchanged. No design, feature or legacy source edits.
- Wrangler 4.173.1 parsed all eight configs. Four closed handlers returned empty 503, no-store and noindex. [Four local tests](release-15p.test.mjs) passed, including missing decisions, public visibility, lost scanning, bypass, wrong check issuer, PR #1 and package tampering. Scoped lint passed. Node 22.24.0 avoids any Windows script policy change. No repeat builds or audits. Git and provider write paths remain unexecuted.

## Minimum controls

**Platform.** Preserve [15N rules](PROMPT-15N.md), both protected branches, current PR, resolved conversations and strict Windows verification from GitHub Actions 15368. Zero standard approvals in that snapshot. Respect all effective rules. Preserve PR #1 and reassess its competing workflow addition after each base advance without modifying it.

**Before remote publication.** Public develop already matches the correction. Treat the differing legacy main version as potentially exposed. Resolve 01–05 privately with masked retirement/isolation, reuse, import, restore, mail and recovery evidence. Avoid any public deletion diff. The current public personal repository has no demonstrated confidential route retaining scanning and protections. The runner blocks public writes as a project safeguard. Do not convert visibility or weaken controls. If the owner later resolves the historical disclosure constraint by a different supported method, revisit the specific interlock under separate authority. All twelve findings remain open.

**App access.** Keep the MFA-protected owner and native read-only Actions. None of the [ten grants](PROMPT-15O.md#minimum-application-access) needs Kwelq write access. First exclude Paperclip because it can alter both approval variables and workflows. Restrict the remaining administration, workflow and code writers from the release repository. The narrow change per installation is selection of every currently required unrelated repository while omitting Kwelq. Preserve the unrelated Cloudflare build. Confirm the retained list and recovery scope before changing anything. Future repositories would require explicit selection. No global revocation, no new service, no provider login gate. If an app must stay, document its actual need and isolate the release refs, CI and approval records from its writes. A grant alone is not proof of deployment.

**Solo policy.** Before push, verify independently retained hashes and comparator off-host, clean Windows tools, signed action provenance, cache, script-disabled installs, failure cases, full PR checks and two matching builds. Keep separate authenticated recovery custody. Record signed UTC owner decisions for A1, A2 and the exact B manifest, temporary develop-first exception, source-only A, two-parent merges, limited CI scope and successor policy. Confirm no automatic release trigger. No independent clearance claimed.

## Commands · PowerShell from project root

Local read-only setup. Use the pinned local runtime, no global tool installation.

```powershell
$node = (Resolve-Path '.\.wrangler\32b\node22\node.exe').Path
$tool = (Resolve-Path '.\kwelq-visual').Path
$gitPrep = Join-Path $tool 'commits-15p.mjs'
$github = Join-Path $tool 'github-15p.mjs'
$release = 'E:\Project\Kwelq-15P-loVpqP'
$closed = 'E:\Project\Kwelq-15P-closed-Hz5e6P'
$wrangler = (Resolve-Path '.\node_modules\wrangler\bin\wrangler.js').Path
function Invoke-KwelqReleaseNode {
    & $node @args
    if ($LASTEXITCODE -ne 0) { throw 'Stop. Check the last result before continuing.' }
}
Invoke-KwelqReleaseNode $github plan
Invoke-KwelqReleaseNode "$tool\pack-15p.mjs" check $release
Invoke-KwelqReleaseNode "$tool\closed-15p.mjs" check $closed
```

**A · only after local authorization.** Use the GitHub-provided noreply alias for Mr-Dx-DEV. On security/remove-shared-seed, A1 replaces only database.sql with the corrected postimage. A2 adds only .github/workflows/ci.yml from the [inactive proposal](ci-15m.yml.proposal). No SQL execution. Never push A1 alone.

```powershell
$env:KWELQ_GITHUB_NOREPLY = Read-Host 'Approved GitHub noreply address'
$a = Invoke-KwelqReleaseNode $gitPrep A --owner-authorized-local-A | ConvertFrom-Json
$bare = Read-Host 'Paste the newly printed local bare directory'
$a | Format-List stage,head,parent,base,tree,workflow
```

Required main `5427eab334b8f41efd624ab593e4783bf031b1fd`, A1 tree `caf8f95e24f98755786a95aef43c14a7c8de4964`, A tree `d80eda23600372fabb64f47d19c6776bd5f80cf8`. Compare every outgoing commit and parent with the authenticated [15M comparator](compare-15m.mjs).

**Remote commands blocked today.** Each line needs a separate decision. Never batch. Compare off-host JSON before setting KWELQ_REVIEW_A or B. A push activates CI. Before owner merge verify actual PR workflow bytes, current Windows job and merge revision. After each merge verify both parents and successful post-merge CI.

```powershell
Invoke-KwelqReleaseNode $github record A --owner-authorized-A-record $bare $a.head -
Invoke-KwelqReleaseNode $github push A --owner-authorized-A-push $bare $a.head -
$prA = (Invoke-KwelqReleaseNode $github open A --owner-authorized-A-open $bare $a.head - | ConvertFrom-Json).number
Invoke-KwelqReleaseNode $github merge A --owner-authorized-A-merge $bare $a.head $prA
$mainA = (Invoke-KwelqReleaseNode $github verify A --owner-authorized-A-verify $bare $a.head $prA | ConvertFrom-Json).verifiedMerge
```

**B · after verified A.** One add-only commit on feat/kwelq-public-source from the confirmed merge. Exactly [71 paths](E:/Project/Kwelq-15M-pKpOCe/publication.tsv) under kwelq-public, mode 100644. No dist, release tools or reports. Subtree `f03418bbaef498fbad8aa08c8d6d4246f4ef41ac`, B tree `cf33b6647f8f140836978694b822ca4ae504ac06`.

```powershell
$b = Invoke-KwelqReleaseNode $gitPrep B --owner-authorized-local-B $bare $mainA $a.head | ConvertFrom-Json
Invoke-KwelqReleaseNode $github record B --owner-authorized-B-record $bare $b.head - $mainA $a.head
Invoke-KwelqReleaseNode $github push B --owner-authorized-B-push $bare $b.head - $mainA $a.head
$prB = (Invoke-KwelqReleaseNode $github open B --owner-authorized-B-open $bare $b.head - $mainA $a.head | ConvertFrom-Json).number
```

Stop for protected four-site verification and owner merge authority.

```powershell
Invoke-KwelqReleaseNode $github merge B --owner-authorized-B-merge $bare $b.head $prB $mainA $a.head
Invoke-KwelqReleaseNode $github verify B --owner-authorized-B-verify $bare $b.head $prB $mainA $a.head
```

## Cloudflare · future owner operation only

| Worker folder in each kit | Eventual custom domain |
| --- | --- |
| kwelq-agency | kwelq.com |
| kwelq-store | store.kwelq.com |
| kwelq-docs | docs.kwelq.com |
| kwelq-support | support.kwelq.com |

Use [Wrangler](https://developers.cloudflare.com/workers/wrangler/commands/workers/) and [version promotion](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/) only under separate hosting authority. One Worker at a time. Verify account, unused name, absent routes and hashes first. Keep immutable recovery copies. Never use root Wrangler config. For a new Worker, the owner creates a closed first version with no domain, records its version ID and separately authorizes the candidate upload. No DNS assignment in these configs.

```powershell
$worker = Read-Host 'One approved Worker folder'
if ($worker -cnotin @('kwelq-agency','kwelq-store','kwelq-docs','kwelq-support')) { throw 'Unknown Worker' }
$closedDir = Join-Path $closed $worker
$siteDir = Join-Path $release $worker
Invoke-KwelqReleaseNode $wrangler deploy --cwd $closedDir --config wrangler.jsonc --no-bundle
Invoke-KwelqReleaseNode $wrangler versions list --cwd $closedDir --config wrangler.jsonc
Invoke-KwelqReleaseNode $wrangler versions upload --cwd $siteDir --config wrangler.jsonc --no-bundle
```

Before candidate traffic require Access/MFA, denied anonymous and alternate hosts and separate approval for precise custom domain, DNS and TLS changes while closed. These packages require their exact host. Check certificate coverage, HTTPS enforcement and impact of any TLS/redirect change on unrelated traffic. Keep Email Routing, support forwarding, Brevo and other records intact. Verify both IDs against this same Worker.

```powershell
$candidateID = [guid](Read-Host 'Verified candidate version ID')
$closedID = [guid](Read-Host 'Verified closed version ID')
Invoke-KwelqReleaseNode $wrangler versions deploy "$candidateID@100%" --cwd $siteDir --config wrangler.jsonc
```

Rollback only on authorized recovery. Return affected sites and dependencies to their own closed versions with protection retained.

```powershell
Invoke-KwelqReleaseNode $wrangler versions deploy "$closedID@100%" --cwd $closedDir --config wrangler.jsonc
```

Verify HTTPS, assets, private path denials, closed submissions and cross-site navigation. After B integration, ownership, applicable disclosures, retention, contact and prior-order support checks, separately authorize coordinated public opening. Keep noindex. No administration, hiring, transactions or external delivery activation.

## Later application storage · outside the informational launch

- **D1** — The [foundation](../docs/project/KWELQ_FOUNDATION.md) recorded only fivemdepot-dev and no hosted register. The production root config still has no D1 binding. Preserve dev. Before application activation confirm actual production IDs and ownership, isolate development/preview, reconcile worker/migrations including 0032 and the 0029 gap against applied history, and resolve REGISTER separately for dependent features. Require tested backup/restore, explicit administrator provisioning, authorization, retention and an owner-run migration plan. Never import the shared seed or bind these sites to D1.
- **R2** — [Earlier setup](../docs/project/CLOUDFLARE_SETUP.md) recorded R2 unavailable. No current live availability claim. Before file features confirm enablement and cost authorization, separate real private and backup buckets, least-privilege application bindings, no public origin, upload validation, retention, recovery and entitlement-checked short-lived download access. No bucket required for static assets.
- **Email** — Keep routing and Brevo. Any future transactional sending requires separate approval. No delivery or storage credentials belong in these packages.
