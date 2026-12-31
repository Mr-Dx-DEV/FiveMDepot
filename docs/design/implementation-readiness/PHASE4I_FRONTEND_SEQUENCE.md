# Phase 4I frontend integration sequence

14 December 2026 · **Planning only. No shipping file changed.** Source design:
[auth prototypes](../auth-prototypes/README.md) (already checked offline; not re-verified here).

Backend contracts per prototype view, with the gaps to close (device and country data, account id, email change,
`sess_` ids, deletion-cancel path): [4G report mapping](../../project/PHASE4G_IMPLEMENTATION_REPORT.md#phase-4i-prototype--contract-mapping-no-shipping-file-changed).

## Starting point

- `auth.html` still links `api/discord-login.php` and `api/google-login.php` and calls `api/v1.php?r=auth/me`.
  Social blocks are `hidden` by default. `js/account.js` serves the legacy account page.
- Keep vanilla IIFE style, `esc()`/`h()`, no framework or build step. Prototype files are a reference: copy markup
  and tokens deliberately, never ship the workbench, state switchers or mock data.
- Every new public file needs `scripts/asset-policy.mjs` review plus tests.

## Sequence

| Slice | Work | Needs | Accept when |
|---|---|---|---|
| I1 | Routing and headers: `/auth/*`, `/account*` in `run_worker_first` (Worker serves the pages and keeps the OAuth callbacks), CSP Report-Only, `no-store`, `no-referrer`, noindex | 4F contracts | End-to-end routing tests; unknown paths still 404 |
| I2 | One API client: `GET /session` for state, CSRF, methods; envelope parsing; on 419 refresh once, **no automatic replay of writes**; refresh on tab resume | I1 | Error mapping unit tested |
| I3 | Sign-in and register, including disabled providers | I2 | State matrix below |
| I4 | Token landings `/auth/verify`, `/auth/sign-in`, `/auth/reauth`: strip fragment at once, confirm button, C4 masked address and provider, never preselected, rebind | 4F G4 | No token in URL, history, storage, logs or referrer |
| I5 | Onboarding with consent, `consent_outdated`, interrupted and resumed sessions, OAuth callback slugs | I4 | Resume works after reload |
| I6 | Account shell, profile, initials | 4G | Guard: anonymous and onboarding redirect correctly |
| I7 | Sessions, logout, logout-all | 4G | Current session clearly marked |
| I8 | Reauth dialog, email change, connected accounts (link controls hidden while disabled) | 4G | Unavailable actions absent, not merely greyed |
| I9 | Preferences, export, deletion and cancellation | 4G | Typed confirmation, purge date shown |
| I10 | Legacy redirects (`/dashboard/buyer.html` and tabs → `/account/...`) in the redirect map; remove PHP auth calls | I3–I9 | MIGRATION_PLAN §5 map and tests |

Staff screens follow 4H and are a separate slice. Ship behind server capability flags; nothing is enabled by I-work alone.

## States every screen must handle

| Case | UI |
|---|---|
| Loading | Skeleton with `aria-busy`; submit disabled with spinner; no layout shift |
| `202` | "If eligible, check your inbox." Never claim delivery or account existence |
| `400 invalid_or_expired_token` | Request-a-new-link card, never a dead end |
| `401` | Sign in, keeping a safe `returnTo` |
| `403` turnstile / reauth / forbidden | Retry challenge / reauth dialog / plain explanation |
| `409 consent_outdated`, `last_sign_in_method`, `identity_in_use` | Reload documents / explain the block |
| `413`, `415`, `422` | Field errors bound with `aria-describedby`, focus on first |
| `419` | Refresh session, ask the user to press again |
| `429` | Wait message, no automatic retry |
| `503` or network | Retry button and a link to the store; **never** fall back to PHP |
| Provider disabled | Button and divider not rendered |
| All methods disabled | "Sign-in is not available yet" plus store link |
| Empty lists | One-line explanation |

## Responsive and accessibility acceptance

- Widths 320, 390, 768, 1280 px, light and dark, 200% zoom, no horizontal page scroll; inputs ≥16 px on mobile.
- One `h1` per view; focus moves to it on navigation; skip link; labelled controls; `role="status"`/`"alert"`.
- Keyboard only: tabs (arrows, Home, End), dialogs (trap, Escape, focus return).
- WCAG 2.2 AA contrast measured, `prefers-reduced-motion`, `forced-colors`, paste allowed in confirmation fields.
- Screen reader pass (Narrator or NVDA), Firefox and a real touch device: not yet covered by any evidence.
- Turnstile gets reserved space and a text fallback when it cannot load.

## Exit

Local end-to-end tests through `unstable_startWorker`, CSP reports reviewed, browser checks recorded. Owner acceptance
on a protected preview needs separate deployment approval and the
[browser record](../../project/PHASE4_READINESS_CHECKLIST.md#owner-browser-record).
