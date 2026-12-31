# Execution roadmap: Phase 4F to Phase 5

14 December 2026 · Proposal. It grants no authorization. Production HOLD stays.

## Batches

One authorization, one implementation session, one review and one update of the existing project docs per batch.

```
Gate 0 (4E acceptance)
  └─ A: 4F + 4G account backend ── B: 4H staff security ── C: 4I frontend ── D: 4J audit + preview
                                                                              └─ F: Tebex preview + commerce close
  E: commerce offline core (optional, any time after Gate 0, no Tebex account)
  S0: Tebex spike (owner-gated, any time)
```

| Batch | Contents | Depends on | Approvals | Acceptance | Cost |
|---|---|---|---|---|---|
| **0** | Independent F1 re-verification, owner acceptance, checkpoint commit, `develop` push, green CI | — | reviewer, commit, push | [4E list](../../project/PHASE4E_CHECKPOINT.md#before-local-4f) complete | $0 |
| **A** | [4F](PHASE4F_SPEC.md) then [4G](PHASE4G_SPEC.md), checkpoint between | 0; OQ1–OQ11 | local 4F+4G (OQ7), up to two migrations | Spec exit criteria; `npm run check`; upgrade evidence | $0 |
| **B** | [4H](PHASE4H_CHECKLIST.md) | A; OQ12–OQ17 | install, migration, local 4H | Checklist exit tests; recovery rehearsal | $0 |
| **C** | [4I](PHASE4I_FRONTEND_SEQUENCE.md) | A (B for staff screens) | local 4I, shipping-file changes | State and accessibility matrix; asset policy tests | $0 |
| **D** | 4J audit, pre-host review, hosted preview setup, verification | C; OQ18 | reviewer, deploy preview, remote D1 dev, providers one by one | No open critical or high; AUTH and R rows dispositioned with evidence | $0 target; external reviewer only if approved |
| **E** | [S1–S2](PHASE5_SEQUENCE.md) mocks, domain, webhook | 0; OQ20 | local commerce, migration | Shuffled-event and webhook failure tests | $0 |
| **F** | S3–S7 | D, E, S0; D3, D5 | Tebex test store, preview, Access bypass | Architecture §15 | $0 platform target; Tebex fees on live sales |

Batch A may share a session with E only if their migrations are authorized in a stated order.

## Rules that save rework

- Read the batch spec and the decisions; do not re-run research, prototypes or earlier reviews.
- Focused tests while building; one full `npm run check` at the batch's final revision.
- Update `TASK_TRACKER.md`, the relevant parity IDs and one phase report per batch, not several.
- Freeze a manifest at the end of each batch so review covers an exact revision. Commit between batches, on request,
  so the next review is a diff.
- Schema changes are forward-only at the next free number; never edit an applied migration.

## Infrastructure cost

| Item | Expected | Limit to watch |
|---|---|---|
| Workers, D1, Cron | $0 (Free plan) | CPU and daily D1 writes unmeasured when hosted; trial stop 25,000 writes, 1,000,000 reads per day |
| Turnstile | $0 | — |
| Resend | $0 | 100/day, 3,000/month as recorded in the setup guide; app cap 80/day, 2,000/30 days |
| Google, Discord OAuth | $0 | stop on any billing prompt |
| Cloudflare Access | $0 expected | seat limit to confirm (OQ17) |
| Tebex | no platform fee assumed | plan needs for Headless and webhooks unverified; fees per sale |
| R2 (Phase 6) | not in this roadmap | — |

Limits above come from existing project documents and were not re-checked for this plan. Any paid feature needs written
owner approval.
