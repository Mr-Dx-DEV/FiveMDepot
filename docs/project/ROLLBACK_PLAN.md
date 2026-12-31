# Recovery plan for fivemdepot

**Release blocked until a recovery build is verified.** Owner-only production actions. No live
rollback, DNS change, database restore or release was run during remediation.

## Isolated storefront preview

On 18 December 2026 the [live inventory](INFRASTRUCTURE_STATUS.md#cloudflare-inventory-18-december-2026) confirmed the existing preview at v10, 100% on `02bbab84-93cb-41f1-845c-4ffb53f589f3`. Record this as a recovery candidate for that protected application only. No hosted recovery rehearsal has been approved or run.

The private closed-preview archive (SHA-256 `23799e8dc429f7d43554a3314613db0741938cd83cb3ff00ac61bcb388e5ae32`) names the same Worker. Its configuration has only ASSETS, no DB, no routes, version URLs disabled and Worker observability off. Uploading it would replace the running preview and change its configuration. Keep the existing Worker and D1 untouched.

1. Before an approved replacement, recheck the exact active version, matching assets, DB identity, three variables, version metadata, observability, hostnames, Access policies and build triggers. Stop on drift. Obtain independent review and authorization for the target and recovery procedure.
2. Under separate approval, rehearse returning the preview to its recorded version and assets. Verify settings independently, including DB → `fivemdepot-dev`, migration history through 0003, named Access protection, version URLs disabled, an authorized catalogue read and anonymous denial. No D1 restore or migration belongs to this switch.
3. For the public catalogue, require its own approved closed Worker and assets with tested rollback. Neither active application is a clean public fallback. Keep production protected.

## Recorded versions

Wrangler deployment and version lists agreed on four entries. Times are UTC on 12 December 2026.

| Deployment | Version | Evidence |
|---|---|---|
| 19:40:19 | `06d22f52-572c-4eb1-bc11-a72b89a274d2` | Active at 100%, matches apex health, asset drift and unavailable legacy API |
| 17:45:26 | `e2470d37-7275-4ef4-a407-ab0389a38175` | Previous Wrangler release, no resource binding types returned, stability and asset rights unproven |
| 17:44:22 | `d1a0e43b-8a15-4235-80b0-b52a0ad07822` | Dashboard template |
| 17:44:20 | `1c65ec1e-04c0-4e56-8b48-e8c965df72bb` | Dashboard template |

No previous stable application version is established. Neither an old template nor Git
`5427eab` qualifies by age. Before release, record a tested recovery build's immutable ID,
commit, approved asset manifest, bindings, schema compatibility, owner, acceptable downtime
and maximum data loss. Prepare a separate rights-cleared maintenance build if none qualifies.

## Prepare before changing anything

1. Re-read `npx wrangler deployments list --name fivemdepot` and
   `npx wrangler versions list --name fivemdepot`. Inspect the selected ID with
   `npx wrangler versions view <version-id> --name fivemdepot` privately. Confirm bindings
   still exist. Retain redacted build settings, host list, hashes and smoke results.
2. Preserve a consistent database checkpoint before writes. No remote D1 exists today.
   When provisioned, the owner should record a [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)
   bookmark and [export](https://developers.cloudflare.com/d1/best-practices/import-export-data/)
   to access-controlled encrypted storage outside the repo. Label by UTC, schema, source
   and release. Check checksum, restore into a separate approved target, compare counts,
   keys and control totals. Never copy customer exports into public previews.
3. For 0002, verify the expected 0001 schema, no extra dependent triggers, indexes, views or
   inbound references, sufficient space for replacement tables and valid records. Null or blank
   keys, invalid digests and fractional or negative attempts must be resolved offline. The
   migration copies before swapping and fails on invalid data. Verify previous code can work
   with stricter writes. Do not edit or reverse applied migrations. Future changes must keep
   the last release compatible until the rollback window closes.
4. Once R2 or Tebex exists, retain immutable file keys, checksums, private snapshots and the
   last reconciled payment watermark. Agree who can pause sales, preserve incoming events
   and reconcile deltas.

## Respond to a bad release

1. On unexpected publication, failing critical routes, data drift, failed identity checks or
   wrong grants, stop releases and affected writes. Keep durable webhook intake available
   when implemented. Record the UTC incident start and current version. Preserve new data.
2. The owner chooses a verified compatible version in Workers & Pages → fivemdepot →
   Deployments → Rollback. Verify the ID before confirming. If no safe version exists,
   keep affected paths closed and use the approved maintenance release process. Never select
   a previous version automatically. [Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
   takes time to propagate and leaves D1, R2, external payments and dashboard build settings
   unchanged. Check for asset version skew and missing bindings.
3. Verify the matching static manifest, generated controls and cached objects. The owner
   should purge affected cache entries if needed. Check apex and every enabled alternate
   host. Never restore excluded media or switch assets to the repo root.
4. For database corruption only, preserve the newest state first. Use a separate restore
   rehearsal, reconcile newer writes and payment events, and obtain explicit incident approval
   before any production data action. Prefer a compatible forward repair for schema issues.
   Follow [After any database restore](PHASE5_COMMERCE_RUNBOOK.md#after-any-database-restore) before reopening.
   Never restore the decision register together with the main database.
5. Recover Git through a reviewed revert or corrective commit on `develop`, followed by a
   release PR. Identify the exact faulty commits and preserve later fixes. Never revert a
   credential removal, reset shared history or force-push. A Git revert alone cannot recover
   a running deployment.

## Verify before reopening

- Check status, version, headers, redirects and denied paths against the
  [release checklist](DEPLOYMENT_GUIDE.md). Confirm admin and buyer authorization separately.
  A healthy liveness route is insufficient. Record matching file hashes and cache results.
- Compare migration ledger, integrity, references, row counts and financial totals by currency.
  Reconcile missed provider events and file versions. Keep sales closed on any discrepancy.
- Review redacted logs, alerting, errors and latency. Record actual downtime, lost or replayed
  writes and owner sign-off. Local recovery evidence is in [the test report](REMEDIATION_TEST_REPORT.md).
  A timed hosted drill with the real release candidate remains outstanding.
