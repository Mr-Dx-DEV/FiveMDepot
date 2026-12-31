# Manual setup and owner decisions

**KM02F · Local review.** [Sign-in and owner checklist](KWELQ_KM02F.md). GitHub selection is complete. Earlier selection requests are historical. The new [central administration](http://127.0.0.1:8840/) protects the previous desk. Do not send access files or secrets.

**KM02E.1 · Local only.** [Catalogue and feedback handoff](KWELQ_KM02E1.md#minimum-owner-inputs) · [Review dashboard](http://127.0.0.1:8834/). Supply only sanitized catalogue evidence, select GitHub candidates and confirm publication rights. Keep credentials on the server. No provider, mail or release action is authorized.

**KM03 · 19 December 2026.** Use the [single owner checklist](KWELQ_OWNER.md), [local controls and rollback](KWELQ_KM03_LOCAL.md) and [KM04 independent assignment](KWELQ_KM04.md). Earlier provider instructions are historical. No activation authority.

**Kwelq · 19 December 2026.** Follow [K02–K05](TASK_TRACKER.md#main-master-task-board) and the [audit](KWELQ_FOUNDATION.md). The zone and registration are active. Verify registrar contact requirements privately. The GitHub rename is already reflected locally, while Workers Builds retains the old label and unsafe copy command. Keep both build switches off. Record the app grant, token scope, operator, seller details, working mail, alert dispositions, approved rights and provider evidence privately. Do not attach a domain, change mail, rename, reconnect, update remote settings, deploy or use the historical preview archive from these instructions.

**Current hosting, 18 December 2026.** Use the [read-only Cloudflare inventory](INFRASTRUCTURE_STATUS.md#cloudflare-inventory-18-december-2026), [credential dispositions](SECURITY_AUDIT.md#credential-disposition-18-december-2026) and [mail checks](STOREFRONT_LAUNCH.md#mail-verification). Plesk instructions apply only to confirmed surviving legacy systems. Preserve mail independently. Do not recreate old hosting, restore a database to inspect it or act on a historic credential.

**18 December 2026 · Direct Tebex webstore option.** Use the [consolidated storefront checklist](STOREFRONT_LAUNCH.md) for the isolated N3X catalogue, including dashboard reconciliation, rights and credential containment. The Headless credentials, database migrations, identity setup and webhooks below relate to the deferred custom platform. Do not provision them for this option. No change to existing authority or production protections.

## Authentication and test-store owner checklist

15 December 2026 · This checklist takes precedence over older setup instructions below. No provisioning, secret entry, migration, deployment or activation is authorized. Stop on a charge, wrong environment, missing approval or failed isolation. Record only target, date, revision and redacted results.

### Read-only inventory and decision queue

**Owner priority — reconcile Access before hosted work.** Cloudflare's current Worker destination IDs and policy definitions differ from the [reported cleanup](PREVIEW_HOSTED_VERIFICATION.md#post-qa-cleanup). Named preview (6 h) has one email Allow plus Service Auth referencing an existing token expiring 13 December 2027 UTC. Production (24 h) has one email Allow. A third app (24 h) named for production targets the preview script's `preview_worker` ID with a Cloudflare account member rule. Confirm the actual version URLs covered on both scripts, including production's enabled version URL. No token use, ownership inference or proof of public access. Review service-token purpose, audience, access logs and any other consumers. If obsolete, authorize revocation, policy cleanup and retest per §L. Require owner-only protection and alias denial before identity QA.

| Gate | Owner decision or action | Codex work after specific approval |
|---|---|---|
| Local | Follow the [4H disposition and 4I assignment](NEXT_PHASE_HANDOFF.md). Approve 4I entry separately, confirm a reviewer independent of implementation and coordination, then decide acceptance, checkpoint and publication separately. Appoint independent pre-host and 4J reviewers (OD-18). | Implement only the approved scope. Freeze, verify, obtain external review and check isolation before any authorized push. |
| Phase 1 | Complete A1–A7, B8–9 and I–K. Confirm existing admin removal, session invalidation, baseline tag approval, main protection, required CI, build root, deployed media, D8 notice and legacy DB custody. No customer import. | Verify cleanup evidence, deployed artifact and rollback targets. Prepare tag or notice only with authority. |
| Security and law | Decide D9 and OD-13/14/15, final text, retention and holds below. Approve operator identity, all-owners loss procedure, independent physical factors, offline recovery rehearsal, invitation guard disposition and mandatory notice delivery. Disposition deferred parity before launch. | Verify the approved policies, synthetic restoration, audit preservation, failure paths, quota telemetry and browser matrix. |
| Hosted | Select host/RP and exact Access policy, authorize DNS/TLS, isolated provider projects, testers, sender and secrets separately. Verify Free subscriptions, usage, remaining capacity and no paid overage. Complete the owner browser record. | Check bindings, prepare disabled wiring and restore rehearsal. After separate approvals only, migrate preview, deploy protected revision, test each provider, verify denials, rollback and cleanup. No production changes. |
| Commerce | Decide D3 legal channels, D4 plans, D5 rights, D9 seller disclosures, currency, regional prices, tax, payouts, refund/retention terms, coupon sequence and basket metadata. Approve OQ19 private test store, individual credentials, reconciliation access and webhook ingress. No OQ20 early work assumed. | Follow the [gated Phase 5 assignment](PHASE4I_ACCEPTANCE.md#phase-5-readiness). Keep live sales and Phase 6 delivery off. |

**Observed configuration.** Both [deployed versions](PHASE4I_ACCEPTANCE.md#read-only-publication-baseline) matched. Production has apex and workers.dev, no DB binding. Named preview has workers.dev and `DB → fivemdepot-dev`. The only matching D1 listed was dev. Read-only dev migration names matched 0001–0003. Local 0004–0018 (15 files) require preflight and separate approval. No production D1 operation. Both Workers expose ASSETS, CF_VERSION_METADATA, ENVIRONMENT, LOG_LEVEL and SITE_ORIGIN. Both Worker secret lists and the widget inventory were empty. Subscription read returned 403. Google, Discord and Resend consoles, plan status and real traffic remain unverified.

**Configuration inventory.** Follow [identity-config.ts](../../worker/src/lib/identity-config.ts). Planned public names are `GOOGLE_CLIENT_ID`, `DISCORD_CLIENT_ID`, `TURNSTILE_SITE_KEY`, `EMAIL_PROVIDER`, `EMAIL_FROM`. Owner-managed per-environment secrets are `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY`, `EMAIL_API_KEY`. Keep mock IDENTITY_MODE local. Approve Access issuer/audience, trusted key refresh, RP/origin and event verification wiring before activation. No hosted adapters implied. If the proposed custom origin is approved, register exactly `https://auth-preview.fivemdepot.com/auth/google/callback` and `https://auth-preview.fivemdepot.com/auth/discord/callback`. No approved live callback yet. Keep [Google](https://developers.google.com/identity/openid-connect/openid-connect) HTTPS issuer strict and [Discord](https://docs.discord.com/developers/topics/oauth2) off pending confidential-client S256 and issuer evidence.

**$0 ceiling.** Published Free limits are [Workers](https://developers.cloudflare.com/workers/platform/limits/) 100,000 requests/day and 10 ms CPU per HTTP invocation, [D1](https://developers.cloudflare.com/d1/platform/pricing/) 5 million rows read and 100,000 written/day, [500 MB per database, 5 GB total and seven days Time Travel](https://developers.cloudflare.com/d1/platform/limits/), [Turnstile](https://developers.cloudflare.com/turnstile/plans/) 20 widgets and [Resend](https://resend.com/pricing) 100 emails/day and 3,000/month. These are shared ceilings. Measure other workloads, index writes, peak CPU, Access capacity and provider quotas. Keep [local limits](PHASE4_APPROVED_DECISIONS.md#phase-4f-local-mail-limits) including recovery reserve and 1M reads/25k writes per day for identity trials. Fail closed on missing counters or exhausted limits. No upgrade or hosted budget approved.

### Before hosted identity work

- [ ] **Contain and rotate exposed credentials.** Follow sections I–K. Inventory affected clients, keys, sessions and webhooks by name. Contain exposure first. Coordinate replacement and rollback with each consumer, revoke old access, invalidate affected sessions, check provider logs and verify retired credentials fail. Keep independent environment secrets in approved secret storage. Never include values, callback parameters, tokens or personal screenshots in the record.
- [ ] **Complete the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record).** Use Chrome Guest through Owner Access on the recorded 286732e target, version 317459ca-3207-4e45-9d0b-c43e125b2875. Stop if changed. Follow every listed navigation, keyboard, 390/1440 px, source, redirect, sitemap, Lighthouse and 15-minute Access check. Leave non-owner denial open without an authorized test identity. This earlier catalogue check is separate from hosted auth QA.
- [ ] **Approve policy and limits.** Finalize immutable Terms and Privacy versions, explicit Terms consent and separate Privacy acknowledgement, contact, deletion, cancellation, holds, backups, export and provider disclosures. Review the 14-day grace and provisional retention of 180 days for security events, two years for admin audit, 30 days for ended sessions and seven days for spent proof metadata. Preserve referenced ledger operations. Approve OD-15 thresholds, retry and spending limits. Keep signup and purge scheduling off pending evidence.
- [ ] **Require local sign-offs and a rollback plan.** Preserve 4G and 4H engineering evidence including E3. Complete UI review and independent pre-host checks. Confirm approved revision, isolated bindings, feature flags off, recovery operator and verified code, assets and database rollback targets. Obtain separate authorization for each hosted change. Keep E4 linking disabled and enforce C4 in 4I.

### Protected preview, only after authorization

- [ ] **Choose one permanent origin.** Follow [provider guide §2](PHASE4_PROVIDER_SETUP_GUIDE.md#2-select-one-protected-origin). For passkeys the proposed origin is `https://auth-preview.fivemdepot.com` with RP ID `auth-preview.fivemdepot.com`. Confirm domain control and separate DNS, TLS, routing and Access approvals first. Never enroll against workers.dev or the parent RP. A host change requires new enrollment and updated callbacks and widget.
- [ ] **Verify Access before exposure.** Cover the entire preview including callbacks and every administrative path, API and alias. Use owner-only administrative policy, deny alternate hosts and public version URLs, and check unauthenticated and authorized non-owner denial. Validate Access JWT signature, issuer, audience and expiry in the Worker. Application MFA and RBAC remain mandatory. Restart interrupted OAuth attempts. Never add a callback bypass.
- [ ] **Rehearse D1 recovery before migrating.** Verify the preview binding targets `fivemdepot-dev`, never `fivemdepot-db`. Record schema ledger and backup point, preserve independent revocation and purge evidence, and rehearse isolated restoration. Replay revocations and purges or refuse unsafe restores. Verify old sessions and proofs stay invalid and purged data remains absent. After separate migration approval apply only reviewed pending migrations in order. Stop on failed preflight. Verify empty replay, integrity, foreign keys and held requests. Keep traffic closed until checks pass.
- [ ] **Prepare separate development clients** using the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md). Use the single chosen origin plus the exact paths below. No trailing slash, wildcard, production host or PR callback. Keep credentials distinct and disabled. Confirm provider compatibility and protected routing before any live test.
  - [ ] **Google first.** External Testing audience, approved testers and application allowlist, Web application, `/auth/google/callback`, scopes `openid email`. Verify S256, state, nonce, signature, issuer policy, audience and stable subject. Resolve bare-issuer compatibility.
  - [ ] **Discord second.** Confidential authorization-code client, `/auth/discord/callback`, scopes `identify email`. Verify S256 support, state and issuer `https://discord.com` before exchange. Validate string subject, missing email, denial and collisions. No automatic linking by email.
- [ ] **Turnstile before live sends.** Managed widget for the exact hostname, pre-clearance off. Verify server-side Siteverify success, hostname and action, expiry at 300 seconds, replay and outage denial. Keep atomic limits in force.
- [ ] **Resend last.** Separate development workspace and approved region. Obtain DNS authority for `dev-mail.fivemdepot.com`, verify generated DKIM and SPF/return-path records and DMARC alignment. Disable click/open tracking. Restrict sending key to the domain and recipients to approved testers. Confirm free capacity, combined and recovery budgets, bounce suppression, scanner-safe explicit redemption and no automatic retry on uncertain delivery.
- [ ] **Administrator enrollment.** After the approved 4H flow exists, verify environment, internal ID and independent primary proof. Enroll two independent user-verifying passkeys, at most one synced. Secure ten offline single-use codes. Bootstrap once offline with no existing grants and an unused marker. Verify atomic grant, revocation, audit and rerun refusal. Test restricted recovery, last-owner protection and the audited offline recovery runbook. Never reopen bootstrap.
- [ ] **Hosted 4J evidence.** On the exact authorized protected revision verify both OAuth round trips, email verification, signup, login, recovery, session revocation, deletion and cancellation notices, export, MFA, privileged denial, Access interruptions, keyboard and mobile UI, CSP, cache controls and redacted logs. Record CPU, memory errors, D1 cost and peaks. Rehearse rollback and obtain independent sign-off. Production requires separate release authority.

### Commerce after identity gates

- [ ] **Tebex S0 only.** Obtain D3 legal clearance, product licence/provenance and separate OQ19 test-store provisioning authority. Confirm isolated FiveM test store and Cfx.re connection, rights-cleared test packages, IDs, escrow and subscription decision. Use separate test Headless credentials and webhook secret only after approval. Design an independently approved validation endpoint without weakening authentication preview protection. Verify Cfx.re authorization, basket `custom` round trip, coupon order, signed webhook validation, retries, idempotency, refunds and escrow with test transactions only. No real charges or alternate provider delivery. See section D for the store inventory. Keep live store credentials separate.

### Hosted handoff (22B, 17 December 2026)

**MP24B update, 17 December 2026. HOLD.** Use this sequence with sections A–N. The owner setup preparation is complete. Approval and verification of each change remain separate. Keep the remote-write guard enabled. An agent may prepare and verify an approved step, but the owner performs any blocked write. Stop for missing authority, an unexpected target, a failed denial or restore, a payment method request or any incremental cost. Budget **$0**. Record only dates, targets, revisions and redacted results.

**Read-only baseline.** Both [MP22A runs](HOSTED_AUTH_ACCEPTANCE.md#after-publication-17-december-2026) remain green on `dc6c14d` (15 steps apiece). PR #1 is open without auto-merge against `5427eab`. Neither branch is protected. No repository webhook or GitHub deployment for that head. The Workers Builds trigger lists main only and the named preview has none. The trigger listing does not prove both dashboard disable switches. Production and preview still serve the MP22A versions at 100%, with zero secrets and schedules on each. Production has no DB. Preview DB matches `fivemdepot-dev`, with 0001–0003 applied. No auth-preview DNS record, Worker custom domain or matching Turnstile widget was found for the proposed host. Three related Access apps remain, including a six-hour policy set with Service Auth. Real provider configuration, user access and remaining free capacity are unverified.

| Order | Owner action or decision | Agent work within separate authorization |
|---|---|---|
| 1 | Contain the seeded legacy administrator and exposed credentials first (A1–2, I–K). Disable access, invalidate sessions, rotate every affected consumer, retire old credentials and review logs. Keep secrets out of the record. | Check redacted containment evidence. No legacy changes or customer import. |
| 2 | Confirm D3, D5, D9, seller details, tax, refunds, final Terms and Privacy including buyer IP sent to Tebex, retention, holds, pricing and [wording](OWNER_WORDING_APPROVAL.md). Supply provenance and delivery rights per product. | Check the release inventory against approval references. Exclude anything unresolved. Keep plans and purge off. |
| 3 | The owner appointed a replacement reviewer for local MP34B only. [Independent HOLD](MP34B_ACCEPTANCE.md) on MP34A. Obtain a qualified financial-integrity and recovery assessment of the three findings before deciding on corrections. After independent GO on a replacement, decide acceptance and checkpoint separately. | Preserve [both historical gaps](NEXT_PHASE_HANDOFF.md#owner-decisions-on-review-and-publication-16-december-2026) and all freezes. Verify actual migration history and the exact 0030 definition before any hosted operation. |
| 4 | Apply [branch protections](GIT_WORKFLOW.md#github-settings-for-one-owner). Require PR and Windows verification on main without bypass. Block deletion and force pushes on both branches. Verify production and preview builds disabled and no deploy hooks. Authorize exact develop-only publication separately when permitted. | Recheck remote tips, outgoing scope, guards, workflows, triggers and isolation immediately before publication. Verify exact push and PR CI, unchanged main and Worker versions afterwards. Leave PR #1 open. |
| 5 | Approve permanent preview origin and RP, operator, witnesses, testers, pre-host reviewer, recovery policy and free capacity. Review consumers of the Service Auth token and third app before authorizing any cleanup. | Reconcile all Access targets including version URLs, aliases and staff paths. Verify rollback targets. Resolve the earlier owner browser evidence on its approved target or obtain a new target decision. |
| 6 | Approve owner-only Access before exposure, DNS, TLS and routing separately for `auth-preview.fivemdepot.com` on `fivemdepot-preview` only (N1–2). | Verify full-host protection including OAuth callbacks. Prove owner access and denial for unauthenticated and authorized second-person tests, obsolete service access and alternate addresses. Keep staff Access validation, MFA and role checks. |
| 7 | Decide on the two exact POST endpoints below individually (H-4). Approve no other public path. | Verify scope and provider authentication on the protected revision before sending events. Keep ingress closed if exact isolation cannot be demonstrated. |
| 8 | Approve protected preview backup, independent register, isolated recovery rehearsal and accepted migrations separately after cost and custody review. | Pin the dev target, verify actual history and [MP32A conditions](COMMERCE_CANDIDATE.md#mp32a-single-implementation-contract). Stop on unexpected 0029 history. No v7 merge. Verify bookmark, independent export, register continuity and rollback in isolation. Require approved exact pending files, empty replay, integrity and foreign keys. Rehearse closure, identity and purge checks, complete reconciliation, case isolation and independently verified reopening under the replacement runbook. Keep traffic closed on gaps. |
| 9 | Configure isolated Google Testing then Discord clients (N5–6), Managed Turnstile and Resend domain (N7–8), approved testers only. Enter N4 secrets directly in preview after approval. | Verify exact HTTPS callbacks, S256, issuer and subject, H-5, no automatic links, Turnstile hostname, action and replay, mail authentication, tracking off, suppression and recovery reserve. Keep failing providers disabled. |
| 10 | Approve isolated preview variables, secret-version effects, preview deployment and identity activation separately. | Review the exact preview configuration (N2–3), deploy only the authorized preview revision, enable HOSTED_IDENTITY last, repeat denial tests. Confirm H-1 to H-3 hosted with owner evidence. No production binding. |
| 11 | Use the owner-only procedure below. Publish approved legal versions before signup, verify identity, invite, enroll two independent physical passkeys with a witness, then bootstrap once. Secure ten offline codes. | Check redacted audit and rerun refusal. Witness verifies user verification, independent custody, at most one synced credential, restricted recovery and replacement (N11). Require an approved all-owners-loss procedure. |
| 12 | Approve OQ19 only after cost confirmation. Create a private FiveM test store with Cfx.re and licensed test packages. Enter separate preview TEBEX_SECRET_KEY and TEBEX_WEBHOOK_SECRET. Approve commerce and scheduling separately. | Verify TEBEX_STORE_IDENT, lookup TEBEX_PROJECT_ID and matching COMMERCE_DATA_EPOCH. No hosted mock. Enable COMMERCE_ENABLED last for protected tests. Validate the endpoint before checkout. Verify one approved preview Cron, hourly or less often, for sync, reconciliation and mail. Identity cleanup stays count-only. |
| 13 | Authorize test transactions only. Use a private store, controlled account and licensed test asset. Obtain an approved provider-supported method to prove withdrawal separately. | Verify complete inventory, changes, identities, repeats, refunds, disputes, notices, audit, actual Cfx.re delivery and withdrawal, protected recovery and rollback. [Tebex test guidance](https://docs.tebex.io/creators/tebex-control-panel/how-to-create-packages/how-to-test-a-package) rules out revoking FiveM test or manual grants. Manual payments omit webhooks. No live purchase, subscription or coupon is authorized. |
| 14 | Obtain independent Phase 4J and commercial acceptance on the exact hosted revision, qualified database recovery, financial-integrity, legal and production security reviews, rights sign-off, parity decisions and written release authority. Only the owner can release. | Record hosted identity, recovery, staff, mobile and keyboard results, costs, rollback of code, assets and D1, and production configuration review including origin and epoch. Leave commercial release closed until every gate passes. |

**Ingress for step 7.** Use the exact HTTPS preview host above, no wildcard, OAuth exception, redirect or broader public prefix. Prove sibling paths, descendants, alternate hosts and other methods remain unavailable to providers. Review [Cloudflare path precedence](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/). Path selection alone does not enforce the method. Preserve raw request bytes and the Worker's 64 KiB limit on each endpoint.

- `POST /api/v2/webhooks/resend` requires [Resend verification](https://resend.com/docs/dashboard/webhooks/verify-webhooks-requests) with svix-id, svix-timestamp and svix-signature, the endpoint secret and the Worker's 300-second freshness check. Verify signed delivery correlation and idempotency for email.sent, email.delivered, email.delivery_delayed, email.bounced, email.failed, email.suppressed and email.complained.
- `POST /api/v2/webhooks/tebex` requires the [Tebex source and signature checks](https://docs.tebex.io/developers/webhooks/overview) including validation. Require the trusted source address 18.209.80.3 or 54.87.231.232 and X-Signature matching HMAC-SHA256 of the raw body's hexadecimal SHA-256 digest. Confirm validation.webhook returns HTTP 200 with the matching JSON id. Subscribe to payment.completed, payment.declined, payment.refunded, payment.dispute.opened, payment.dispute.won, payment.dispute.lost and payment.dispute.closed. Verify retries, event identity, atomic processing and [transaction lookups](https://docs.tebex.io/developers/checkout-api/endpoints).

**First owner and legal text.** Dry run by default. `--apply` needs a person at a terminal who types the user ID or version again.
The database is fixed in the script, production cannot be chosen, and the database allows one first owner ever.

1. `node scripts/owner-provision.mjs publish terms <version> <file> <effective, ISO UTC> <approval reference>`, then the same for
   `privacy`, `refunds` and `contact`. Use approved plain text files only: `# ` and `## ` start a heading, `- ` a list item, an empty line
   a paragraph. The site shows exactly this text with its version and date. Registration stays closed until Terms and Privacy are in
   force, and checkout until all four are. A published text cannot be changed or deleted, only followed by a new version.
2. Register and confirm your email on the preview. Read your user ID from D1.
3. `node scripts/owner-provision.mjs invite <user ID>`
4. Sign in, open `/staff` behind Access, enrol two passkeys and store the ten recovery codes offline.
5. `node scripts/owner-provision.mjs bootstrap <user ID>`. Run it a second time: it must be refused.
6. Sign in as staff and read the audit rows.

**Only a real Tebex test store can show**

- that the Headless login (public token as user name, private key as password) and the FiveM sign-in work as documented
- that `custom.order_ref` comes back in the webhook, and what quantities above one mean (blocked today)
- the real price, tax, coupon and currency fields, and the order and repetition of events
- FiveM escrow delivery to the buyer's Cfx.re account. Tebex does it; this site only shows the order
- a refund, a dispute and a payment lookup with the project ID

**Roll back.** Set `COMMERCE_ENABLED` to anything else to close the shop: all its routes answer 503 and the store pages return to
the catalogue preview. Remove `HOSTED_IDENTITY` to close sign-in. For code, roll back to the previous version. For data follow the
[commerce runbook](PHASE5_COMMERCE_RUNBOOK.md#4-order--entitlement-recovery): a new data epoch released to all traffic first, then close, compare with Tebex and the decision register, and settle what differs.
The recovery tool works on the local database only. A hosted restore needs its own approved procedure before commerce opens.

## Earlier setup notes

> Phase 4 update, 14 December 2026. Only the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) is due now for identity readiness. The [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) supersedes older identity setup steps. No registration authorized.

Agents cannot do these. They need your accounts, credentials, money or legal judgement. Each item
says **why** and **when** (the phase it blocks). Tick them in [TASK_TRACKER](TASK_TRACKER.md).

> Never paste secret values into chat, issues, commits or docs. Put them directly into
> `wrangler secret put <NAME>` (or the Cloudflare dashboard → Worker → Settings → Variables and
> Secrets), or into a local `.dev.vars` file (git-ignored).

## A. Urgent (Phase 1, do now)

1. **Close historical MariaDB exposure.** One matching password was confirmed. Document retirement or obtain approval to rotate any surviving grants and every reuse. *(SECURITY_AUDIT C1)*
2. **Check historical imports.** Confirm absence, retirement or approved disabling of the seeded PHP administrator and invalidation of affected sessions. *(C2)*
3. **Reconcile the deployed version with the confirmed Cloudflare settings.** The owner
   reports automatic production builds disabled. Confirm non-production filters and other triggers in section L.
   Follow section J to verify the actual revision, build root, logs and asset directory
   for the live deployment. Keep any evidence redacted. *(C5)*
4. **Protect `main` on GitHub.** Require a pull request and review, block force pushes and deletion,
   and require the successful Windows verification check. Use owner review with zero mandatory peer
   approvals while working solo. Verify effective rules. On 2026-12-13 GitHub reported
   no protection on `main`. Secret scanning and push protection were enabled. Keep both enabled.
5. **Decide what the live site shows** until the new backend exists: leave it, or show a maintenance
   / "store reopening" notice. *(Decision D8)*
6. **Catalogue rights review.** For each of the 24 products, record whether you created it or hold
   written redistribution rights (author, licence, proof). Unpublish anything you cannot prove,
   especially NoPixel-derived packs, film-character/brand items, debadged vehicle packs, large
   clothing packs and "open source" scripts sold for money. *(C4, D5)*
7. **Legal check on payments.** Read the Cfx.re PLA (fivem.net/terms) and Tebex's terms. Decide
   whether Lemon Squeezy is retired completely or kept only for non-FiveM services. Consider a
   lawyer. *(C3, D3)*

## B. Information the agent needs (Phase 1–3)

8. **Record historical custody or retirement.** Use provider records for any old PHP installation, MariaDB grants and backups. No export, restore or customer import is needed for the isolated storefront. *(D7)*
9. **Were there real customers?** Real paid orders, subscriptions or registered users we must
   carry over (Lemon Squeezy live mode was never configured, but earlier manual bKash/bank
   payments may exist).
10. **Confirm the public business identity** (legal name, address, support email) that may appear on
    the site and legal pages, now and after the move to Kwelq. *(D9, M7)*
11. **Approve the plan:** MASTER_PLAN decisions D1–D9.

## C. Cloudflare (Phase 2–6)

12. ✅ (2026-12-13) Wrangler OAuth login works on the owner's machine; one account, zone
    `fivemdepot.com` on Cloudflare nameservers. Remote changes still need approval in the session.
12a. (Optional) Sign in the Cloudflare Claude Code plugin's MCP connector, if you want the agent to
    read dashboard-only settings (build settings, custom domains). Not needed for local work.
12b. `develop` is published for daily work. Keep non-production builds off in Cloudflare.
    Apply GitHub protection following [GIT_WORKFLOW](GIT_WORKFLOW.md#owner-dashboard-steps).
13. **Review the Workers plan** before Phase 4. Measure CPU for password hashing and rendering.
    Verify current pricing and obtain written approval before activating paid features. *(D2)*
14. Development D1 is provisioned for the isolated preview (section L). Defer production D1 to a separately approved cutover.
    - R2 buckets (Phase 6): `fivemdepot-private`, `fivemdepot-public`, optional `fivemdepot-backups`;
      recommended preview copies `fivemdepot-private-dev`, `fivemdepot-public-dev`. All private,
      r2.dev public access off.
    - (optional) Turnstile site + secret key (free)
14b. **Enable R2** (only when Phase 6 starts; not needed now). Dashboard → **Storage & databases →
    R2 object storage** → **Get started / Purchase R2**. The dashboard may ask for a payment method
    even though usage within the free allowance is not charged. If it asks for a payment method or a
    subscription, decide first (decision D2 / AGENTS.md §2.5); the agent will not do this step.
    Then tell the agent, and it can create the buckets with your approval. Do **not** enable public
    access (r2.dev or custom domain) on the private bucket.
15. Set Worker secrets (per environment), when the matching phase arrives. Full table:
    [ENVIRONMENT_VARIABLES](ENVIRONMENT_VARIABLES.md). Secrets: `SESSION_SECRET`,
    `TEBEX_PUBLIC_TOKEN`, `TEBEX_PRIVATE_KEY`, `TEBEX_WEBHOOK_SECRET`, `GOOGLE_CLIENT_SECRET`,
    `DISCORD_CLIENT_SECRET`, `EMAIL_API_KEY`, `TURNSTILE_SECRET_KEY`. Public IDs
    (`GOOGLE_CLIENT_ID`, `DISCORD_CLIENT_ID`, `TURNSTILE_SITE_KEY`) can be plain vars. Command (PowerShell
    or CMD): `npx wrangler secret put NAME --env preview`, then paste the value at the prompt, never
    into chat.
15a. **URGENT** Verify the last deployed artifact and contain unauthorized media (section J).
    Previously recorded commands for main were `npm ci && npm run build` and `npx wrangler deploy`.
    Do not rerun a production build to test this.
15b. Protected preview activated. See section L for Access and test evidence.
15c. **Verify Cloudflare Access and alternate hosts.** Record the intended protected hosts and
    paths, effective policies, exceptions and whether workers.dev or version URLs are enabled.
    Check both admin URL forms, privileged APIs and each preview host with signed-out and
    authorized sessions. Keep sensitive data off previews until verified. Share redacted results only.
15d. Before opening writes, rehearse rollback outside production with a compatible, rights-cleared
    build, a database restore and reconciliation of newer writes. Record recovery time and data loss.

## D. Tebex (Phase 5)

Steps 16–19 belong to frozen custom commerce. For the N3X catalogue use only the [storefront checklist](STOREFRONT_LAUNCH.md).

16. Log in to the Tebex creator panel for **n3x.tebex.io** and confirm:
    - The store is a FiveM store and is linked to your Cfx.re account (asset escrow/Keymaster if you
      use it).
    - Packages exist (or will be created) for each rights-cleared product, and note their package IDs.
17. Get the **Headless API public token** and the **private key** (Tebex panel → Integrations/API
    keys, per Tebex docs). Store them only as Worker secrets.
18. Create a **webhook endpoint** (Tebex panel → Developers → Webhooks) pointing to the preview URL
    the agent gives you. Copy the webhook secret into the Worker secret. Tebex validates the
    endpoint before it sends events.
19. Decide subscriptions: keep Starter/Pro/Advanced as Tebex recurring packages, change them, or
    drop them. *(D4)*
20. Optional: apply for the **Cfx Marketplace** (approved Tebex partners only; Cfx Team review).

## E. Sign-in providers (Phase 4)

Refer to [Phase 4 prerequisites](PHASE4_PREREQUISITES.md) before any provider action. No account or secret changes are authorized now.

21. **Google Cloud Console** → OAuth client (Web): add redirect URIs for preview and production
    (`https://<host>/auth/google/callback`). Set the secrets.
22. **Discord Developer Portal** → your application → OAuth2: add the same style of redirects. Set
    the secrets.
23. Rotate the old Google/Discord client secrets, since they were stored on the old server.

## F. Email (Phase 4)

24. Choose a transactional email provider (decision D6), create the account, verify the sending
    domain (adds DNS records in Cloudflare), and set `EMAIL_API_KEY`.
25. Decide the sender (e.g. `noreply@fivemdepot.com`) and the support inbox.

## G. Lemon Squeezy (Phase 5, wind-down)

26. If retiring: disable the webhook, archive the products, and keep the account for records
    (tax/receipts). Rotate or revoke the API key that was on the old server.

## H. Before go-live (Phase 10)

27. Approve the production deployment and the cutover window.
28. Add Google Search Console for fivemdepot.com and submit `/sitemap.xml`.
29. Review the legal pages (terms, privacy, refunds) for the Tebex model and your jurisdiction.
30. Confirm the spend/billing alerts in Cloudflare (and Tebex payouts).

## I. Credential containment checklist (owner only)

Record only completion dates, affected systems and evidence of revocation. Never send values
or unredacted screenshots. Removing the seed affects future SQL imports only.

- [ ] Inventory historical MariaDB/Plesk installations and any surviving copies and any reused passwords. Rotate affected
  DB credentials and all reuse, update dependent services, revoke old access and review activity.
  Include any still-valid connection details in historical deployment guides.
- [ ] Disable imported seed administrators, revoke sessions, review role changes, orders, exports
  and download destinations. Bootstrap a verified administrator privately and enable MFA.
- [ ] Review historical Google Maps browser key ownership, allowed sites, API restrictions,
  quotas and usage. Restrict or replace affected keys, revoke stale keys and check billing.
- [ ] Inventory old Google/Discord client secrets, SMTP, FTP, payment API keys and webhook
  secrets. Revoke retired access or rotate active credentials at the provider. Coordinate
  webhook changes with delivery checks. These are review targets, not confirmed leaks.
- [ ] Separate environments. Use Worker secrets and ignored test-only local files. Review
  Cloudflare build tokens, GitHub access and logs for unexpected use. Keep GitHub scanning on.
- [ ] Confirm new access works, old access is revoked and logs are clean. Review historical
  copies and public media separately. History rewrite requires a separate decision.

## J. Contain current exposure first

**13 December 2026 at 08:00 UTC.** The owner restored full Worker coverage. [The anonymous retest passed](SECURITY_AUDIT.md#production-access-recheck) on all 30 samples. Preserve full coverage and the shared owner policy. Do not repeat the historic remediation below. Check the saved destination using the section L verifier. Retain separate authenticated media removal and build verification.

Production remains on hold. The two sampled objects are listed in
[HOSTED_VERIFICATION_REPORT](HOSTED_VERIFICATION_REPORT.md). Both the custom domain and the
default Worker hostname served them. Treat every path under `/images/products/` and
`/images/articles/` as held back pending per-file provenance review.

1. **Owner, urgent.** In Cloudflare → Workers & Pages → `fivemdepot` → Access, review existing
   applications and scopes. Preserve existing protection. For immediate full containment
   during maintenance, choose **Protect this Worker behind Access → All traffic** with
   an allow policy restricted to the owner's verified identity, a short session and no
   bypass. Apply only if an approved free setup is available and a full-site sign-in wall
   is acceptable. It affects customers and monitors too. Keep an authenticated admin
   session open to test. Never weaken an existing stricter rule.
2. To keep the public storefront reachable, protect the affected paths instead. In
   Zero Trust → Access controls → Applications → Add an application → Self-hosted, use
   the exact apex and each enabled alternate hostname with paths `images/products/*` and
   `images/articles/*`. Restrict to approved reviewers. Cover `admin`, `admin/*` and
   `admin.html` separately and restrict future privileged APIs. Do not assume an apex
   rule covers workers.dev. If an alternate hostname cannot be protected by path, restrict
   the entire alternate hostname or use the full containment option above. Check more
   specific applications and remove conflicting bypasses only under explicit authorization.
3. In the Worker → Settings → Domains & Routes, inventory custom domains, routes, workers.dev
   and Version URLs. Preserve the observed Access challenge on version URLs. If the default
   hostname is unnecessary, the owner can disable that route separately after reviewing
   dependencies and aligning the production Wrangler setting in a future approved change.
   Do not disable Cloudflare Access or change DNS.
4. Verify Workers & Pages → `fivemdepot` → Settings → Build. Confirm repo, root, production
   branch `main`, other branch builds off, build `npm ci && npm run build`, deploy
   `npx wrangler deploy`. Review the **last successful build** for its commit, output,
   path overrides and verification log. Current settings do not rebuild old assets.
   Do not trigger a rebuild while the release hold is active.
5. After containment or approved removal, use the zone's Caching → Configuration →
   Purge Cache → Custom Purge → URL for the affected URLs and relevant cache-key variants.
   A zone purge is insufficient evidence for workers.dev. Retest each hostname separately
   from a signed-out browser and an allowed session. A protected request should challenge
   or deny anonymously. After removal, even an authorized request must return 404.
   Verify the exact files and inspect cache and Access logs. A directory 404 proves little.
6. There are also 93 tracked files in these two directories. Review ownership and
   repository distribution urgently. Site controls do not withdraw public Git copies.
   Obtain approval before any repository visibility change, asset removal or historical
   cleanup. No such change was made here.

See [Worker Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/),
[workers.dev](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)
and [single-file purge](https://developers.cloudflare.com/cache/how-to/purge-cache/purge-by-single-file/).

## K. Rotation worksheet for the owner

Use with section I. No rotation or revocation has been authorized. Record only the provider,
affected system, remediation date and result. Never paste values or password-bearing diffs.

| Evidence | Owner procedure | Closure test |
|---|---|---|
| Historical MariaDB password in `config.php`, including `3936662:13` and `7ae985e:23` | Identify active and retired hosts. In [Plesk](https://docs.plesk.com/en/customer-documentation/databases/managing-database-user-accounts/) → Websites & Domains → Databases → User Management, replace affected user credentials or retire the user. Update legitimate dependents through private configuration, rotate every reuse and end old DB sessions. | Confirm required app access, old grants revoked, stale connections closed and audit logs reviewed. |
| Imported default administrator from historical `database.sql:290–295` | Check every legacy installation and restored copy in the private admin panel or phpMyAdmin. Identify the seed by its original ID and review every ADMIN, including unexpected promotions. Establish a verified recovery administrator first. Disable the seed, reset affected credentials, revoke persistent tokens and invalidate server-side PHP sessions for the affected installation. Use hosting support if sessions cannot be scoped safely. | Confirm stale cookies fail, the seed cannot sign in, legitimate administrators retain access, and role, order, export and download changes are reconciled. Never test a disclosed password on a live site. |
| Two distinct browser-key candidates in `cdadfe1:index.html:1` and the legacy webcard bundle | Google Cloud Console → Maps Platform → Credentials. Check ownership, metrics, API limits and allowed website referrers. Restrict, replace or retire affected keys after reviewing usage. [Google guidance](https://developers.google.com/maps/api-security-best-practices) | Confirm only intended sites and APIs work, review usage and billing, and revoke the previous key if replaced. |
| Deployment notes `26a2fce:PLESK-DEPLOY.md:62–64` and old hosting configuration | Privately inventory FTP, hosting and application secrets. Use Plesk → FTP Access and the host's security console to rotate affected credentials and end old sessions. Invalidate old application signing sessions if the signing key was exposed. | Confirm retired identities and sessions are unusable, legitimate deployments work and no obsolete keys remain. |
| Other historical integrations, exposure unconfirmed | Review Google Auth Platform → Clients, Discord Developer Portal → Applications → OAuth2, mail provider SMTP/app passwords and Lemon Squeezy → Settings → API and Webhooks. Rotate affected active secrets at their source and revoke unused credentials and grants. Coordinate webhook changes with reconciliation. | Check callbacks and provider logs without live charges. Revoke old grants and sessions, then verify retired access is disabled. No evidence requires rotating an unprovisioned Tebex secret. |

Review GitHub Security → Secret scanning alerts and the Workers Builds token permissions.
A clean alert list cannot establish revocation. Keep provider recovery codes outside the repository.

## L. Isolated catalogue preview

[Initial provisioning](PREVIEW_SETUP_REPORT.md) is complete. No recreation, migration or reimport. The refreshed account API confirmed **FiveMDepot Owner Access** on both Workers for All traffic. The [protected preview](https://fivemdepot-preview.taneon88.workers.dev/) is active. See [production recovery](#j-contain-current-exposure-first). Do not modify this shared policy.

1. The preview application displays six hours and production displays 24 hours. The owner confirmed and approved the saved 15-minute policy override. Leave both applications and the shared policy unchanged.
2. Check Zero Trust → Access controls → Applications for matching hostnames, wildcard and path entries, including any public exception, and note One Client authentication settings. The third application is attached to preview deployments of the named preview. Do not delete or edit it. Keep version URLs disabled.
3. Share only redacted evidence. Never share passwords, OTPs, IDs, login links, cookies or JWTs. Keep screenshots out of Git. [Security report](PREVIEW_SECURITY_REPORT.md) lists acceptance criteria. The protected endpoint passed all 34 anonymous checks. Follow [deployment guide §4](DEPLOYMENT_GUIDE.md#4-isolated-verification) and the [browser checklist](PREVIEW_BROWSER_TEST_REPORT.md). The owner signs in personally after signed-out checks pass.
4. Separately inspect `fivemdepot` → Settings → Builds. Keep automatic production builds disabled. Check the adjacent Previews Base tab for non-production branch controls and commands affecting `develop`. Report settings without hook URLs or secrets. The [4C recheck](PHASE4C_INDEPENDENT_REVIEW.md#develop-publication-gate) resolved a conflicting dashboard switch with fresh Worker build configuration and trigger lists for both Workers. Repeat those reads before relying on a changed configuration.

### Hosted QA authentication

**Owner access.** The owner confirmed successful sign-in using regular Chrome. The temporary automated Chrome session failed at verification. Use the existing human session only for owner-operated checks. The QA runner uses a separate machine identity. [Cloudflare coding-agent guide](https://developers.cloudflare.com/cloudflare-one/access-controls/authenticate-agents/)

**One-Time PIN.** Use the existing method if offered. [Cloudflare OTP](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/) codes expire after ten minutes. OTP authenticates a human and can still require a browser challenge. If absent, enabling a new provider is an organization change. Before proposing it, check whether any other application accepts every identity provider. Do not expand production login methods. With explicit approval only, Zero Trust → Integrations → Identity providers → Add new identity provider → One-time PIN, then select it for the preview application only if safely isolatable. Keep the single exact owner email Allow and its approved override. Never grant access based only on the login method.

**Approved one-hour automated QA run.** The owner approved provisioning, hosted testing and cleanup. The standing workflow uses a fresh credential per approved run. Automatic renewal and permanent management access are outside this approval.

| Setting | Value |
|---|---|
| Service token | `FiveMDepot-Preview-QA`, duration `1h`, empty tags |
| Dedicated policy | `FiveMDepot Preview QA`, Service Auth (API decision `non_identity`) |
| Include | Exactly one `service_token` rule with `token_id` equal to the created token's resource ID |
| Attachment | Existing application with the single `worker` destination for `fivemdepot-preview`. Preserve the Owner Access attachment, its settings and all other application fields. |
| Approved origin | `https://fivemdepot-preview.taneon88.workers.dev` |
| Management permissions | Single owning account, **Access: Service Tokens Write** and **Access: Apps and Policies Write**. Existing Wrangler credentials can resolve the Worker ID. The QA client receives only the service credential. |

1. Use the completed infrastructure evidence. Immediately before issuing the token, check the intended attachment and whether other effective rules could accept a new untagged token, including group references. Stop if isolation cannot be established. Never send the credential to production to test its scope.
2. Acquire the management credential from the local Windows credential vault in the provisioning process. Capture the create response in memory, verify its expiry, and pass only the service pair to the QA process through private stdin. Keep both credentials out of command lines, persistent environment variables, repository files, API dumps, browser profiles and test artifacts.
3. Create the dedicated policy and attach it only to the matched preview application. Verify its sole attachment and the existing human Allow. Check signed-out denial and authorized preview health/version before the matrix.
4. Run `node scripts/qa-preview.mjs <expected-version-uuid>` with a secret manager supplying the JSON fields `client_id` and `client_secret` on private stdin. The HTTP client sends the two Cloudflare Access headers to the exact HTTPS origin on fixed test paths and inspects each redirect without following it. Browser and performance runs must keep service headers in a host-checked transport outside page JavaScript. Use isolated sessions, validate each hop, discard Access cookies, block third-party requests and disable traces. Stop on any interactive challenge.
5. On success or failure, revoke the dedicated credential, detach and delete the dedicated policy, and verify signed-out enforcement and the original attachment. Remove the local provisioning credential and revoke its management API token after cleanup. Future runs use a new one-hour token.

[Cloudflare agent workflow](https://developers.cloudflare.com/cloudflare-one/access-controls/authenticate-agents/) · [Service token lifecycle](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) · [Access policy API](https://developers.cloudflare.com/api/zero-trust/access/policies/methods/create/)

#### Dashboard fallback for preview QA

Use this procedure when Access API authorization is unavailable. The owner controls creation and cleanup in the Dashboard. Finish the run and remove the grant in the same session, including after a failed test.

1. In the Worker-owning account, open **Zero Trust → Access controls → Applications**. Identify the existing **All traffic** application for the Worker named `fivemdepot-preview`. Confirm its only attachment is **FiveMDepot Owner Access**. Check that no other application or enrollment rule would accept any valid service token. Stop if the target is ambiguous or a broader rule could accept the new credential.
2. Go to **Access controls → Service credentials → Service Tokens → Create Service Token**. Enter `FiveMDepot-Preview-QA`. Set **Service Token Duration** to one hour, leave tags empty and select **Generate token**. If one hour is unavailable, stop before generation. Check the expiry.
3. In Windows **Credential Manager → Windows Credentials → Add a generic credential**, set the address to `FiveMDepot-Preview-QA`, username to the generated Client ID and password to the one-time Client Secret. Store it separately from the management credential. Keep values out of chat, screenshots and shell commands.
4. Return to **Access controls → Applications**. Edit the matched preview application. Under **Policies**, choose **Create new policy**, name it `FiveMDepot Preview QA` and set **Action → Service Auth**. Add a single **Include → Service Token → FiveMDepot-Preview-QA** rule. Save the policy. If shown as a separate selection, choose **Select existing policies** and add the new policy alongside **FiveMDepot Owner Access**. Save the application.
5. Verify the QA policy appears on exactly one application. Confirm production has only its original owner rule. Keep the separate version-URL application untouched. Record only redacted results, then run the [hosted checks](PREVIEW_TEST_PLAN.md#resume-hosted-verification).
6. For cleanup, disable the QA token under **Service Tokens**, remove its policy attachment from the named preview application and save. Delete only **FiveMDepot Preview QA** under **Access controls → Policies**, then delete **FiveMDepot-Preview-QA** under **Service Tokens**. Remove the matching Windows generic credential. Confirm the named preview has only Owner Access, production matches its prior settings, and signed-out preview requests still reach Access.

[Cloudflare Service Auth](https://developers.cloudflare.com/cloudflare-one/access-controls/authenticate-agents/) · [Worker application scope](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) · [Token revocation](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/#revoke-service-tokens)

### Read-only API verification

Use [My Profile → API Tokens](https://dash.cloudflare.com/profile/api-tokens) → Create Token → Create Custom Token. Include only the account that owns this project. Set a short expiry. Select these [account permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/).

- **Workers CI → Read** for [build triggers](https://developers.cloudflare.com/api/builds/triggers/methods/list/) on both Workers.
- **Access: Apps and Policies → Read** for [account applications](https://developers.cloudflare.com/api/zero-trust/access/applications/methods/list/) and [reusable policies](https://developers.cloudflare.com/api/zero-trust/access/policies/methods/list/).

No edits, billing permissions, zone grants or token management are required for this account-level check. A zone-only inventory is a separate operation and does not cover the account's workers.dev service. Use existing Wrangler OAuth to map the known account and Worker tags. Avoid global Wrangler authentication variables, shell history, files, screenshots and chat for credentials. Revoke any token disclosed in chat and issue a replacement. Use an interactive masked Windows prompt in the verifier process. A variable set in another PowerShell window is not inherited by an already running agent.

1. Verify the user token with [GET /user/tokens/verify](https://developers.cloudflare.com/api/user/tokens/methods/verify/). Require active status. Send the credential only to the official HTTPS API and reject redirects.
2. For each Worker use its system tag as the external script ID. Inspect every page of triggers, connected repository, branch includes and excludes, disabled state and command type. Do not print commands, hook URLs or IDs. An HTTP 403, conflicting toggle or ambiguous command leaves publication on hold.
3. Enumerate all account apps, inspect each detail and match every policy by ID to its reusable definition or inline rules. Check public and wildcard destinations and path overrides before Worker rules. Require one verified owner Allow rule, the approved override, no bypass, Everyone, service token or alternate client sign-in. Verify the third app's actual type and destination. An empty inventory contradicting the dashboard leaves this gate open.
4. Keep the read-only credential separate from deployment. Continue using Wrangler OAuth only for the approved preview operation. Run the complete anonymous matrix before any owner login after a new deployment.

## M. Identity preparations

Read [Phase 4 prerequisites](PHASE4_PREREQUISITES.md) for the compute decision, local test plan, provider registration, session and admin controls. No implementation, billing, credential change, DNS edit or account import is approved by this checklist.

## N. Hosted authentication preview (Codex, protected preview only)

Nothing below is authorized by this list. Each step needs the owner in the session, each value stays in the provider console or a Worker secret, and only redacted outcomes are recorded. The code is default off and not wired: see the 14 section of the handoff. Intended host and RP ID: `auth-preview.fivemdepot.com` (preview only; production stays disabled and `fivemdepot.com` or `www` can never validate).

1. **DNS and TLS.** Custom domain for `auth-preview.fivemdepot.com` on the preview Worker only. Confirm the apex and `www` Worker routes are untouched.
2. **Cloudflare Access.** One self-hosted application covering the exact host, with path rules for `/staff*`, `/auth/staff*`, `/api/v2/admin*`, `/api/v2/staff*`, `/api/v2/auth/staff*`, `/admin*`, `/dashboard/admin*`, `/api/admin*` and `/api/v1*`, on every alias (workers.dev, version URLs, custom domain). One Allow policy for the single owner identity, no Everyone or service-token rule, 6 h session or shorter. Record the team domain (`<team>.cloudflareaccess.com`), the application AUD tag (64 hex) and the owner subject as non-secret vars `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ACCESS_OWNER_SUBJECT`. Verify denial from an unauthenticated browser, a second identity and a service token, and with the Worker's own `/api/v2/admin/session`. Access proves ingress only. Application MFA and RBAC still decide authority.
3. **Worker vars** (preview environment only, never top level): `HOSTED_IDENTITY=enabled` is the last value set. `ENVIRONMENT=preview`, `SITE_ORIGIN`, `RP_ID`, `TRUSTED_ORIGINS` (exactly the host), `OAUTH_CALLBACK_ORIGIN` (same origin), `EMAIL_PROVIDER=resend`, `EMAIL_FROM`, `TURNSTILE_SITE_KEY`, `GOOGLE_CLIENT_ID`, `DISCORD_CLIENT_ID`. Do not set `PURGE_MODE` to anything but `count-only`.
4. **Worker secrets** (preview only, six distinct random values of at least 32 characters, none reused from another environment): `SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY`, `EMAIL_API_KEY`, `RESEND_WEBHOOK_SECRET`. Use `wrangler secret put --env preview`. Never in files or chat.
5. **Google (Testing mode).** OAuth client type Web, scopes `openid email`, authorized redirect URI exactly `https://auth-preview.fivemdepot.com/auth/google/callback`, test users limited to the owner testers.
6. **Discord.** Confidential application, scopes `identify email`, redirect exactly `https://auth-preview.fivemdepot.com/auth/discord/callback`.
7. **Turnstile.** Managed widget for the exact host only. Thresholds come from the approved OD-15 table at wiring time. Nothing new is invented.
8. **Resend.** Domain `dev-mail.fivemdepot.com` with DKIM, SPF and DMARC, open and click tracking off, API key restricted to sending on that domain. Webhook endpoint to the preview host's webhook path (added at wiring) subscribed to sent, delivered, delivery_delayed, bounced, failed, suppressed and complained. Keep the free quota ceiling. No bulk sending.
9. **D1.** Back up `fivemdepot-dev`, then (separately approved) apply only the pending migrations, rehearse a restore, and verify that a restored database does not revive revoked sessions, spent proofs, cancelled or purged deletions, rotated passkeys or consumed recovery codes.
10. **Cron.** Add one Cron Trigger to the preview environment only after the reviewed wiring lands. First runs are count-only.
11. **Witnessed physical verification (owner acceptance, not automated).** Two separate physical authenticators (at most one synced), enrolled in front of an independent witness, then recovery code use and a replacement rehearsal. Record device class, date and witness only.

Stop after any step if a denial check fails.

