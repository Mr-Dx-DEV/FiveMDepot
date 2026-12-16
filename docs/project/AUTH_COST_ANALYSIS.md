# Authentication compute and cost analysis (D2)

**Research and estimates · 14 December 2026.** No benchmark was run, no plan was changed and no
paid service was activated. All prices are USD and were read on the cited official pages on
14 December 2026; recheck them before any decision.

## 1. Confirmed platform facts

| Fact | Workers Free | Workers Paid | Source |
|---|---|---|---|
| Base price | USD 0 | USD 5 per month minimum per account | [Pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| Requests | 100,000 per day (Error 1027 above) | 10 million per month included, then USD 0.30 per million | [Limits](https://developers.cloudflare.com/workers/platform/limits/), Pricing |
| CPU time per invocation | **10 ms** | 30 s default, configurable to 5 min; 30 million CPU ms per month included, then USD 0.02 per million CPU ms | Limits, Pricing |
| Memory | 128 MB per isolate, including Wasm | same | Limits |
| What counts as CPU | Code execution only; waiting on `fetch`, D1 and other I/O does not count | same | Limits |
| D1 rows read | 5 million per day | 25 billion per month included | Pricing |
| D1 rows written | 100,000 per day | 50 million per month included | Pricing |
| D1 storage | 5 GB total, 500 MB per database | 5 GB included, USD 0.75 per GB-month, 10 GB per database | Pricing, [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) |
| D1 Time Travel | 7 days | 30 days | D1 limits |
| Cron Triggers | 5 per account | 1,000 | Limits |
| Turnstile | Free, 20 widgets, unlimited challenges | same | [Turnstile plans](https://developers.cloudflare.com/turnstile/plans/) |
| Cloudflare Email Service | Sends only to verified destination addresses | 3,000 per month included, then USD 0.35 per 1,000 | [Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/) |

Runtime cryptography:

- **Web Crypto PBKDF2:** supported for `deriveBits`. The current docs page does not mention an
  iteration cap, but workerd issue [#1346](https://github.com/cloudflare/workerd/issues/1346)
  ("100,000 iterations of PBKDF2 is insecure") is still **open**. A Cloudflare maintainer wrote that
  the limit became configurable in open-source workerd but "in the production environment the
  current limit will remain". No later official statement removes it. Treat the hosted cap as
  **100,000 iterations (Unverified on today's runtime; the benchmark must test it)**.
- **`node:crypto`:** "All node:crypto APIs are fully supported in Workers" except `argon2` and
  `argon2Sync`, DSA/DH key generation, `randomUUIDv7` and ed448/x448
  ([docs](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/)). `scrypt` is
  therefore supported by implication; any cost limit is **Unverified**.
- Node.js compatibility is enabled by default from compatibility date 2026-08-04; the project uses
  2026-12-08.

## 2. Password hashing feasibility

OWASP Password Storage guidance (values **Unverified**, read via secondary summaries; confirm on the
[cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)):
Argon2id with at least 19 MiB, 2 iterations, parallelism 1; otherwise scrypt with N=2^17, r=8, p=1;
PBKDF2-HMAC-SHA-256 with 600,000 iterations where FIPS is required. The cheat sheet also lists
equivalent scrypt settings that trade memory for parallelism (for example N=2^16 with p=2,
N=2^15 with p=3, N=2^14 with p=5); confirm that table before choosing.

| Algorithm | OWASP-grade on Workers? | Reason |
|---|---|---|
| Argon2id via `node:crypto` | **No** | Not supported in Workers (Confirmed) |
| Argon2id via a WebAssembly library | Possible on Paid | Needs a maintained, reviewed Wasm package; adds a dependency; 19 MiB fits the 128 MB isolate. Benchmark candidate only |
| scrypt N=2^17, r=8, p=1 via `node:crypto` | **No** | Needs about 128 MiB, the whole isolate memory |
| scrypt OWASP-equivalent at 16–32 MiB via `node:crypto` | **Yes on Paid, pending benchmark** | Native runtime implementation, no extra dependency, memory leaves headroom for concurrent requests in one isolate |
| PBKDF2-SHA-256 600,000 via Web Crypto | **No** (expected) | Production cap of 100,000 per issue #1346. Lowering to 100,000 would breach the rule not to reduce parameters |
| bcrypt cost ≥ 10 | Not needed | Only for legacy verify; avoided by the fresh-start or reset approach (D7) |
| Any of the above on **Workers Free** | **No** | Every OWASP-grade setting is expected to need well over 10 ms CPU per hash. This is an engineering expectation, to be confirmed by the benchmark |

**Conclusion:** secure password hashing is **not feasible on Workers Free** without weakening the
parameters, which the project forbids. It is expected to be feasible on Workers Paid with scrypt
through `node:crypto`, subject to the benchmark below.

## 3. Isolated benchmark procedure

Purpose: choose scrypt parameters and confirm the PBKDF2 cap with evidence. Requires owner
authorisation (Phase 4B). Local steps cost nothing; the hosted step needs separate approval and a
paid plan only if the owner has already approved D2.

### 3.1 Isolation rules

- Build the benchmark in a scratch directory **outside** the repository with its own
  `wrangler.jsonc` (Worker name `fivemdepot-hash-bench`, no D1, R2, KV or secrets, no routes,
  `workers_dev` off until a hosted run is approved). Nothing is added to `package.json`, the build
  allowlist or `wrangler.jsonc` of FiveMDepot.
- Synthetic inputs only: passwords generated from a fixed seed (lengths 12, 24, 64 and 128 characters,
  ASCII and mixed Unicode), fixed random salts. No real or legacy credentials.
- Stop on any billing or plan prompt.

### 3.2 Matrix

| ID | Algorithm and parameters | Runtime API | Eligible for production? |
|---|---|---|---|
| S1 | scrypt N=2^14, r=8, p=5 (≈16 MiB) | `node:crypto` | Yes, if OWASP table confirms equivalence |
| S2 | scrypt N=2^15, r=8, p=3 (≈32 MiB) | `node:crypto` | Yes, as S1 |
| S3 | scrypt N=2^16, r=8, p=2 (≈64 MiB) | `node:crypto` | Only if concurrency test passes |
| P1 | PBKDF2-HMAC-SHA-256, 600,000 | Web Crypto `deriveBits` | Yes, only if hosted accepts it |
| P2 | PBKDF2-HMAC-SHA-256, 600,000 | `node:crypto` `pbkdf2` | Yes, only if hosted accepts it |
| C1 | PBKDF2-HMAC-SHA-256, 100,000 | Web Crypto | **No** (control only) |
| A1 | Argon2id m=19 MiB, t=2, p=1 | Wasm library | Only if a library is separately approved |

### 3.3 Measurements

1. **Node.js baseline** (local): run each configuration 5 times to warm up and 50 times measured.
   Record `process.cpuUsage()` deltas (true CPU), median, p95, max and errors. This bounds what a
   native implementation costs on the owner's machine.
2. **Local workerd** (`wrangler dev`, no remote bindings): one endpoint per configuration plus a no-op
   endpoint. Send 50 serial requests per configuration from a local client and record wall time;
   subtract the no-op median. Workers timers do not advance during synchronous execution
   (**Unverified**: confirm on the Cloudflare timers or security-model page), so in-Worker
   `performance.now()` must not be used for timing. Also record whether P1 or P2 throw an
   iteration-limit error locally. **A local success does not prove hosted acceptance**, because
   open-source workerd removed the default cap while production kept it.
3. **Concurrency and memory** (local): 4 and 8 parallel requests for S2 and S3. Record failures,
   memory errors and latency.
4. **Hosted** (only after explicit approval): deploy the isolated benchmark Worker, run 50 requests
   per eligible configuration, then read per-invocation CPU time from Workers Logs or the dashboard
   Metrics → CPU time percentiles. Record whether P1 and P2 are rejected. Delete the benchmark Worker
   afterwards and record the deletion.

### 3.4 Acceptance and record

- Choose the strongest eligible configuration whose hosted **p95 CPU** fits the owner-approved
  budget (proposal: at most 500 ms per hash) with zero errors at 4 concurrent requests.
- Record algorithm, parameters, sample counts, median, p95, max, errors, runtime versions and the
  distinction between local wall time and hosted CPU in a new `PHASE4_HASH_BENCHMARK.md`.
- Store `params_version` with each hash so parameters can be raised later and rehashed on login.

## 4. Option comparison

| Option | Passwords | Monthly cost at launch | Security | Main limits |
|---|---|---|---|---|
| **A. Workers Free, OAuth-first + magic link** | No | USD 0 | Good: no password database to crack; depends on Google, Discord and mailbox security | 10 ms CPU (OAuth ID token checks expected to fit, unmeasured); 100,000 requests per day; Cloudflare Email only to verified addresses, so a third-party email provider is required; 7-day Time Travel |
| **B. Workers Paid, full design** | Yes, scrypt | USD 5 + email | Best fit for the requirements | Small fixed cost; must watch CPU overage |
| **C. External managed identity** | Yes | USD 0–25 at low volume, up to about USD 1,025 at 100,000 users on Clerk Pro | Strong vendor controls | Lock-in, identity outside D1, per-user pricing, admin MFA needs paid tiers on Clerk |
| **D. Hybrid: A now, B later** | Later | USD 0 now | Good | Two rollouts; password code built and tested but disabled until D2 |

**Recommendation: option B (Workers Paid) before any password feature or customer email via
Cloudflare.** It is the safest cost-effective option: USD 5 per month covers the expected load up to
roughly 10,000 MAU, unlocks OWASP-grade hashing, 30-day Time Travel and Cloudflare Email Service as a
fallback. If the owner does not approve Paid yet, use option D: build everything, enable OAuth and
magic links on Free, and keep passwords disabled until D2. **No paid activation is authorised by this
document.**

## 5. Cost estimates

### 5.1 Assumptions (all Unverified estimates)

| Assumption | Value |
|---|---|
| Worker invocations per MAU per month (SSR pages and API; static files do not invoke the Worker) | 300 |
| Average CPU per ordinary invocation | 5 ms |
| Password hash operations per MAU per month | 2 |
| CPU per password hash | 250 ms (placeholder until the benchmark) |
| D1 rows read per invocation / rows written per invocation | 20 / 0.1 |
| Identity storage per user (user, sessions, events) | about 5 KB |
| Transactional emails per MAU per month | 1.5 |
| MRU equals MAU for Clerk | worst case |

### 5.2 Workers Paid (option B)

| MAU | Invocations / month | CPU ms / month | Request overage | CPU overage | Workers total |
|---:|---:|---:|---:|---:|---:|
| 100 | 30,000 | 0.2 M | 0 | 0 | **USD 5.00** |
| 1,000 | 300,000 | 2 M | 0 | 0 | **USD 5.00** |
| 10,000 | 3 M | 20 M | 0 | 0 | **USD 5.00** |
| 50,000 | 15 M | 100 M | 5 M × 0.30 = 1.50 | 70 M × 0.02 = 1.40 | **USD 7.90** |
| 100,000 | 30 M | 200 M | 20 M × 0.30 = 6.00 | 170 M × 0.02 = 3.40 | **USD 14.40** |

D1 stays inside the Paid inclusions at every row (100,000 MAU: about 600 M rows read, 3 M rows
written, 0.5 GB stored).

### 5.3 Email

| MAU | Emails / month | Resend | Cloudflare Email Service (Paid) |
|---:|---:|---:|---:|
| 100 | 150 | 0 (Free: 3,000 per month, 100 per day) | 0 |
| 1,000 | 1,500 | 0 (watch the 100-per-day cap) | 0 |
| 10,000 | 15,000 | 20 (Pro, 50,000) | 12,000 × 0.35 / 1,000 = 4.20 |
| 50,000 | 75,000 | 35 (Pro, 100,000) | 25.20 |
| 100,000 | 150,000 | 35 + 50,000 × 0.90 / 1,000 = 80 (a larger plan may be cheaper; Unverified) | 51.45 |

### 5.4 Totals

| MAU | **B: Workers Paid + Resend** | B with Cloudflare Email | A: Free, OAuth-first + Resend | Clerk Pro (auth only) | Supabase (auth only) |
|---:|---:|---:|---:|---:|---:|
| 100 | **5** | 5 | 0 | 25 | 0 Free or 25 Pro |
| 1,000 | **5** | 5 | 0 | 25 | 0 or 25 |
| 10,000 | **25** | 9.20 | 20, near the 100,000 requests per day limit | 25 | 0 or 25 |
| 50,000 | **42.90** | 33.10 | Not viable (requests and D1 reads exceed Free) | 25 | 25 |
| 100,000 | **94.40** | 65.85 | Not viable | 25 + 50,000 × 0.02 = 1,025 | 25 (100,000 MAU included) |

Managed options exclude the Worker that still serves the site and the email provider Supabase needs
for production (custom SMTP is required; its built-in mailer sends 2 messages per hour,
[Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp)). Supabase Free pauses projects after
a week of inactivity, so production use means Pro. Firebase's price above 50,000 MAU and its
treatment of Discord were not verified.

Free-plan break point for option A under these assumptions: about 100,000 requests per day ÷ 10
invocations per MAU per day ≈ **10,000 MAU on an average day, fewer on peak days**.

## 6. Cost controls

- Spend alerts and the account billing page are owner actions (MANUAL_SETUP H30).
- Limits before hashing protect CPU from abusive login traffic.
- `last_seen_at` writes throttled to once per 5 minutes per session.
- Daily cleanup keeps D1 tables small.
- Review Workers Metrics CPU p95 monthly after launch.
