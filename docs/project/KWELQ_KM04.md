# KM04 · Independent local K10 review

**Assignment for a reviewer independent of the KM03 implementation.** Inspect the [KM03 remediation](KWELQ_KM03_LOCAL.md), reproduce the candidate and return a signed decision on the precise scope below. No acceptance has been issued. No need to repeat KM02C design work. Owner inputs may proceed in parallel via [one checklist](KWELQ_OWNER.md).

## Scope

Use the full SHA-256 values in the remediation record for the 49-file ZIP, manifest, package checks and five outputs. Pin a private copy of the record before starting. Check the older 48-file attestation only as historical evidence. Do not publish or substitute any of the private files. No staging, commit, branch creation, push, remote operation, email, paid action, deployment, migration of existing data or PR change.

## Run from the repository root

Use Windows PowerShell with Node 22.24.0 on PATH and the existing locked offline npm cache. Review the scripts before executing them. Stop on any nonzero exit, missing evidence, hash drift, unexpected egress or unapproved path. Use a fresh isolated directory for the reproduction. The commands below write local ignored copies and a fresh test database only.

```powershell
$ErrorActionPreference = 'Stop'
$env:WRANGLER_SEND_METRICS = 'false'
$env:WRANGLER_OFFLINE = 'true'
$env:npm_config_offline = 'true'
function Invoke-KwelqReviewStep {
  $program = $args[0]
  $parameters = @($args[1..($args.Length - 1)])
  & $program @parameters
  if ($LASTEXITCODE -ne 0) { throw "Review failed in $program" }
}
Invoke-KwelqReviewStep node ops/kwelq/review.mjs
Invoke-KwelqReviewStep node --test ops/kwelq/prepare.test.mjs
Invoke-KwelqReviewStep node .wrangler/km03/attest.mjs
Invoke-KwelqReviewStep python .wrangler/r34/attest.py
Invoke-KwelqReviewStep node --experimental-strip-types --test apps/providers.test.mjs
$evidence = Resolve-Path .wrangler/km03-local/review-uAqL0u
$base = (Get-Content "$evidence/manifest.json" -Raw | ConvertFrom-Json).base
$review = New-Item -ItemType Directory -Path (Join-Path .wrangler/km03-local ([guid]::NewGuid().ToString()))
$clean = New-Item -ItemType Directory -Path (Join-Path $review.FullName clean)
Invoke-KwelqReviewStep git archive --format=tar "--output=$($review.FullName)/base.tar" $base
Invoke-KwelqReviewStep tar.exe -xf "$($review.FullName)/base.tar" -C $clean.FullName
Invoke-KwelqReviewStep tar.exe -xf "$evidence/checkpoint.zip" -C $clean.FullName
Push-Location $clean.FullName
try {
  Invoke-KwelqReviewStep npm.cmd ci --offline --no-audit --no-fund
  Invoke-KwelqReviewStep node --test apps/hosts.test.mjs
  foreach ($id in @('agency','docs','support','store','preview')) {
    Invoke-KwelqReviewStep node apps/build.mjs build $id
    Invoke-KwelqReviewStep node apps/build.mjs verify $id
  }
  Invoke-KwelqReviewStep node apps/verify-closed.mjs
  Invoke-KwelqReviewStep npm.cmd run check
} finally { Pop-Location }
```

Review the expected digests independently against `dist/sha256.json` for each app and `apps/dist/sha256.json` for preview. From the repository root dry-run a target with `node node_modules/wrangler/bin/wrangler.js deploy --dry-run --cwd .wrangler/km03-local/packages-W5BFJx/preview --config wrangler.jsonc --outdir <absolute-new-private-directory>`. Substitute each ID in turn with separate new output directories, keeping `--dry-run`. Check the prebuilt entry against the emitted entry and assets against the manifest. Verify no alternate URLs or bindings beyond ASSETS. Never upload.

## Reviewer decision

1. Independently inspect every proposed Git object, diff against the base, workflow permissions, actual public output, notices, image rights and exposure. Exclude legacy containment, private records, held code and hidden credentials. Reconcile the ZIP to the 49-path manifest and the rebuild to all five hashes. Record the known workerd diagnostics and investigate any changed failure pattern.
2. Verify the full-host Access boundary with real local signatures and rejection paths. Confirm 61 pages, redirects, static assets, CSP, no-store, noindex, denied writes and historic media denial. Check 29 price tuples offline, two attributed links, no live purchase destinations, empty provider approvals, unchanged MP34B evidence and absence of backend access. No real customer data.
3. Verify the K02–K05 evidence privately. Assess the separate legacy replacement plan without adding it to the app package. Distinguish technical reproducibility, rights to share source, private conversion eligibility, sale scope and hosted proof. Missing evidence keeps the affected gate on hold.
4. Return a new restricted report with reviewer identity, independence statement, UTC time, exact hashes, commands, outputs, exceptions, reproduction steps and signed GO or HOLD. Give a specific correction and retest for each finding. Do not alter earlier attestations. A local technical pass alone grants no release authority. Stop for owner decision before K11.
