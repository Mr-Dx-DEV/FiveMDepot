# FiveMDepot — Parallel Authentication UI/UX Prototypes

> **NON-SHIPPING DESIGN DELIVERABLE · STATIC MOCK DATA ONLY**
> Stored in `docs/design/auth-prototypes/` (excluded from `scripts/asset-policy.mjs` `PUBLIC_FILES`, `FORBIDDEN_TOP_DIRS: ['docs', ...]`, `tsconfig.json`, and `eslint.config.mjs`). Uses synthetic `@example.invalid` fixtures only. No real OAuth apps, Turnstile keys, cookies, sessions, or shipping files were created or modified.

## 1. Files

| File | Purpose |
|---|---|
| `index.html` | Zero-inline-script, zero-inline-style workbench hosting all 10 interactive authentication & account views, theme/accent switchers, viewport simulator (`390px` / `768px` / `1280px` / full), provider outage presets, and lifecycle state switcher. |
| `tokens.css` | Unified FiveMDepot color, surface, typography (`Lexend`, `Inter`, `ui-monospace` with `tabular-nums`), spacing, radius, and dark/light status tokens across all 5 brand accents (`crimson`, `orange`, `blue`, `green`, `purple`). |
| `auth-prototypes.css` | Standalone responsive stylesheets for the split Auth Shell, Calm Topbar, OAuth buttons, Turnstile pre-allocated slot, token landing cards, `.acct` dashboard, initials avatars, notification toggles, deletion modal, `prefers-reduced-motion`, and `forced-colors`. |
| `auth-prototypes.js` | Pure vanilla IIFE prototype state machine with `esc()` escaping, `ArrowLeft`/`ArrowRight`/`Home`/`End` tablist keyboard handling, `inert` + focus-trapped modals, live initials generation, and `aria-live` announcements. |

## 2. Coverage Matrix (15 Requirements & Phase 4 Contracts)

| Requirement | Prototype Screen | Contract / Policy Alignment |
|---|---|---|
| 1. Sign-in & registration | `1. Sign In & Register` | Passwordless-first (`OD-3`). Registration Step 1 models only `{ email, turnstileToken }` (`4D` R1) and returns neutral `202 check_email`. Display name & versioned consent move post-proof. |
| 2. Google & Discord buttons | `1. Sign In & Register`, `5. OAuth Callbacks` | Models server start via `POST /api/v2/auth/oauth/{provider}/start`. Google uses a white surface; Discord button uses accessible `#4f5be6 → #404ab8` stop; omits `Last used` browser persistence (`PHASE4_UIUX_ARCHITECTURE_REVIEW.md`). |
| 3. Passwordless email auth | `1. Sign In & Register`, `3. Magic Link & Expired` | Magic-link request omits `remember` (`OD-6`: no persistent remember-me). Models deliberate confirmation for `POST /magic-link/consume`. No fragment reading, URL changes or requests. |
| 4. Email confirmation | `2. Email Verify & Onboard` | Prefetch-safe `POST /verify-email` → restricted onboarding session (`15m idle / 1h max`) → `POST /onboarding/complete` (`displayName`, separate `acceptTerms` & `acknowledgePrivacy`, illustrative `termsVersion` and `privacyVersion`, handles `409 consent_outdated`, illustrates `adoptedProvider = null` without automatic association). |
| 5. Interrupted onboarding recovery | `4. Interrupted Onboarding` | Covers (a) surviving restricted session resume with `24h` onboarding & `15m/1h` session timers, (b) lost session requiring fresh mailbox ownership, with a neutral rebind illustration for eligible proofs only, and (c) restricted OAuth subject without verified email (`/auth?step=verify_email`). |
| 6. Expired & invalid links | `3. Magic Link & Expired`, `2. Email Verify & Onboard` | Dedicated recovery cards for `400 invalid_or_expired_token`, already-used links, and cross-browser mismatch (`rebind`), never dead-ending. |
| 7. Unavailable auth providers | `1. Sign In & Register` | Workbench `Providers` selector tests Discord off, Google only, Magic link only, all methods unavailable, and `503` session load error (retry + browse store, never falls back to legacy PHP). |
| 8. Profile & initials avatars | `6. Profile & Avatars` | Deterministic local initials (`OD-16`, zero external avatar URLs) with live preview on display name edit, copyable Account ID, verified email badge, and email change outcomes (cancellation proposed). |
| 9. Connected accounts | `7. Connected Accounts` | Explicit provider selection and action-specific reauthentication simulation (general mailbox proof is insufficient) (`403 reauthentication_required`), `callback slug identity_in_use`, and visible blocked explanation for `409 last_sign_in_method`. |
| 10. Active sessions | `8. Active Sessions` | Opaque public session IDs (`sess_...`), coarse device labels, ISO country, timestamps and idle/absolute limits, single `Revoke`, and `Sign out everywhere, including here` confirmation modal (`logout-all`). |
| 11. Login notification prefs | `9. Notifications & Deletion` | `OD-17`: Optional customer new-device/country login alert toggle (on by default, opt-out allowed) clearly separated from locked `Always on` critical security & staff notices. |
| 12. Account deletion confirmation | `9. Notifications & Deletion` | `OD-12`: 14-day grace period Danger Zone, immediate session revocation notice, paste-friendly `DELETE` phrase confirmation modal, and `pending_deletion` cancellation preview (`/account/deletion-cancel`). |
| 13. Loading, success, error, disabled | `10. States & Errors` + global `State` selector | Illustrative skeletons, busy button spinners, neutral `202` cards, `400/403/409/422/429/503` banners, and disabled gates. |
| 14. Responsive layouts | Viewport selector (`390px` / `768px` / `1280px` / full) | Split `.auth-shell` collapses below `900px` (hiding `.auth-art`); `.acct` sidebar collapses into horizontal scrollable pill bar below `1020px`; mobile inputs use `16px` font to prevent iOS zoom. |
| 15. Accessibility & themes | Dark/Light + 5 accents + keyboard | Single `<h1>` per screen, tablist arrow/Home/End navigation, `inert` background + focus trap + Escape + focus return on modals, `prefers-reduced-motion`, and `forced-colors`. |

