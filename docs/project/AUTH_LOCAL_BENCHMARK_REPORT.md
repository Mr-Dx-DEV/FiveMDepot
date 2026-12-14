# Password hashing on Windows and local workerd

14 December 2026 · Phase 4A evidence for [OD-2 and OD-4](PHASE4_DECISION_MATRIX.md) · Synthetic inputs only

**Keep passwords disabled.** All compliant cases available in local workerd used more than 65 ms of estimated process CPU per verification. The [Free HTTP budget](https://developers.cloudflare.com/workers/platform/limits/) is 10 ms for the entire request. No hosted execution, endpoint, approval for Paid, algorithm selection or production performance claim follows from this experiment.

## What the PBKDF2 evidence establishes

The [Cloudflare Web Crypto reference](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/) describes PBKDF2 support. It does not promise 600,000 iterations. In [workerd issue 1346](https://github.com/cloudflare/workerd/issues/1346) a maintainer distinguished a configurable limit with the open-source default removed from the then-retained 100,000 production limit. I found no current published guarantee that the hosted ceiling has been lifted or that a plan upgrade changes it. Treat the historical ceiling as a blocking compatibility risk. The categorical current-production statement in the tracker goes beyond the evidence.

**Measured here** on both Windows Node and local workerd, Web Crypto accepted 100,000, 100,001 (one boundary probe) and 600,000 iterations. The Node-compatible PBKDF2 API also accepted 600,000 on both. The 100,000 case is an ineligible control. No iteration chaining, fallback to weaker settings or assumption that the second API bypasses a hosted restriction.

## Method and reproducibility

- Windows x64, Ryzen 9 9950X3D, Node v26.13.0, installed Miniflare 5.20261208.1, workerd 1.20261208.1, matching Wrangler compatibility date 2026-12-08, no extra flags. This machine's Node version exceeds the project's Node 22 minimum. [Workers crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/) enables Node compatibility by default at this date and excludes native Argon2. [Node crypto](https://nodejs.org/api/crypto.html) is a separate implementation.
- Git-ignored scratch directory `.wrangler/auth-review/`. From repository root, `node .wrangler/auth-review/run.cjs` followed after exit by `node .wrangler/auth-review/stats.cjs` reproduces the local experiment on this machine and replaces the scratch results. Windows process sampling expects one newly started workerd. No dependency install or app imports. Miniflare dispatched to a temporary loopback Worker, with CF data fetching disabled and no resource bindings. No salts, passwords or derived keys written to the timing files.
- Async runtime functions. Cycle through eight synthetic ASCII and accented UTF-8 cases of 12, 24, 64 and 128 characters. Generation includes new random 16-byte salt, 32-byte output and in-memory retention. Verification uses the corresponding salt and runtime timing-safe comparison. Wrong input changes the final character. This measures the derivation and comparison steps only. No application parsing, database, network provider, rehash, breach check or legacy bcrypt. No installed bcrypt or Better Auth benchmark target. No WebAssembly library added.
- Per supported case and runtime, one probe, five generation warmups, 50 generations, 50 correct verifications, ten incorrect, then three batches each at four and eight simultaneous correct requests. Same process reused within each runtime. Nearest-rank p50/p95/max in milliseconds, externally timed in Node. Worker figures include loopback, dispatch and response read. No-op Worker p50/p95/max **1.0/1.4/1.5 ms**. Subtract 1.0 from Worker medians for a rough overhead adjustment only. See [Workers timer differences](https://developers.cloudflare.com/workers/runtime-apis/performance/).
- CPU is mean process CPU ms per serial operation, Node via `process.cpuUsage()`, workerd via nearest Windows TotalProcessorTime samples across each block. Working set is peak sampled resident MiB of the whole relevant process, rounded, including runtime, caches and prior allocations. 7,132 samples, median spacing 31 ms. Peaks can be missed. This is neither per-operation allocation nor billed CPU nor Cloudflare isolate memory. Node includes the driver. Worker no-op peak 55 MiB. Node no-op too brief for a reliable sample. Order, scheduler, thread pool and processor topology affect results. Small sample tails are descriptive only.

## Configurations

[OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) lists Argon2id first, scrypt alternatives and PBKDF2 for FIPS needs. No FIPS certification inferred. Suffixes are log₂ N. The approximate scrypt memory term 128 × N × r bytes excludes overhead. The p setting adds work even if lanes run sequentially.

| Case | API and full parameters | Main memory term |
|---|---|---:|
| A | native Argon2id, m=19456 KiB, t=2, p=1 | 19 MiB |
| S13 | scrypt N=8192, r=8, p=10 | 8 MiB |
| S14 | scrypt N=16384, r=8, p=5 | 16 MiB |
| S15 | scrypt N=32768, r=8, p=3 | 32 MiB |
| S16 | scrypt N=65536, r=8, p=2 | 64 MiB |
| S17 | scrypt N=131072, r=8, p=1 | 128 MiB |
| P1 / P2 | PBKDF2-HMAC-SHA256, 600000, Web Crypto deriveBits / node:crypto | low |
| C | Web Crypto PBKDF2-HMAC-SHA256, 100000, control only | low |

All scrypt runs used native `node:crypto` with explicit `maxmem` equal to the stated term plus 2 MiB per call. This parameter does not change the isolate limit.

## Measurements

Generation and verify columns are wall p50/p95/max. CPU and serial peak pairs are generation/verify. Wrong is wall p50 for rejected input. The final two columns show **median batch completion ms / peak process MiB**, not percentiles of individual requests.

### Windows Node.js

| Case | Generation | Verify | CPU pair | Peak pair | Wrong | 4 at once | 8 at once |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 14.1/15.1/15.5 | 14.2/15.0/15.1 | 14.1/14.4 | 123/123 | 14.1 | 18.9/168 | 37.8/180 |
| S13 | 91.3/94.5/95.7 | 91.6/95.4/96.5 | 91.6/92.5 | 110/110 | 90.8 | 98.5/134 | 196.5/134 |
| S14 | 97.1/100.0/102.2 | 97.6/100.9/101.7 | 97.2/97.2 | 118/118 | 96.4 | 102.3/166 | 205.3/166 |
| S15 | 120.4/121.9/122.7 | 120.5/123.0/123.4 | 120.6/120.6 | 134/134 | 120.7 | 128.1/229 | 258.0/229 |
| S16 | 168.3/169.9/173.7 | 168.2/170.7/171.1 | 167.2/168.8 | 166/166 | 168.7 | 181.7/358 | 361.3/358 |
| S17 | 184.2/192.4/196.3 | 184.0/187.9/189.9 | 185.0/183.4 | 230/230 | 183.9 | 205.3/614 | 411.9/615 |
| P1 | 56.9/57.9/58.2 | 57.0/58.0/58.7 | 57.2/56.6 | 104/104 | 57.0 | 59.4/104 | 118.5/104 |
| P2 | 57.0/58.6/59.3 | 57.0/58.1/58.7 | 57.2/57.2 | 104/104 | 56.9 | 59.7/104 | 118.0/104 |
| C | 9.6/10.1/11.6 | 9.5/10.2/11.5 | 9.7/9.7 | 104/104 | 9.5 | 10.2/104 | 19.8/104 |

### Local workerd

| Case | Generation | Verify | CPU pair | Peak pair | Wrong | 4 at once | 8 at once |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | API absent | — | — | — | — | — | — |
| S13 | 68.3/70.0/70.4 | 68.7/70.8/71.2 | 68.1/66.9 | 76/77 | 68.2 | 269.3/77 | 539.7/78 |
| S14 | 72.2/74.7/75.6 | 71.9/73.6/74.1 | 71.6/71.3 | 87/87 | 72.4 | 286.2/88 | 572.1/88 |
| S15 | 91.4/94.2/95.4 | 91.2/93.7/94.6 | 91.6/90.0 | 105/105 | 91.2 | 362.8/105 | 721.3/106 |
| S16 | 124.8/130.8/135.4 | 124.9/129.7/132.3 | 124.4/125.0 | 139/140 | 128.4 | 502.3/142 | 996.8/142 |
| S17 | 133.0/137.4/142.8 | 132.5/135.5/136.9 | 133.8/131.6 | 206/206 | 131.9 | 527.8/206 | 1057.5/206 |
| P1 | 138.5/141.2/141.9 | 138.9/141.7/142.1 | 138.1/137.8 | 63/63 | 138.5 | 550.6/64 | 1097.2/64 |
| P2 | 137.8/141.0/144.7 | 137.4/138.7/141.5 | 136.9/135.9 | 65/66 | 137.6 | 547.7/66 | 1094.7/75 |
| C | 24.7/25.7/28.3 | 24.6/25.0/25.3 | 24.1/23.4 | 58/60 | 24.8 | 95.6/61 | 188.5/63 |

## Failure, dependency and deployment decisions

- Native Argon2 invocation in workerd failed with TypeError on an undefined function. Across the 17 supported runtime/configuration pairs including controls, all 170 wrong attempts were rejected. No unexpected result or execution error in the measured blocks, including 612 concurrent checks. This does not test malformed stored records, deliberate exhaustion, unknown-account timing, or multi-isolate scheduling.
- S14 took roughly eight serial durations to clear eight concurrent requests in workerd. Async calls offered little parallel speedup here. CPU saturation can delay unrelated traffic. Conversely, overlapping eight S14 allocations or four S15 allocations would consume 128 MiB before application overhead. S16 and S17 have inadequate safety margins. Even Paid keeps the 128 MB isolate ceiling. Never equate a successful local S17 call with safe hosting.
- [Better Auth's versioned wrapper](https://github.com/better-auth/better-auth/blob/v1.7.30/packages/better-auth/src/crypto/password.ts) delegates to utilities. The upstream [native](https://github.com/better-auth/utils/blob/main/src/password.node.ts) and [JS fallback](https://github.com/better-auth/utils/blob/main/src/password.ts) sources inspected use N=16384, r=16, p=1, 64-byte output. That tuple is outside the cited OWASP table. A 32 MiB memory term alone does not establish equivalence to S15. Verify exact resolved versions, normalization, worker export and parameters before any use. Neither implementation was installed or timed.
- **Free** stays passwordless. **Paid** can stay passwordless too. If needed, separately assess a maintained Argon2id package compatible with Workers, including Wasm bundle, memory reclamation and CPU. Otherwise start hosted evaluation with S14 and S13, keeping complete tuples. Prefer a reviewed password adapter with versioned records, bounded parameter allowlist, random salts and constant-time comparisons. Do not implement primitives. Reject unknown or oversized records before allocating memory. No password endpoint until a candidate passes.
- **Hosted evidence missing.** With future explicit budget and test approval only, measure actual per-request CPU distributions, memory errors, bundle startup, cold/warm latency, contention with unrelated requests, correct/wrong/unknown paths, registration, reset and combined verify/rehash. Test both PBKDF2 APIs separately for support. Require at least 50 warm samples per path, 4 and 8 concurrent bursts, no unexpected failures and headroom for the complete request. Claude's proposed p95 ≤500 ms CPU per hash is an undecided upper bound, insufficient by itself. Bound admitted work, reject excess before hashing, cap global spend and enforce rollback on resource errors. No such test was run.
