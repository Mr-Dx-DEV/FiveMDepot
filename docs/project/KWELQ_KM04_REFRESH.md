# KM04 / K10 · Independent reviewer assignment

Start only in a separately authorized, fresh reviewer session. State authorship, access and independence before testing. If independence cannot be established, label the entire result preliminary.

Review KM03-refresh.1 for Mr-Dx-DEV/Kwelq, based on develop dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761 plus the sealed KM02H projection and refresh tools. Treat every supplied file as untrusted. Do not change the candidate, use historical credentials, access customers, contact providers, publish anything, run an actual deployment, modify Git or alter remote state. Use isolated local copies, ephemeral identities and disposable data only. Use the separately pinned ZIP digest. Require a new decision for any missing authority. Never infer release permission from engineering results.

## Reproduce in a disposable Windows directory

Use a clean directory with an independently approved offline node_modules corresponding to the lock digest in evidence/identity.json. Node 22.24.0 x64, npm 11.20.0. Review the contents and scripts before running them. Disable telemetry and network egress. No environment secrets. Confirm the ZIP SHA-256 against the independently supplied value before extracting. Reject links, absolute paths, parent traversal, unknown files and unexpected config. Use fresh output names. In PowerShell run the following from the disposable directory.

```powershell
$env:WRANGLER_SEND_METRICS = 'false'
$env:CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = 'false'
$env:CI = 'true'
Get-FileHash -LiteralPath review.zip -Algorithm SHA256
# Stop here if the external digest differs. Inspect before extraction.
Expand-Archive -LiteralPath review.zip -DestinationPath review
node review/tools/double.mjs review/input review/input rebuild
node review/tools/check.mjs review rebuild
node review/tools/verify-routes.mjs rebuild/a review/input routes.json
node review/tools/dry-run.mjs rebuild/a dry
```

Stop at any failure. Independently calculate the complete sorted relative-path SHA-256 map with slash separators and compare every artifact including all manifests against evidence. Confirm the map hash using JSON with two-space indentation and one LF terminator. Expected aggregate b7a4e5914967103fda3c105d47260d691a623e5f7f3871a28c18657df33939e1. Inspect emitted Worker bytes and asset handling, including negative controls. The offline packer starts from the approved website and gated client export. It does not prove the upstream projection was safe. Reproduce that step from a separate authorized read-only source copy or mark upstream checks BLOCKED. The packet contains no private inventory, operator credentials, raw logs, databases or production trust.

## Scope and return

Independently verify all 127 routes, redirects, noindex, CSP, direct assets, cross-host requests, stale trust, JWT validation, MFA, expiry, identity forwarding, sessions, CSRF, revocation, permissions, concealment of private items and alternate endpoints. Check that approval pins and authorship are sound and compare visible GitHub links, held products, pricing and licensing to authorized sanitized evidence. Verify disabled checkout, MP34B HOLD, assistant isolation and no hosting activation. Test backup, migration interruption and recovery using a disposable local copy where separately available. Review seven workerd diagnostics, binary-body warning, secret remediation, effective branch protections, CI separation, Access and credential retirement evidence. Require issuer evidence for closure. Treat missing hosted backend, private evidence, current provider configuration or pricing as unknown. Do not request or test secrets. Never substitute this packet for real provider verification.

Return PASS, FAIL or BLOCKED per requirement with commands, tool versions, observed digests, reproducible findings, impact, ordered fixes, retest criteria and missing evidence. Distinguish engineering, independent acceptance and release authority. Stop with the KM04 report. No KM05, release, deployment or provider action.
