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
4. **Protect `main` on GitHub.** Settings → Branches → add a rule for `main`: require a pull request,
   block force pushes. Also Settings → Code security → enable **secret scanning** and **push
   protection**.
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

12. Confirm which Cloudflare account and zone own fivemdepot.com, and give the agent's tooling
    access as you see fit. **Wrangler login happens on your machine:** run `! npx wrangler login`
    in this session when asked.
13. **Approve the Workers Paid plan** (needed for CPU-heavy work such as password hashing and server
    rendering) before Phase 4. Confirm the current price on Cloudflare's pricing page. *(D2)*
14. Create resources when the agent asks, or approve the agent creating them with your
    wrangler login:
    - D1 databases: `fivemdepot-preview`, `fivemdepot-prod`
    - R2 buckets: `fivemdepot-files-preview`, `fivemdepot-files-prod` (private)
    - (optional) Turnstile site + secret key (free)
15. Set Worker secrets (per environment), when the matching phase arrives:
    `SESSION_SECRET`, `TEBEX_PUBLIC_TOKEN`, `TEBEX_PRIVATE_KEY`, `TEBEX_WEBHOOK_SECRET`,
    `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET`,
    `EMAIL_API_KEY`, `TURNSTILE_SECRET`.
15a. **Switch the Cloudflare build to the Worker application build** (Phase 2): record the current
    build settings, domains and variables, then set the build command `npm ci && npm run build` and
    the deploy command `npx wrangler deploy`, and keep preview builds off for now. Do this before,
    or together with, merging the Phase 2 PR. Full steps, verification and rollback:
    [DEPLOYMENT_MIGRATION](DEPLOYMENT_MIGRATION.md).
15b. (Optional) Allow a preview Worker: run `! npx wrangler login`, then `npm run deploy:preview`.
    This creates the free `fivemdepot-preview` Worker on workers.dev for page-by-page checks (PLT-1).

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
