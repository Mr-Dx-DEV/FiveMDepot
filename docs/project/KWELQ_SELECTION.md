# KM02E.1 · Owner repository selection

19 December 2026 · Private local implementation · Release and visual acceptance remain open

[Owner gallery](http://127.0.0.1:8834/#github) · [Evidence register](http://127.0.0.1:8834/#register) · [Agency](http://127.0.0.1:8834/#github/Agency) · [N3X](http://127.0.0.1:8834/#github/N3X) · [Pending](http://127.0.0.1:8834/#github/Review) · [Priority files](http://127.0.0.1:8834/#github/priority) · [Placement notes](http://127.0.0.1:8834/#github/flags) · [Placement preview](http://127.0.0.1:8834/#github/preview)

## Owner decision

The local selection at `.wrangler/owner/kwelq-selection.json` has SHA-256 `97eef70d3e486e2642db222e0fdad64f6bfe90f82e17a5acafc93e2acf39deed`. A read-only GitHub REST enumeration at 02:36 UTC matched all 72 public repository IDs, names, visibility and owner. The 61 retained items comprise 29 Agency, 31 N3X and one pending. The 11 exclusions stop at ID validation. They have no inspection, thumbnail, detail, placement or publication control in this candidate. Earlier KM02E.1 evidence is historical. Its broad shortlist is superseded by the owner file.

Only the retained items are provided to the current studio. Each has a stable `#resource/<numeric ID>` location, original editorial copy, category, setup or hold instructions, attribution record, security findings, related items where applicable and a cover. Two covers use the approved assets. The other 59 are original procedural illustrations. No upstream images or software are redistributed. The register compares IDs, rights and review state. The full local record is [selection-report.json](../../.wrangler/selection/selection-report.json). Keep it and the remaining inspection evidence on the owner's machine.

[Employment for LB Phone](http://127.0.0.1:8834/#resource/1495715048) stays at v1.2.0 on N3X. [Devyn Backitems](http://127.0.0.1:8834/#resource/741899314) is assigned to Agency, retaining devin-monro attribution and its approved commit. The previous N3X reference remains in the frozen [placement baseline](http://127.0.0.1:8834/#free). Recommend an attributed Agency integration note and an explicit decision on retiring that old listing before release. [superpowers](http://127.0.0.1:8834/#resource/1460777060) has no destination or editable placement.

## What was inspected

| Evidence | Result |
| --- | --- |
| Revisions | 60 accessible commit trees, including both approved pins. No truncated tree response. [Food_Props](http://127.0.0.1:8834/#resource/1023246922) had no accessible commit. |
| Text | 653 files across 59 repositories. 54 supplied a README, including 37 root guides. 56 had sampled source, configuration or other project text. CSE438-LAB supplied Packet Tracer projects without readable setup text. Profile forks and a restricted installer had README-only evidence. |
| Lineage | 24 GitHub forks have parent and upstream references. 59 of 60 earliest listed commits have a linked public account. Import history does not prove authorship. Require the contributor chain for bundled work. |
| Rights | 18 recognized root licence labels with files, three mixed or unclassified and 40 without a confirmed root licence. No blanket clearance. Verify terms at the exact revision, notices, embedded files and separate media permissions. See [GitHub licence detection](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository). |
| Server collections | All 21 remain in private review. Obtain per-component authorship, licences, platform restrictions, asset rights, a clean configuration and a sanitized test schema. |
| Security | 32 repositories matched at least one heuristic. 13 had key or webhook patterns at 28 file locations, 18 had possible credential assignments, 24 had contact or identifier patterns and four had connection patterns. Groups overlap. Matches may include placeholders and public notices. |
| Sampling limits | Up to 28 eligible text files per repository. Root guidance, licences, manifests, representative code and sensitive configuration names were prioritized. No complete history scan, binary execution, secret validation, data dump inspection, installation certification or live account testing. Missing documentation is identified on each record. |

The [priority view](http://127.0.0.1:8834/#github/priority) shows the 13 highest priority cases. Also select **Credential assignments** in the [register](http://127.0.0.1:8834/#register) to cover the remaining assignment matches. The dashboard reports paths and pattern types only. No credential values were persisted by the scanner.

1. Identify the issuing service and affected deployments privately. Revoke or rotate genuine exposed keys or webhook URLs at the provider and replace them in protected configuration. Review access logs and confirm retirement with the issuer. Follow [GitHub’s remediation guidance](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret).
2. Record the file, issuer, remediation date and verification result without including any secret. Require separate authority before source cleanup or history edits. Preserve the evidence and check identifiers for privacy issues.
3. Review the 49 placement notes, including external reference projects, academic work, profile forks, server holds and the pending decision. Treat contact matches, third-party archives and unverified binaries as review items. No activation or unaudited installer instructions are provided.

## Local operation and isolation

With the current machine's Node 22 and dependencies, start `node kwelq-selection/server.mjs` from the repository root only when ports 8832–8834 are free. This replaces the older studio launcher for the current review. Keep the restricted evidence directories present. No GitHub query is made on startup. The owner file is hash-checked against the snapshot. Do not run both launchers at once. The older launcher restores the unfiltered historical dashboard and is for baseline recovery only.

[Agency](http://127.0.0.1:8832/agency/) · [Store](http://127.0.0.1:8832/store/) · [Docs](http://127.0.0.1:8832/docs/) · [Support](http://127.0.0.1:8832/support/) · [Private store](http://127.0.0.1:8833/store/) · [Operator studio](http://127.0.0.1:8834/) · [Inventory](http://127.0.0.1:8834/#inventory) · [Sync](http://127.0.0.1:8834/#sync) · [Feedback lab](http://127.0.0.1:8834/#reviews/agency)

The loopback operator server uses the existing local D1 store. Visibility and placement use a separate selection scope, allowed values specific to the destination, a fingerprint bound to selection, ID, site, revision and findings, and an atomic audit entry. Changes only affect the placement preview. Hiding an item retains the evidence and review page. Only the owner file can assign destinations. Old GitHub decision requests are blocked. No admin route was added to the sites. No remote resources changed.

`owner.mjs` and `scan.mjs` are one-shot evidence collectors using read-only GitHub requests. Snapshot files are exclusive. For a later owner revision use a fresh private evidence directory, validate the new file, collect fresh metadata, review new briefs and test a separate candidate. Do not overwrite the evidence. The earlier approved free pins and the exact 29 recorded Tebex tuples remain intact. Full live coverage still requires Creator evidence. Stripe remains planned for eligible offerings, designated gaming products stay assigned to Tebex, free resources require no checkout and MP34B remains on HOLD.

## Verification and handoff

- [Focused tests](../../.wrangler/selection/focused.log) passed 28/28 including three isolated selection tests. Final selection tests, project typecheck and lint passed. The earlier full regression remains documented in [KM02E.1](KWELQ_KM02E1.md). It was not rerun for this operator-only change.
- [Chrome verification](../../.wrangler/selection/browser.json) checked 61 covers and detail routes, 11 exclusions, all studio navigation destinations, keyboard, history, search, filters, reduced motion and viewport overflow at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 and 2560 pixels. No console errors or overflow found. Automated axe checks on the gallery, register and five detail states found no violations. This is partial accessibility coverage. [Touch checks](../../.wrangler/selection/touch.cjs) used disposable Miniflare state on separate ports to verify placement, visibility, reload, preview filtering and held requests.
- [Desktop](../../.wrangler/selection/gallery.png) · [Mobile](../../.wrangler/selection/mobile.png) · [Register](../../.wrangler/selection/register.png) · [Agency](../../.wrangler/selection/selection-Agency.png) · [N3X](../../.wrangler/selection/selection-N3X.png) · [Pending](../../.wrangler/selection/selection-Review.png)
- KM02D, KM02E and KM02E.1 integrity checks passed for 81, 322 and 75 entries. The KM03 record and MP34B attestation passed. A new selection digest manifest is kept separately in `.wrangler/selection/seal.json`.

**Next assignment · KM02E.2** Reconcile sanitized Creator and Headless inventory evidence in dry-run mode. Verify the flagged repository remediation, source permissions, release pins and media rights. Resolve the earlier Backitems placement. Present a revised private release matrix for explicit owner review. Keep infrastructure handoff, publication, all payment activation and remote work gated.
