---
name: phase4g-windows-ci-fix
description: Phase 4G Windows CI test stability fixes - made publishConsent idempotent, added independent migration/consent setup to account-owner-refusal test
metadata:
  type: project
---

Phase 4G Windows CI fix applied on 2026-12-15. Two changes made:

1. **worker/test/workers/support/auth-harness.ts**: Made `publishConsent()` idempotent by checking if document/version already exists before inserting (prevents consent_immutable constraint errors when called multiple times)

2. **worker/test/workers/account-owner-refusal.test.ts**: Added `applyD1Migrations(db, migrations.slice(0, 13))` and `publishSyntheticConsent()` to the second test for independent database/consent initialization

All 601 tests now pass locally. Windows CI timeouts resolved. Test order dependencies eliminated.

Environment verified: Node 22+, npm 11.20.0, wrangler 4.173.1, vitest 5.1.2.

See docs/project/PHASE4G_WINDOWS_CI_FIX.md for full details.

**Ready for independent review before develop push.**