## 3. Design Decisions & Contrast Observations

1. **Discord Button Gradient Contrast:** As flagged in `PHASE4_UIUX_ARCHITECTURE_REVIEW.md`, `#5865f2` yields ~`4.61:1` against `#ffffff`, leaving thin margin under hover/subpixel rendering. The prototype tunes the resting gradient to `#4f5be6 → #404ab8` (`>= 5.4:1` across the entire surface) while keeping Discord brand recognition intact.
2. **Light Mode Semantic Inks:** Bright dark-mode semantic colors (`#3ccf8e`, `#f5b942`, `#f0475f`) fail WCAG AA on `#ffffff` / `#f6f3f4`. `tokens.css` pairs tinted fills with dark inks (`#14532d`, `#78350f`, `#991b1b`, `#1e3a8a`) and deepens `--muted` to `#6e5b64` (`>= 5.2:1` on `#ffffff`, `>= 4.7:1` on `#f6f3f4`).
3. **Neutral Copy Discipline:** All `202` admission screens (`POST /register`, `POST /magic-link`, `POST /proof/rebind`) explicitly avoid claiming email delivery succeeded or confirming account existence.
4. **Prefetch & Scanner Safety:** Token landings render a confirmation card first and only consume tokens on explicit button `POST`, in the intended flow. The mock handles no tokens.
5. **Modal Focus & Paste Policy:** Dialogs apply `inert` to the stage, review controls and skip link, trap `Tab`/`Shift+Tab`, close on `Escape`, and restore focus to the opener. The deletion confirmation phrase explicitly permits paste (WCAG 2.2 `3.3.8 Accessible Authentication`).

## 4. Focus Order & Screen-Reader Copy Inventory

The skip link jumps to the current main region. The ordinary sequence below includes the workbench. These are design targets and examples. Screen-reader acceptance and full contrast testing remain open.

- **Auth Shell (`/auth`):** Workbench controls → Auth Topbar (`FiveMDepot` home link → `Browse store` → `Theme toggle`) → Segmented Tablist (`Sign in` / `Create account`, arrow keys move selection) → Active Tabpanel (`Discord` → `Google` → `Email` input → `Turnstile` status (noninteractive) → Primary submit button).
- **Account Shell (`/account/*`):** Workbench controls → Topbar → `.acct-nav` (`Profile & Avatars` → `Connected Accounts` → `Active Sessions` → `Notifications & Deletion` → `Sign out`) → Main `<section>` `<h1>` → Interactive cards/controls.
- **Screen-reader announcements (`role="status"` / `role="alert"`):**
  - Tab/screen switch: `"Viewing <screen label>"`
  - Theme change: `"Switched to <dark|light> theme"`
  - Neutral `202` submit: `"Check your inbox — If eligible, check your inbox for a sign-in link. Open it in this browser within 15 minutes."`
  - Error summary: `role="alert"` banner with HTTP status + `aria-invalid="true"` + `aria-describedby` bound to `.field-err`.
  - Notification switch: `role="switch"` with `aria-checked="true|false"` (and `aria-disabled="true"` on locked mandatory notices).

## 5. Integration boundaries

The [approved milestone mapping](../../project/PHASE4_APPROVED_DECISIONS.md#milestone-interpretation) and [current contract amendments](../../project/AUTH_API_DESIGN.md) govern. All ten views are independent synthetic scenarios. Use fictional input only. Reload to reset. No shipping code imports these files.

- **4E** covers Google and Discord OAuth. Explicit provider selection and action-specific reauthentication remain review gates.
- **4F** covers email, verification, magic links and recovery, including delivery reconciliation and notice policy. A lost response calls for session refresh without proof replay. Rebind needs an eligible proof, purpose and challenge. A lost session alone does not establish eligibility.
- **4G** covers profile, sessions, email change, export and deletion. Distinguish listing sessions from revoking one via DELETE /api/v2/account/sessions/:id and signing out everywhere via POST /api/v2/auth/logout-all. Old-address cancellation, preference fields and server-supplied unlink eligibility are design proposals pending contract review.
- **4H** covers staff security and mandatory MFA under OD-8. No staff flow is implemented here.
- **4I** owns all functional frontend wiring, including fragment handling, verification and magic-link pages, account controls, notification preferences, asset review, routing, headers and browser accessibility acceptance. The earlier 4F landing-page wiring suggestion is superseded.
- **4J** requires independent security audit and owner sign-off.

No milestone authorization follows from this design review.
