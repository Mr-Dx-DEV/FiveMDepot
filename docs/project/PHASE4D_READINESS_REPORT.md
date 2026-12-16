# Phase 4D readiness

14 December 2026 | **HOLD** | Production **HOLD** | Additional infrastructure cost **$0**

## Before starting 4D

1. Owner reviews the [local corrections](PHASE4C_INDEPENDENT_REVIEW.md), [open risks](PHASE4C_SECURITY_AUDIT.md) and [test limitations](PHASE4C_FINAL_TEST_REPORT.md).
2. Explicitly authorize local 4D scope for registration, login, logout and abuse controls with synthetic capture, disabled signup and no real providers. The publication decision does not start 4D.

OD-6 times including restricted 15 min / 1 h and onboarding 24 h are confirmed. Customer 24 h / 7 d and staff 30 min / 8 h remain in force. Remember-me stays disabled. OD-13 technical consent and OD-15 in principle are approved.

## Before enabling any dependent flow

- Require migration 0005, exact-origin CSRF, current session and version checks, proof-bound writes, one success audit, lost-response reconciliation and negative route tests. Design a separate proof predicate for any new session issuance path.
- Signup requires fresh claimant details, immutable Terms versions with explicit acceptance, separate Privacy acknowledgement and versioned records. Test changed versions, pre-registration and simultaneous claims. Final wording and D9 remain pending.
- For signup and email authentication, resolve malicious first-request slot occupation with bounded claimant recovery or separately reviewed multiple browser-bound intents. Prove no takeover, cancellation by strangers, enumeration, lockout, replay or unbounded sends. Require deliberate confirmation, scanner and leakage tests.
- Keep signup off pending reviewed exact thresholds, spending limits, shared global, target, source and action caps, rolling burst protection, reserved recovery capacity and verified Managed Turnstile. Test challenge duplication, outages, retries, expiry and storage growth. No paid overage or vendor activation.
- Passwords and legacy import remain deferred or excluded. Mandatory admin MFA remains. OD-7 conditional, OD-8/9 staff and Access, OD-12 lifecycle, OD-14 final retention and holds, OD-16 avatars, OD-17 notices and OD-18 audit scope remain pending. AUTH-1 through AUTH-11 remain open.

## Before hosting and final verification

Complete the [latest owner Chrome record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record) for protected version 317459ca-3207-4e45-9d0b-c43e125b2875. Health alone is insufficient. Include authenticated navigation, responsive layout, SEO, redirects, Lighthouse, Access reevaluation and authorized non-owner denial evidence. No MCP retry.

Separately approve preview origin, isolated secrets, backup, rehearsal, rollback, remote migration and deployment. Verify hosted D1 ordering, deferred constraints, failure recovery, primary revocation, contention, race and cost limits. Verify actual secure cookie acceptance, rotation across tabs, route precedence, headers, logging, challenges, provider integration and Access interruptions. Require restore invalidation, independent 4J review, no open critical/high issues, written medium dispositions, parity and owner release sign-off. No hosted action is authorized by this report.
