# Manual Setup: Actions Only the Owner Can Do

Agents cannot do these. They need your accounts, credentials, money or legal judgement. Each item
says **why** and **when** (the phase it blocks). Tick them in [TASK_TRACKER](TASK_TRACKER.md).

> Never paste secret values into chat, issues, commits or docs. Put them directly into
> `wrangler secret put <NAME>` (or the Cloudflare dashboard → Worker → Settings → Variables and
> Secrets), or into a local `.dev.vars` file (git-ignored).

## A. Urgent (Phase 1, do now)

1. **Rotate the database password(s).** Two DB passwords are readable in the public git history.
   Change them on the MariaDB server, and on any other account where the same password was reused
   (hosting panel, mailboxes, Cfx.re/Discord/Google). *(SECURITY_AUDIT C1)*
2. **Check the production admin account.** If `database.sql` was ever imported into production,
   make sure the seeded admin's password was changed, or disable that account. *(C2)*
3. **Check the Cloudflare deployment settings.** Cloudflare dashboard → Workers & Pages → the
   project serving fivemdepot.com → Settings → Builds:
   - Which repository and branch deploys to production (is it `main`?).
   - Whether non-production branches create preview deployments.
   - What build command and assets directory are configured.
   Tell the agent what you find (no secrets). *(C5)*
4. **Protect `main` on GitHub.** Require a pull request and review, block force pushes and deletion,
   and require Windows verification once CI has run. Use owner review with zero mandatory peer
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

8. **Does the old Plesk server and MariaDB still exist?** If yes, export the database
   (phpMyAdmin → Export → SQL) to a **private folder outside this repository**, and say where it is.
   If not, say so. We will start from the content seeds. *(D7)*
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
12b. The owner chose `develop` for daily work. Approve its creation from verified `main` and
    the feature PR to `develop` separately. Keep non-production deployments off. See
    [GIT_WORKFLOW](GIT_WORKFLOW.md).
13. **Review the Workers plan** before Phase 4. Measure CPU for password hashing and rendering.
    Verify current pricing and obtain written approval before activating paid features. *(D2)*
14. Local D1 is sufficient now. Defer remote dev D1 to the first data-backed preview and
    production D1 to cutover. Approve each separately before using your
    wrangler login (names confirmed 2026-12-13; commands in [CLOUDFLARE_SETUP](CLOUDFLARE_SETUP.md) §3–4):
    - D1 databases: `fivemdepot-dev` (preview/dev), `fivemdepot-db` (production). Wrangler login
      already works, so approving in the session is enough for the agent to run `wrangler d1 create`.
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
15a. **URGENT (found 2026-12-13): switch the Cloudflare build to the Worker application build.**
    The Phase 2 code is already on `main` and live, but the build still uses the old copy step, so
    production skips the allowlist build: `_headers`/`_redirects` are missing and the held-back
    `images/products/*` and `images/articles/*` are served (INFRASTRUCTURE_STATUS §3). Record the current
    build settings, domains and variable names privately. Verify the root and triggers. After
    approval set `npm ci && npm run build` and the owner-controlled deploy command `npx wrangler deploy`.
    Keep preview builds off. Follow [DEPLOYMENT_GUIDE](DEPLOYMENT_GUIDE.md) before any release.
15b. (Optional) Allow a preview Worker: run `! npx wrangler login`, then `npm run deploy:preview`.
    This creates the free `fivemdepot-preview` Worker on workers.dev for page-by-page checks (PLT-1).
15c. **Verify Cloudflare Access and alternate hosts.** Record the intended protected hosts and
    paths, effective policies, exceptions and whether workers.dev or version URLs are enabled.
    Check both admin URL forms, privileged APIs and each preview host with signed-out and
    authorized sessions. Keep sensitive data off previews until verified. Share redacted results only.
15d. Before opening writes, rehearse rollback outside production with a compatible, rights-cleared
    build, a database restore and reconciliation of newer writes. Record recovery time and data loss.

## D. Tebex (Phase 5)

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

- [ ] Inventory current and former MariaDB/Plesk hosts and any reused passwords. Rotate affected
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
