# Phase 3 handoff · 13 December 2026

**Ready for local development when the owner authorizes the phase. Production remains on hold.**
No catalogue feature, import or hosted preview was implemented in this transition.
The [verified application checkpoint](HOSTED_VERIFICATION_REPORT.md) is integrated into
`develop`. The feature branch name does not imply that Phase 3 has started.

## First local milestone

1. Start from up-to-date `develop`. On Windows run `npm ci`, `npm run check`,
   `npm run db:migrations:list:local`. Follow [recovery guidance](ROLLBACK_PLAN.md) before
   applying pending migrations with `npm run db:migrate:local`. Use only development DB
   `fivemdepot-dev` under local Wrangler state. Keep the two tested migrations intact.
2. Map CAT-1 through CAT-7 against [migration parity](MIGRATION_PLAN.md) and the legacy read
   contract. Define the smallest public product and category fields, unique slugs and
   indexes. Add a forward migration with explicit non-null keys and test fresh, upgrade,
   replay, duplicate, orphan and invalid rows using synthetic data only.
3. Build the read-only Hono catalogue with parameter binding, validated pagination and
   public-only responses. Test unpublished products, empty results, errors and unknown
   slugs. Keep the legacy store guard until a working adapter is verified.
4. Continue with sanitization (CAT-8), escaped SSR, canonical URLs and structured data
   (CAT-9), redirects (PLT-7), robots and sitemap (PLT-8). Keep preview noindex. Verify
   route parity and denied asset paths. No real payments, account import or file delivery.

## Decisions and boundaries

| Scope | Requirement |
|---|---|
| Local synthetic catalogue | Owner start instruction. No hosted D1, R2, credentials, live customer data, paid plan or production fix needed to write local tests. |
| Real data and public SEO | Resolve D7 before any real import. Confirm D9 public business identity before publishing metadata. Require per-product and media rights (C4/D5). Keep dumps outside Git and public output. |
| Hosted preview | Separate approvals for staging and Access per [deployment guide](DEPLOYMENT_GUIDE.md#4-isolated-verification). Only a data-backed preview needs an approved remote `fivemdepot-dev`, its real ID and synthetic fixtures. Never bind production. |
| Production | Urgently contain media, reconcile Access and the build log, finish credential and session remediation, protect main, verify a restricted preview, dashboard and headers, prove recovery, and obtain explicit release approval. Defer `fivemdepot-db` until a separate cutover decision. |
| Sales | Identity, legal and licence checks, Tebex integration and fulfillment verification remain separate gates. Static pages and a 503 guard cannot support orders. |

See the [tracker](TASK_TRACKER.md), [Git workflow](GIT_WORKFLOW.md) and
[owner checklist](MANUAL_SETUP.md). Stop at the phase boundary for review.
