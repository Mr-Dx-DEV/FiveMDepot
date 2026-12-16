# Phase 4 Authentication UI/UX & Frontend Design Plan

> **14 December 2026 update.** The [owner decisions](PHASE4_APPROVED_DECISIONS.md) and [security corrections](PHASE4_SECURITY_CORRECTION_PLAN.md) govern this original proposal wherever they differ. Preserve original milestone IDs. Passwords and import are out of scope, staff MFA is mandatory. Local 4B awaits the [owner browser record](PHASE4_READINESS_CHECKLIST.md#owner-browser-record). No live setup. Use the [provider guide](PHASE4_PROVIDER_SETUP_GUIDE.md) for future instructions.

**Proposal for owner review · 14 December 2026.** Design and UX architecture only. No application source code, dependencies, Cloudflare configuration, migrations, or credentials were touched. Phase 4 implementation remains **blocked** pending owner approval ([TASK_TRACKER](TASK_TRACKER.md#phase-4-identity), [PHASE4_OWNER_DECISIONS](PHASE4_OWNER_DECISIONS.md)).

Coordinated directly with:
- [PHASE4_AUTH_ARCHITECTURE](PHASE4_AUTH_ARCHITECTURE.md)
- [AUTH_API_DESIGN](AUTH_API_DESIGN.md)
- [AUTH_DATABASE_DESIGN](AUTH_DATABASE_DESIGN.md)
- [AUTH_SECURITY_THREAT_MODEL](AUTH_SECURITY_THREAT_MODEL.md)
- [PHASE4_IMPLEMENTATION_PLAN](PHASE4_IMPLEMENTATION_PLAN.md)
- [PHASE4_OWNER_DECISIONS](PHASE4_OWNER_DECISIONS.md)
- [OAUTH_MANUAL_SETUP](OAUTH_MANUAL_SETUP.md) & [EMAIL_PROVIDER_COMPARISON](EMAIL_PROVIDER_COMPARISON.md)

---

## 1. Design Direction & Current Frontend Audit

### 1.1 Aesthetic Vision: "Architectural Noir & Precision Telemetry"
FiveMDepot serves international FiveM server owners purchasing production server scripts, MLOs, vehicles, and complete server packs through Tebex. Authentication and account security must feel **authoritative, crisp, and high-trust**—closer to precision developer infrastructure and high-craft digital storefronts than generic gaming templates or AI-generated gradient dashboards.

- **Visual restraint:** Deep obsidian surfaces (`#09090c` / `#0a0a0d`), crisp 1px rose-tinted hairlines (`rgba(255, 240, 244, .08)`), restrained crimson accents (`#db244d` / `#e0264f`), and clean `Lexend` + `Inter` + `ui-monospace` typography.
- **No generic AI tropes:** No floating rainbow mesh blobs, no decorative 3D illustrations, no fake KPI cards on auth screens, no gratuitous neon glow stacks. Depth comes from subtle radial surface falloff, hairline borders, and tactile micro-interactions (`--fd-ease-out`).
- **Security clarity:** Cryptographic and session metadata (timestamps, country codes, device labels, recovery codes, passkey names) use `tabular-nums` monospace styling so users can verify security state at a glance.

### 1.2 Findings from Existing Frontend Inspection
An inspection of the existing storefront, dashboard, and admin assets identified strengths to preserve and specific gaps Phase 4I must reconcile:

| File / Area | Current State to Preserve | Gaps / Conflicts to Reconcile in Phase 4I |
|---|---|---|
| [css/design-system.css](../../css/design-system.css) & [css/modern.css](../../css/modern.css) | Cohesive `--fd-*` tokens, `Lexend` + `Inter` pairing, 4px spacing grid, `.btn-*`, `.fd-card`, `.fd-badge`, `.discord-signin`, reduced-motion rules | Semantic status tokens (`--fd-success`, `--fd-warning`, `--fd-danger`) exist in `design-system.css`, while `pages.css` uses `--success` / `--danger` (missing `--warning`). Unify status aliases in `design-system.css` / `auth.css` |
| [css/store.css](../../css/store.css) | 5 brand accents (`crimson`, `orange`, `blue`, `green`, `purple`), `[data-theme="light"]`, toast & skeleton primitives, `.fd-auth` modal styles | `store.css` `:root` defaults to legacy navy/orange (`#0a0e17`) before `modern.css` overrides it; `auth.html` meta `theme-color` still hardcodes `#0a0e17` instead of syncing with `#09090c` / `#f6f3f4` |
| [auth.html](../../auth.html) & [js/auth-scene.js](../../js/auth-scene.js) | Split-screen layout, procedural night-city canvas (`AuthScene`), tab switcher, `Last used` badge, `?next=` open-redirect guard | Uses inline `<style>` and inline `<script>` (blocked by strict nonce CSP in [threat model §5](AUTH_SECURITY_THREAT_MODEL.md#5-headers-and-content-security-policy)); loads `store.css` + `modern.css` + `design-system.css` without `pages.css`; copy still says *"Secure checkout by Lemon Squeezy"* (line 97) and *"Forgot your password? Contact support on Discord"* (line 116); points to `api/*-login.php` and `api/v1.php?r=auth/me` |
| [js/store.js](../../js/store.js) | Vanilla IIFE architecture, `esc()` escaping, `419` CSRF retry pattern, `.fd-auth` quick sign-in modal, header `.acct-menu` & mobile drawer `#drawerAcct` | `catalogueOnly` short-circuits `me()` in Phase 3; modal lacks Turnstile, magic link, forgot-password link, and MFA step; `openAuthModal()` links to `api/discord-login.php` and `api/google-login.php` |
| [dashboard/buyer.html](../../dashboard/buyer.html) & [js/account.js](../../js/account.js) | Two-column `.acct` shell (`240px` sticky sidebar + content), `.conn-list` connected accounts, modal helper, clean empty/skeleton states | Settings tab currently lacks username, email verification state, email change, passkeys, active sessions, security events, data export, and account deletion; footer still mentions Lemon Squeezy |
| [admin/index.html](../../admin/index.html), [admin/app.css](../../admin/app.css), [admin/app.js](../../admin/app.js) | `248px` sidebar + `62px` sticky topbar, `Ctrl+K` global search, `.adm-boot` gate, `h()` escaping, `Admin.modal` / `Admin.confirm` | No staff MFA enrollment screen, no step-up reauthentication modal, no session/role-security indicator, and redirects straight to `../auth.html` without staff-assurance messaging |

---

## 2. Visual Identity & Design System Specification

### 2.1 Color System (Dark, Light & Multi-Accent Support)
All authentication, account, and admin security views inherit the live theme (`data-theme="dark" | "light"`) and brand accent (`data-accent="crimson" | "orange" | "blue" | "green" | "purple"`), with `crimson` as default.

#### Core Surface & Text Tokens
| Role | Dark Mode (`modern.css` + `design-system.css`) | Light Mode (`modern.css` + `design-system.css`) | Usage |
|---|---|---|---|
| Canvas background | `--bg: #09090c` (`--fd-ink-900: #0a0a0d`) | `--bg: #f6f3f4` | Full-viewport auth shell, dashboard, admin backdrop |
| Elevated surface 1 | `--surface: #151319` (`--fd-surface-1: #141317`) | `--surface: #ffffff` | Auth card container (mobile/modal), account panels, tables |
| Elevated surface 2 | `--fd-surface-2: #19171c` | `--surface-2: #f6ecef` | Segmented tab track, active session row, code blocks |
| Elevated surface 3 | `--fd-surface-3: #201d23` | `#efe5e9` (derived) | Secondary buttons, keycap badges, hover states |
| Hairline border | `--border: rgba(255, 235, 240, .09)` | `--border: rgba(56, 22, 32, .10)` | Card frames, dividers, row separators |
| Strong border | `--border-strong: rgba(255, 235, 240, .18)` | `--border-strong: rgba(56, 22, 32, .19)` | Inputs, ghost buttons, OAuth Google button |
| Primary text | `--text: #f5f1f2` (`16.7:1` on `#09090c`) | `--text: #241820` (`14.4:1` on `#fff`) | Headings, labels, primary body |
| Secondary text | `--text-2: #bab0b5` (`8.9:1` on `#09090c`) | `--text-2: #604d57` (`7.1:1` on `#fff`) | Descriptions, metadata, subtitles |
| Muted text | `--muted: #8d8088` (`4.9:1` on `#09090c`) | `--muted: #806d76` (`4.6:1` on `#fff`) | Placeholders, timestamps, secondary hints |

#### Semantic Security & Brand Tokens
| Semantic Token | Dark Value | Light Value | Contrast / Rule |
|---|---|---|---|
| `--fd-accent` / `--accent` | Per `data-accent` (`#db244d` crimson) | `#b91f46` (crimson) | Primary CTAs, active tabs, focus rings |
| `--fd-success` | `#3ccf8e` | `#15803d` (accessible green on `#fff`) | Verified email, passkey active, session healthy |
| `--fd-warning` | `#f5b942` | `#b45309` (amber on `#fff`) | Unverified email banner, step-up expiring, pending deletion |
| `--fd-danger` | `#f0475f` | `#b91c1c` | Validation errors, revoke all, account deletion, ban notices |
| `--fd-info` | `#60a5fa` | `#1d4ed8` | Magic link sent, OAuth guidance, read-only notices |
| Discord Brand | `#5865f2` → `#4752c4` (white text `#fff`) | Same (`4.8:1` contrast) | Exclusive to Continue with Discord / Discord Link |

> **Light-mode contrast check:** On light surfaces (`#ffffff` / `#f6f3f4`), `--fd-success` (`#3ccf8e`) and `--fd-warning` (`#f5b942`) fail WCAG AA text contrast if used directly as text color. Light mode MUST pair tinted soft backgrounds (`rgba(21, 128, 61, .08)`, `rgba(180, 83, 9, .10)`, `rgba(185, 28, 28, .08)`) with darkened foreground inks (`#15803d`, `#92400e`, `#b91c1c`).

### 2.2 Typography & Numeric Scale
Preserve the exact two-family system plus monospace telemetry:
- **Display / Headings:** `--fd-font-display` (`'Lexend', 'Inter', system-ui, sans-serif`)
- **UI / Forms / Copy:** `--fd-font-text` (`'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif`)
- **Security & Codes:** `--fd-font-mono` (`ui-monospace, 'SFMono-Regular', Consolas, monospace`) with `font-variant-numeric: tabular-nums`

| Element | Token / Size | Weight | Line Height | Tracking |
|---|---|---|---|---|
| Auth panel hero title (`.auth-art h2`) | `clamp(1.75rem, 1.4rem + 1.2vw, 2.25rem)` | `750` | `1.10` | `-0.035em` |
| Auth card title (`h1`) | `clamp(1.5rem, 1.35rem + .6vw, 1.85rem)` | `750` | `1.15` | `-0.03em` |
| Dashboard / Admin section `h1` | `1.625rem` (`26px`) | `700` | `1.20` | `-0.025em` |
| Card / Panel heading (`h2`) | `1.0625rem` (`17px`) | `650` | `1.25` | `-0.015em` |
| Form label | `0.875rem` (`14px`) | `600` | `1.35` | `0` |
| Input text | `0.9375rem` (`15px`, `>= 16px` on mobile iOS to prevent zoom) | `400` | `1.50` | `0` |
| Helper / Field error | `0.78125rem` (`12.5px`) | `500` | `1.45` | `0` |
| Eyebrow / Kicker / Security badge | `0.6875rem` (`11px`) | `800` | `1.00` | `0.12em` uppercase |
| TOTP / Recovery code / Session ID | `0.875rem`–`1.25rem` mono | `600`–`700` | `1.30` | `0.08em` (`0.18em` on 6-digit OTP) |

### 2.3 Spacing, Radii, Elevation & Motion
- **4px spacing grid:** `--fd-space-1` (`4px`) through `--fd-space-20` (`80px`).
  - Form field gap: `14px`–`16px` (`--fd-space-4`).
  - Card internal padding: `32px` desktop / `22px` mobile (`auth-card`), `20px` (`account` panels), `18px` (`admin` panels).
  - Security list row padding: `14px 16px` with `10px` stack gap.
- **Radii:** Inputs and buttons `10px` (`--fd-radius-sm`), segmented tabs & notices `12px`, OAuth buttons `12px`, cards & modals `18px`–`22px` (`--fd-radius-lg`), status pills `999px` (`--fd-radius-pill`).
- **Elevation:**
  - Auth card (mobile/tablet card wrapper) and modals use `--fd-shadow-2` / `--fd-shadow-3`.
  - Interactive focus uses `--fd-ring` (`0 0 0 3px color-mix(in srgb, var(--accent) 32%, transparent)`) plus `2px solid var(--accent-2)` outline on `:focus-visible`.
- **Motion:**
  - View switches (Login ↔ Register ↔ Magic Link ↔ MFA) use a crisp `160ms` fade + `6px` vertical slide (`--fd-ease-out`), suppressed entirely under `@media (prefers-reduced-motion: reduce)`.
  - `AuthScene` canvas runs on the left split panel on desktop/laptop (`> 900px`) only when neither `prefers-reduced-motion: reduce` nor `navigator.connection.saveData` is active. In `prefers-reduced-motion`, render a single static twilight skyline frame.

---

## 3. Information Architecture, Routes & Feature-Flag Choreography

### 3.1 URL Structure & Legacy Compatibility
Aligned with [MIGRATION_PLAN §5](MIGRATION_PLAN.md#5-url-and-seo-migration), [AUTH_API_DESIGN §1](AUTH_API_DESIGN.md#1-conventions), and [PHASE4_IMPLEMENTATION_PLAN §4I](PHASE4_IMPLEMENTATION_PLAN.md#4i--authentication-frontend-integration):

| Canonical Clean URL | Purpose | Legacy / Redirect Mapping | Indexing / Headers |
|---|---|---|---|
| `/auth` | Sign-in, Registration, Magic Link hub (`?mode=register`, `?mode=magic`, `?next=`, `?error=`) | `/auth.html` → `301` or served via `run_worker_first` | `noindex, nofollow`, `Cache-Control: no-store` |
| `/auth/mfa` | Partial-session MFA verification gate (Passkey, TOTP, Recovery code) | — (redirected from `/auth` when `next: "mfa"`) | `noindex, nofollow`, `Cache-Control: no-store` |
| `/account/verify` | Prefetch-safe email verification landing (`?t=...`) | — | `noindex`, `Referrer-Policy: no-referrer`, `no-store` |
| `/account/magic` | Prefetch-safe magic-link sign-in landing (`?t=...`) | — | `noindex`, `Referrer-Policy: no-referrer`, `no-store` |
| `/account/forgot` | Forgot password request form | — | `noindex`, `no-store` |
| `/account/reset` | Prefetch-safe password reset landing (`?t=...`) | — | `noindex`, `Referrer-Policy: no-referrer`, `no-store` |
| `/account/email-confirm` | Confirm new email change (`?t=...`) | — | `noindex`, `Referrer-Policy: no-referrer`, `no-store` |
| `/account/deletion-cancel` | Cancel pending deletion during 14-day grace period (`?t=...`) | — | `noindex`, `Referrer-Policy: no-referrer`, `no-store` |
| `/account` & `/account/:tab` | Customer dashboard (`library`, `orders`, `wishlist`, `support`, `profile`, `security`, `sessions`) | `/dashboard`, `/dashboard/buyer.html?tab=x` → `301 /account/x`; `/wishlist.html` → `301 /account/wishlist` | `noindex`, `no-store` |
| `/admin` & `/admin/auth` | Staff dashboard + Staff MFA / Step-up / Factor setup | `/admin.html`, `/dashboard/admin.html`, `/admin/` → `301 /admin` | `noindex, nofollow`, `no-store`, optional Cloudflare Access |
| `/auth/google/start|callback` & `/auth/discord/start|callback` | Server-side OAuth 2.0 / OIDC PKCE redirects | Legacy `api/google-login.php`, `api/discord-login.php` retired (`410` after cutover) | `no-store` |

> **Worker routing note:** Per [PHASE4_AUTH_ARCHITECTURE §2](PHASE4_AUTH_ARCHITECTURE.md#2-components), `/auth`, `/auth/*`, `/account`, `/account/*`, and `/admin*` (when Worker-served for CSP nonces) must be added to `assets.run_worker_first` in `wrangler.jsonc` during Phase 4I, and new public JS/CSS/HTML files must be added to `PUBLIC_FILES` in [scripts/asset-policy.mjs](../../scripts/asset-policy.mjs).

### 3.2 Feature-Flag Choreography (`GET /api/v2/auth/session`)
Because [PHASE4_OWNER_DECISIONS](PHASE4_OWNER_DECISIONS.md) (OD-2, OD-3) recommends launching **Google + Discord + Magic Link** first and enabling **Email & Password** after Workers Paid (D2) and the scrypt benchmark—while keeping every method toggleable via `AUTH_PASSWORD_ENABLED`, `AUTH_MAGIC_LINK_ENABLED`, `AUTH_GOOGLE_ENABLED`, `AUTH_DISCORD_ENABLED`—the UI reads `methods: { password, google, discord, magicLink, passkey }` from `GET /api/v2/auth/session` and adapts seamlessly:

1. **Launch Mode (`google: true, discord: true, magicLink: true, password: false, passkey: false`):**
   - Primary social buttons (`Continue with Discord`, `Continue with Google`) sit at the top.
   - Divider reads `or continue with email link`.
   - Email field + single primary button `Send sign-in link` (no dead password input, no hidden "coming soon" clutter).
   - Register tab shows: Social buttons + `Create account with email` (Display Name, optional Username, Email, Terms/Privacy consent, Turnstile) → sends verification/welcome link.
2. **Full Password + Passkey Mode (`password: true, passkey: true`):**
   - Social buttons (`Discord`, `Google`) + optional `Sign in with a passkey` button (`passkey: true`).
   - Divider reads `or with email`.
   - Email + Password form (`Remember me` checkbox + `Forgot password?` link) plus a clean secondary link/toggle `Sign in with a magic link instead` (`magicLink: true`).
   - Register tab adds `Password` (with live 15+ character policy meter) and `Confirm password` (or single password field with reveal toggle—see §5.2).
3. **Zero-flash bootstrap:** Render a compact form-area skeleton matching the exact card height (`~340px`) until `/api/v2/auth/session` resolves (typically `< 30ms` from edge), or embed `methods` directly in the Worker-rendered HTML shell during SSR/HTMLRewriter in Phase 4I to achieve **0 ms layout shift and 0 CLS**.

### 3.3 Security & CSP Constraints for Frontend Assets
- **Zero inline `<script>` or `<style>`** in `auth.html`, verification/reset pages, `dashboard/buyer.html`, and `admin/index.html` (closes M2 / satisfies [threat model §5](AUTH_SECURITY_THREAT_MODEL.md#5-headers-and-content-security-policy)). Move all styles to external `css/auth.css` / `css/account.css` and scripts to `js/auth.js` / `js/account.js`.
- **Cloudflare Turnstile:** Render via explicit API (`turnstile.render`) in an external script with a per-request CSP nonce if needed, `theme: 'dark' | 'light'` synced dynamically when the user toggles the site theme button, and `action` matching the exact server expectation (`login`, `register`, `magic_link`, `forgot_password`, `resend_verify`).
- **No external OAuth avatar hotlinking (OD-16):** Customer and staff avatars use deterministic generated initials inside `.acct-avatar` / `.adm-avatar` using the user's accent gradient—never `lh3.googleusercontent.com` or `cdn.discordapp.com` URLs.
- **No leaked tokens in `Referer`:** Verification, magic-link, password-reset, email-confirm, and deletion-cancel pages serve `Referrer-Policy: no-referrer` and clean the `?t=` query param from `window.history.replaceState` after reading it into memory, before making any external font/Turnstile request or form POST.

---

## 4. Core Component Library

All components follow the existing vanilla IIFE + `esc()`/`h()` escaping patterns—no frameworks or build bundlers added to the storefront.

### 4.1 Auth Shell & Quick Sign-In Modal
- **Full-Page Auth Shell (`.auth-shell`):**
  - Left column (`1fr`, hidden below `901px`): `.auth-art` with `AuthScene` night-city canvas (dark mode) or architectural dusk-rose ambient gradient (light mode; see §7), FiveMDepot wordmark, concise value props updated for Tebex & Cfx.re compliance:
    - *"Instant library access after Tebex checkout"*
    - *"Signed downloads with verified SHA-256 checksums"*
    - *"Protected by passkeys, magic links & Discord/Google sign-in"*
  - Right column (`1fr`): Centered `.auth-card` (`max-width: 432px`), subtle top-right utility strip with `← Back to store` link and `Theme toggle` button (crucial because `auth.html` currently hides no header, or if header stays minimal, users still need theme switching & store escape).
  - **Recommendation:** Replace the heavy storefront mega-navbar on `/auth*` and `/account/verify|reset|magic` with a **calm Auth Topbar** (`60px` height: FiveMDepot logo linking to `/`, `Browse store` link, and Theme toggle) so users aren't distracted by 8 dropdown menus during sensitive sign-in/reset ceremonies.
- **Quick Sign-In Modal (`.fd-auth` in `js/store.js`):**
  - Triggered by `[data-auth-open]` (Header `Sign in`, Cart drawer `Log in`, Wishlist heart, Free claim).
  - Upgraded in Phase 4I to reflect `methods` from `/api/v2/auth/session`: Discord + Google buttons, Passkey quick-trigger (if enabled), Email + Password (or Magic Link if password disabled), Turnstile compact widget, `Forgot password?` link, and `Create an account` link preserving `?next=`. If login returns `next: "mfa"`, transition inline inside the modal to the MFA step instead of losing cart/claim context.

### 4.2 Provider & Primary Action Buttons
- **Discord Button (`.sbtn-discord` / `.discord-signin`):** Keep the signature `#5865f2 → #4752c4` treatment, `50px` height, `12px` radius, crisp Discord SVG, subtle arrow `.go`, and `.last` ("Last used") pill. Ensure focus-visible ring uses `2px solid #fff` with `2px` offset (or `--accent-2` in light mode) and disable sheen sweep under `prefers-reduced-motion: reduce`.
- **Google Button (`.sbtn-google`):**
  - Dark mode: `--fd-surface-2` (`#19171c`) fill, `1px solid var(--border-strong)`, crisp 4-color Google "G" mark, `--text` label, subtle border brighten on hover.
  - Light mode: `#ffffff` fill, `1px solid rgba(56, 22, 32, .18)`, subtle shadow `0 2px 6px rgba(36, 24, 32, .06)`.
- **Passkey Button (`.sbtn-passkey`):** Ghost/secondary surface with passkey/key icon, label `Sign in with a passkey` (triggers `navigator.credentials.get` conditional/modal mediation).
- **Last-Used Indicator (`.sbtn .last`):** Compact pill (`Last used`) positioned cleanly inside the right side of the button (`flex-shrink: 0`) rather than floating over the top border (`top: -9px`) where it can clip inside overflow containers.

### 4.3 Form Controls & Security Inputs
- **Standard Input (`.fd-input` / `.input`):** `46px` height on auth screens (`40px` in dense admin tables), `10px` radius, `15px` font (`16px` at `<= 680px`), `1px solid var(--border-strong)`. Invalid state: `.bad` (`border-color: var(--fd-danger)` + `aria-invalid="true"` + `aria-describedby` pointing to `.err`).
- **Password Input (`.pw`):** Includes `Show` / `Hide` toggle button (`aria-pressed="false"`, `aria-label="Show password"`, `min-width: 44px; min-height: 36px`), plus a subtle non-intrusive `Caps Lock is on` inline hint if `e.getModifierState('CapsLock')` is true during typing.
- **Password Policy & Length Meter (`.pw-meter`):**
  - Aligned with **OD-7**: Minimum **15 characters** without MFA (or **8 characters** when changing password while MFA is enabled), maximum **128 characters** (256 bytes UTF-8), **no arbitrary composition rules** (no "must have uppercase + symbol" nagging), plus common/breached password check notice if rejected by server.
  - Visual design: A slim 3-segment progress bar + live single-line checklist (`15+ characters` with checkmark once met; `Passphrase tip: 4+ random words work great`). Never shows vague "Weak/Strong" guessing without telling the user the actual rule.
- **6-Digit TOTP / Code Input (`.otp-input`):**
  - Single accessible `<input type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6">` styled with wide monospace tracking (`letter-spacing: 0.35em`, centered `24px` font) rather than 6 separate `<input>` boxes that break screen readers, paste from password managers, and mobile autofill.
- **Turnstile Slot (`.ts-slot`):**
  - Pre-allocated `min-height: 66px` container with subtle skeleton shimmer while loading so Turnstile mount causes **0px CLS**.
  - On widget error/expiration: inline retry button (`Security check expired — Refresh check`) without clearing user-entered form fields.

### 4.4 Security Telemetry Rows & Cards (`.sec-row`, `.sess-row`, `.evt-row`)
- **Connected Account / Method Row (`.conn-row`):** `40px` provider icon tile, bold provider name, secondary status line (e.g., `Connected as @username · Verified` or `Not connected`), right-aligned action (`Connect` / `Disconnect` / `Set up`).
- **Session Row (`.sess-row`):** Device family icon (Desktop / Mobile / Tablet parsed from coarse `device_label`), device label + `Current session` green pill (`fd-badge--success`), monospace metadata line (`GB · Created 12 Dec · Active 3m ago · Expires in 23h`), auth method chips (`Google`, `Passkey`), and `Revoke` ghost/danger action.
- **Security Event Row (`.evt-row`):** Outcome dot (`success`, `failure`, `blocked`, `info`), human-readable event label (e.g., `Signed in with Discord`, `Password reset requested`, `Session revoked`), coarse location (`country`), and relative + exact UTC tooltip timestamp.

### 4.5 Step-Up Reauthentication Modal
Required whenever `AUTH_API_DESIGN.md` marks an endpoint `Recent` (customer, `10 min` window) or `Staff+StepUp` (staff, `5 min` window) and returns `403 reauthentication_required` (or proactively before submitting a high-risk action):
- Modal title: `Confirm it's you`
- Subtitle: Explains why (`To link Discord / change your email / grant staff roles, confirm your identity. This check stays valid for 10 minutes.`)
- Available methods fetched/known from session:
  1. **Passkey** (primary one-tap button if enrolled)
  2. **Authenticator code (TOTP)** (if enrolled)
  3. **Password** (if `hasPassword`)
  4. **Continue with Google / Discord** (`GET /auth/{provider}/start?intent=reauth&return_to=...`) for OAuth-only customers without passkey/password.
- On success (`204` from `POST /api/v2/auth/reauthenticate` or `POST /api/v2/admin/auth/step-up`), automatically retries the interrupted user action and shows a subtle `Verified for 10m` / `Step-up active (5m)` status pill.

---

## 5. Detailed Screen & Flow Specifications (All 13 Surfaces)

### 5.1 Sign In (`/auth`)
- **API:** `POST /api/v2/auth/login` (password), `POST /api/v2/auth/magic-link` (passwordless), `POST /api/v2/auth/mfa/verify` (partial session), or Passkey WebAuthn assertion.
- **Visual Hierarchy:**
  1. Segmented tab switch: `Sign in` | `Create account` (`role="tablist"`).
  2. Heading: `Welcome back` · Subtitle: `Sign in to access your library, orders, and downloads.`
  3. OAuth buttons (when `methods.discord` / `methods.google` are true) + Passkey button (when `methods.passkey` is true).
  4. Divider: `or with email` (or `or continue with email link` when `methods.password` is false).
  5. **Password mode (when `methods.password === true`):**
     - Email (`type="email"`, `autocomplete="username webauthn"`).
     - Password (`type="password"`, `autocomplete="current-password"`, `Show/Hide` toggle) + right-aligned `Forgot password?` link (`/account/forgot`).
     - `Remember me for 60 days` checkbox (maps to `remember: boolean`, matching OD-6 30d idle / 60d absolute). Hidden/disabled automatically if user enters an admin flow or on `/admin` login.
     - Turnstile widget (`action: "login"`).
     - Primary CTA: `Sign in` + subtle text link below: `Prefer a one-time email link? Send a magic link` (switches to magic-link panel).
  6. **Magic Link mode (launch default when `methods.password === false`, or toggled):**
     - Email input (`autocomplete="email"`).
     - `Keep me signed in on this device` checkbox (`remember`).
     - Turnstile widget (`action: "magic_link"`).
     - Primary CTA: `Send sign-in link`.
     - **Success state (`202`):** Replaces form cleanly with an envelope confirmation card (`Check your inbox`), masked hint (`If an active account exists for alex@..., we sent a sign-in link valid for 15 minutes.`), `Use a different email` back button, and `Resend link` button with a 60s cooldown timer.
- **Security & Anti-Enumeration UX:**
  - `401 invalid_credentials` displays one identical inline alert: *"Email or password is incorrect, or your email isn't verified yet. Check your inbox or reset your password."* Never reveals whether the email exists, is unverified, or is suspended (per [AUTH_API_DESIGN §4](AUTH_API_DESIGN.md#4-sign-in)).
  - If `next: "mfa"` is returned, transition immediately to `/auth/mfa` (§5.12).

### 5.2 Registration (`/auth?mode=register`)
- **API:** `POST /api/v2/auth/register` → always returns `202 { data: { status: "check_email" } }`.
- **Fields & Microcopy:**
  1. OAuth shortcuts at top (`Continue with Discord`, `Continue with Google`) with micro-caption: *Fastest setup — no password required.*
  2. `Display name` (`required`, 2–50 chars, helper: *Shown on reviews and support tickets*).
  3. `Username` (`optional`, 3–24 chars `[a-z0-9_]`, prefix `@` inside input, helper: *Optional public handle. Can be changed once every 30 days.*). Client-side format validation only—never pre-check availability live via an unauthenticated API that would leak usernames.
  4. `Email` (`required`, `autocomplete="email"`).
  5. `Password` (**rendered only when `methods.password === true`**, `minlength="15"`, `maxlength="128"`, `autocomplete="new-password"`, `Show/Hide` toggle, live OD-7 15-character meter). *Design decision:* Use a single password field with `Show/Hide` rather than duplicate `Confirm password` to reduce mobile friction while preventing typos via reveal toggle.
  6. Legal consent checkboxes (explicitly separate or clearly paired per `consent_records` schema):
     - `[ ]` *I agree to the [Terms of Service](/terms) and [Privacy Policy](/privacy)* (`acceptTerms: true, acceptPrivacy: true`, passing `termsVersion` & `privacyVersion` from config).
     - `[ ]` *Send me occasional product updates and major releases* (`optional`, default unchecked — future `marketing_email` consent).
  7. Turnstile widget (`action: "register"`).
  8. Primary CTA: `Create account`.
- **States:**
  - **Field validation error (`422`):** Per-field inline error under the invalid input (`fields.displayName`, `fields.username`, `fields.email`, `fields.password`, `fields.acceptTerms`).
  - **Success (`202 check_email`):** Enumeration-safe confirmation panel: *"Check your email to continue — If this address can be registered, we've sent a verification link valid for 24 hours. Already have an account? Check your inbox for sign-in options."* Includes `Resend verification email` button (calls `POST /api/v2/auth/verify-email/resend` with Turnstile) and `Back to sign in`.

### 5.3 Continue with Google & 5.4 Continue with Discord
- **Flow:** User clicks `Continue with Discord` (`/auth/discord/start?intent=login&return_to=...`) or `Continue with Google` (`/auth/google/start?intent=login&return_to=...`).
  - **Loading state:** Button shows spinner + `Redirecting to Discord…` / `Redirecting to Google…` (`aria-busy="true"`, disabled to prevent double-click OAuth state race). Records `fdm_last_login` in `localStorage` only after callback succeeds (not optimistically on click, fixing the current `auth.html` behavior).
- **Callback Error & Conflict States (`/auth?error=<code>`):**
  Map every generic code from [AUTH_API_DESIGN §4](AUTH_API_DESIGN.md#4-sign-in) to calm, actionable UI alerts (`role="alert"`)—never raw error query text (prevents reflected text spoofing):

| Query `error` Code | User-Facing Banner Title & Message | Recovery Action |
|---|---|---|
| `oauth_cancelled` | **Sign-in cancelled.** You cancelled authorization with the provider. No changes were made. | Focus returns to sign-in buttons |
| `oauth_failed` | **Could not complete sign-in.** The provider session expired or could not be verified. Please try again. | Retry OAuth or use email magic link |
| `account_exists_sign_in_first` | **An account already uses this email.** For your security, sign in with your existing method first, then connect this provider in Account settings. | Highlights Sign-in email/other provider; preserves return path |
| `identity_in_use` | **Provider account already linked.** This Google/Discord account is already connected to another FiveMDepot profile. | Link to Support if unexpected |
| `account_unavailable` | **Account unavailable.** This account cannot sign in right now. Contact support if you believe this is an error. | Link to `/contact` |

- **Unverified Provider Email State:** If a user creates an account via a provider whose email claim was missing or unverified, sign-in succeeds into a **restricted session** and displays a persistent warning banner at the top of `/account` and checkout: *"Verify your email address to unlock purchases, entitlements, and reviews."* with a `Verify email` CTA.

### 5.5 Email Verification (`/account/verify?t=...`)
- **Security rule ([architecture §4.1](PHASE4_AUTH_ARCHITECTURE.md#41-registration-with-email)):** `GET /account/verify?t=...` MUST NEVER consume the token on load (protects against Outlook SafeLinks / Gmail / Discord link-preview bots).
- **Layout:** Centered single-column verification card (`max-width: 460px`), `Referrer-Policy: no-referrer`, token stripped from URL bar via `history.replaceState` into memory on mount.
- **States:**
  1. **Ready to confirm (token present in query):**
     - Icon: Shield-mail mark in `--accent-soft`.
     - Heading: `Verify your email address`
     - Copy: `Click below to confirm your email and activate your FiveMDepot account.`
     - Primary button: `Verify my email` → `POST /api/v2/auth/verify-email` with `{ token }`.
  2. **Loading:** Button spinner `Verifying…`.
  3. **Success (`200` + session cookie):** Checkmark animation (static under reduced motion), heading `Email verified`, copy `Your account is active and ready for downloads and Tebex checkout.`, primary CTA `Go to my account` (or resumes `return_to` / pending free-product claim from `sessionStorage`).
  4. **Invalid / Expired / Already Used (`400 invalid_or_expired_token` or missing `t`):**
     - Warning icon, heading `This verification link has expired or been used`.
     - Embedded compact **Resend verification link** form (Email input + Turnstile widget + `Send a new link` → `POST /api/v2/auth/verify-email/resend` → `202` confirmation).
- **Dashboard Unverified Banner:** Any logged-in user with `emailVerified === false` sees a non-dismissible amber notice banner in `/account` and a disabled/gated checkout state explaining why verification is required.

### 5.6 Forgot Password (`/account/forgot`)
- **API:** `POST /api/v2/auth/password/forgot` (`email`, `turnstileToken`) → always `202`.
- **Layout:** Focused single card (`max-width: 432px`), `← Back to sign in` breadcrumb.
- **Copy & Edge-Case Guidance:**
  - Heading: `Reset your password`
  - Subtitle: `Enter your account email and we'll send a reset link valid for 30 minutes.`
  - Subtle note for social users: *Signed up with Discord or Google? You can also use a [one-time magic link](/auth?mode=magic) to sign in.*
  - Turnstile (`action: "forgot_password"`).
  - Primary CTA: `Send reset link`.
- **Success State (`202`):** Enumeration-safe card: *"Check your inbox — If an active, verified account matches that address, a 30-minute reset link is on the way. Requesting a new link invalidates previous ones."* Includes 60-second `Send again` cooldown.

### 5.7 Reset Password (`/account/reset?t=...`)
- **API:** `POST /api/v2/auth/password/reset` (`{ token, newPassword }`) → `204` (all sessions revoked, **no automatic login**).
- **Security UX:**
  - Prefetch-safe: `GET` renders the form; `POST` consumes the token only on submit.
  - `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, token removed from URL bar on mount.
- **Form:**
  - Heading: `Choose a new password`
  - Copy: `For your security, resetting your password signs you out of all active devices.`
  - `New password` input (`minlength="15"`, `maxlength="128"`, `autocomplete="new-password"`, `Show/Hide` toggle, OD-7 15-char meter + common/breached password error handling on `422`).
  - Primary CTA: `Update password`.
- **States:**
  - **Success (`204`):** Checkmark card: `Password updated` — *"All previous sessions have been signed out. Sign in with your new password (and your second factor if enabled)."* → Primary CTA: `Sign in` (`/auth`).
  - **Expired / Invalid (`400 invalid_or_expired_token`):** Clear state explaining 30-minute expiry / single-use rule with CTA `Request a new reset link` (`/account/forgot`).

### 5.8 Customer Profile (`/account/profile` or `/account?tab=profile`)
Reorganizes the current `settings` tab in [js/account.js](../../js/account.js) into three distinct, calm navigation sections inside the `.acct` shell (`Profile`, `Security & Sign-in`, `Active Sessions`, alongside `My Library`, `Orders`, `Wishlist`, `Support`):
- **Identity Header Card:**
  - Generated **initials avatar** (`64px` circle with `--fd-accent-grad`, per OD-16—no file upload until Phase 6 R2, no external OAuth image URLs). Small caption: *Custom avatars arrive in a future update.*
  - Display name, `@username` (if set), verified/unverified email pill (`Verified` green or `Unverified` amber), and **Account ID** (`users.id` UUID in monospace with a one-click `Copy ID` button—explicitly needed by [OAUTH_MANUAL_SETUP §10](OAUTH_MANUAL_SETUP.md#10-administrator-mfa-setup-after-phase-4h-is-on-the-protected-preview) for owner bootstrap and support).
- **Profile Form (`PATCH /api/v2/account/profile`):**
  - `Display name` (2–50 chars).
  - `Username` (`@` prefix, 3–24 chars `[a-z0-9_]`). Shows `Last changed ... · Next change available on <date>` and disables/warns if within the 30-day cooldown (`username_changed_at`).
  - `Save changes` button (dirty-state tracking so button activates only when modified).
- **Email Address Card (`POST /api/v2/account/email`):**
  - Shows current email + verification status.
  - `Change email` button → opens modal or inline drawer requiring **Step-up reauthentication** (`10 min` window).
  - Submits `{ newEmail }` → `202`: Shows pending state *"Verification sent to new@example.com. A security notice with a cancellation link was also sent to your current address. Confirming will sign out all devices."*
  - Landing page `/account/email-confirm?t=...`: Prefetch-safe POST confirmation (`POST /api/v2/account/email/confirm`) → `204` → redirects to `/auth` with success toast. *(Coordination note: see §10 regarding adding `POST /api/v2/account/email/cancel` in Phase 4G for the old-address cancellation link mentioned in [threat model §4](AUTH_SECURITY_THREAT_MODEL.md#4-tokens-and-expiry).)*

### 5.9 Connected Accounts (`/account/security` — Providers Panel)
- **API:** `GET /api/v2/account/identities`, `GET /auth/{provider}/start?intent=link&return_to=/account/security`, `DELETE /api/v2/account/identities/:provider`.
- **Row Layout (`.conn-list`):**
  - **Discord:** Shows Discord icon, `@provider_username` (and `linked_at` date), plus `Disconnect` or `Connect Discord` button.
  - **Google:** Shows Google icon, `email_at_link` (masked or full since owner is authenticated), `linked_at`, plus `Disconnect` or `Connect Google` button.
- **Guardrails & Edge Cases:**
  - Clicking `Connect` or `Disconnect` checks `reauthenticated_at`; if expired (`> 10 min`) or server returns `403 reauthentication_required`, opens the **Step-Up Modal** (§4.5) first.
  - **Last sign-in method protection (`409 last_sign_in_method`):** If disconnecting a provider would leave zero sign-in methods (no password, no passkey, no other provider) or leave an unverified email without recovery, disable the `Disconnect` button with an explanatory tooltip/caption (*"Add a password or connect another provider before disconnecting your only sign-in method."*), AND handle `409` gracefully if triggered.
  - **Conflict (`409 identity_in_use` on callback):** Displays inline error banner in Connected Accounts: *"That Discord/Google account is already linked to a different FiveMDepot user."*

### 5.10 Account Security (`/account/security`)
Organized into clear, scannable panels (`max-width: 720px`) without clutter:
1. **Password Panel (`POST /api/v2/account/password`):**
   - Shown when `methods.password` is enabled (or shows `Set a password` vs `Change password` based on `user.hasPassword`).
   - Requires Step-Up (`Recent` auth). Note shown clearly: *"Updating your password signs out all other active devices."*
2. **Passkeys & Two-Factor Panel (`GET/POST/DELETE /api/v2/account/passkeys`):**
   - For customers: optional at launch (rolled out after Phase 4H per [architecture §9](PHASE4_AUTH_ARCHITECTURE.md#9-recommended-deferrals)). When enabled, shows enrolled passkeys (`label`, `Created`, `Last used`, `Synced` pill if `backed_up === 1`), `Add a passkey` button (prompts for optional friendly label e.g. `MacBook Touch ID`, runs WebAuthn creation ceremony after Step-Up), and `Remove` with confirmation.
   - Note on password policy interaction (OD-7): If MFA is active, shows subtle badge *"MFA active — 8+ character passwords permitted"*.
3. **Security Notifications & Preferences (OD-17):**
   - Toggle: `Email me when a sign-in happens from a new device or country` (on by default for customers; locked `Always on for staff` for staff accounts).
4. **Recent Security Activity (`GET /api/v2/account/security-events`):**
   - Clean timeline/table of the last 50 events (`event`, `outcome` badge, `method`, `country`, timestamp). Empty state if none.
5. **Data & Privacy (Export & Account Deletion):**
   - **Export account data (`POST /api/v2/account/export`):** Explains JSON export contents (profile, linked providers, sessions, consents, security events), 1-per-24h limit. Requires Step-Up. Loading spinner → direct JSON download.
   - **Delete account (`POST /api/v2/account/deletion`):** Visually separated "Danger Zone" card with `--fd-danger` border tint. Requires Step-Up + typing `DELETE` (or account email) in a confirmation modal explaining the **14-day grace period** (OD-12), immediate session revocation, and legal retention of pseudonymous order/entitlement/audit records.
   - **Pending Deletion Banner:** If `status === 'pending_deletion'`, login/landing (`/account/deletion-cancel?t=...`) shows scheduled deletion date and a single `Cancel account deletion` action.

### 5.11 Active Sessions (`/account/sessions`)
- **API:** `GET /api/v2/account/sessions`, `DELETE /api/v2/account/sessions/:id`, `POST /api/v2/auth/logout-all`.
- **Visual Design:**
  - Header with summary count (`3 active sessions`) and secondary danger-ghost button `Sign out of all other devices` (or `Sign out everywhere` via `logout-all` with confirmation).
  - **Current Session Card (pinned at top):** Highlighted with subtle `--fd-success` left accent or `Current device` badge, showing auth methods used (e.g., `Google + Passkey`), `Signed in <date>`, `Last active <time>`, `Country: <ISO code>`, `Session type: Standard (24h idle / 7d max)` or `Remembered (30d idle / 60d max)`.
  - **Other Sessions List:** Each row shows device label, country code, auth method tags, created/last-seen timestamps, and `Revoke` button (`DELETE /api/v2/account/sessions/:id`, optimistic removal on `204` or toast on error).
  - **Empty State (only current session):** Calm confirmation card: *"Only this device is signed in. No other active sessions."*

### 5.12 Two-Factor Authentication (`/auth/mfa` & Staff Enrollment)
Covers both the **Sign-In MFA Challenge** and **MFA Enrollment**:
- **A. Partial-Session MFA Challenge (`/auth/mfa` or inline modal step):**
  - Reached when `POST /api/v2/auth/login` or OAuth returns `{ next: "mfa" }` (partial session where `mfa_verified_at` is `NULL`).
  - Minimal focused card: `Two-factor verification` · `Confirm your identity to finish signing in.`
  - **Adaptive factor selector:**
    1. **Passkey (Default if enrolled):** Prominent button `Verify with passkey` + automatic WebAuthn prompt option (with manual retry if dismissed).
    2. **Authenticator app (TOTP):** `6-digit code` input (`inputmode="numeric"`, `autocomplete="one-time-code"`), submits to `POST /api/v2/auth/mfa/verify` (`method: "totp"`).
    3. **Recovery code:** Toggle link `Use a recovery code instead` → monospace input (`xxxx-xxxx-xxxx`) (`method: "recovery"`). Warns *"Each recovery code can only be used once."*
  - Footer action: `Cancel and sign out` (`POST /api/v2/auth/logout` — clears partial session).
  - **Error handling:** `401` / invalid code shows clear inline error; after repeated failures (`429 rate_limited`), shows countdown cooldown timer.
- **B. Mandatory Staff MFA Setup Wizard (Phase 4H — OD-8):**
  - Guided 3-step progress indicator (`1. Primary Passkey` → `2. Backup Factor` → `3. Recovery Codes`):
    - **Step 1:** Enroll Passkey #1 (`Add passkey`, e.g., Windows Hello / Touch ID).
    - **Step 2:** Enroll either **Passkey #2** (hardware key / phone) OR **Authenticator App (TOTP)**:
      - TOTP screen (`POST /api/v2/admin/auth/totp/setup`): Clean QR code rendered locally via a small inline SVG generator (zero external QR image APIs that would leak the `otpauth://` secret!) + copyable Base32 manual secret in monospace + 6-digit confirmation input (`POST /api/v2/admin/auth/totp/confirm`).
    - **Step 3:** **10 Recovery Codes** (`shown once`): Crisp 2-column monospace grid, `Copy all`, `Download .txt`, and a mandatory checkbox `[ ] I have saved these recovery codes in a safe place` before closing.

### 5.13 Administrator Sign-In & Staff Security (`/admin` & `/admin/auth`)
Aligned with [AUTH_SECURITY_THREAT_MODEL §7](AUTH_SECURITY_THREAT_MODEL.md#7-administrator-security) and [OAUTH_MANUAL_SETUP §10](OAUTH_MANUAL_SETUP.md#10-administrator-mfa-setup-after-phase-4h-is-on-the-protected-preview):
- **Design Principle:** There is **no public "Admin Login" secret URL or separate password database** (preventing C2-style seeded backdoors). Staff sign in through the hardened identity flow, optionally fronted on production by Cloudflare Access (`Cf-Access-Jwt-Assertion`).
- **Entry & Gate States inside `/admin`:**
  1. **Unauthenticated:** Redirects to `/auth?next=%2Fadmin`. On `/auth` when `next` targets `/admin`, hide `Remember me` with an explicit subtle note: *"Administrator sessions expire after 30 minutes of inactivity (8 hours max)."*
  2. **Authenticated Customer (no `user_roles`):** Clean `403` access-denied panel inside `.adm-boot` (never leaks admin UI routes or data): *"Staff access required. You are signed in as <email>."* with `Return to my account` (`/account`) and `Sign out` buttons.
  3. **Staff Role Granted, Mandatory MFA Incomplete:** Instead of granting a staff session (`kind = 'staff'`), `/admin` renders a dedicated **Staff Security Setup Required** gate linking straight to the MFA Setup Wizard (§5.12B) so a newly promoted editor/support/admin cannot bypass mandatory MFA.
  4. **Customer Session Upgrading to Staff Session:** If signed in without MFA verification for staff privileges, presents the **Staff MFA Verification Gate** (`/auth/mfa`) requiring passkey or TOTP before `kind = 'staff'` is issued.
- **Staff Security Chrome & Step-Up UX inside `/admin`:**
  - **Topbar Session Indicator:** Subtle pill next to `.adm-user` showing role badge (`Owner` / `Admin` / `Editor` / `Support`), `MFA` shield icon, and idle/step-up status (e.g., `Step-up active · 4m` or `Re-verify for sensitive actions`).
  - **5-Minute Step-Up Modal (`POST /api/v2/admin/auth/step-up`):** Automatically intercepts `403 reauthentication_required` on sensitive writes (`roles.grant`, `users.ban`, `mfa.reset`, `orders.refund`, `catalogue.publish`, `totp.setup`, `recovery_codes`). Defaults to Passkey prompt with TOTP fallback.
  - **Staff Account & Audit Views (Phase 4H):**
    - **My Staff Security (`#/security`):** Manage enrolled passkeys, rotate TOTP, regenerate 10 recovery codes (with Step-Up), view active staff sessions.
    - **Users & Roles (`#/users`):** Search (`< 50` bytes), view role pills, grant/revoke roles (with last-owner protection error clarity & notice that all owners are emailed), suspend/ban/reactivate (with reason + immediate session revocation), `Revoke all sessions`, and Owner-only `Reset user MFA` modal with mandatory confirmation & audit warning.
    - **Security & Audit Log (`#/activity`):** Filterable table of `activity_log` writes showing actor, action, target, redacted diff, and timestamp.

---

## 6. Responsive Behavior Matrix

All breakpoints align with existing FiveMDepot media queries (`store.css`, `modern.css`, `design-system.css`, `pages.css`, `admin/app.css`):

| Viewport Tier | Width | Auth Shell (`/auth`, `/auth/mfa`, `/account/verify|reset`) | Customer Dashboard (`/account/*`) | Admin Shell (`/admin/*`) |
|---|---|---|---|---|
| **Desktop & 2K/4K** | `>= 1280px` (`>= 1800px` max `--container: 1520px–1800px`) | 50/50 split grid (`1fr 1fr`); left `.auth-art` with `AuthScene` canvas; right centered `432px` card with `48px` padding | `240px` sticky sidebar + `minmax(0, 1fr)` main column (`28px` gap); security panels `max-width: 720px`; 2-col session metadata | Fixed `248px` sidebar + `62px` topbar; multi-column user/audit tables; inline step-up indicator |
| **Laptop** | `1024px – 1279px` | 45/55 or 50/50 split (`minmax(380px, .9fr) 1fr`); `.auth-art` padding tightened to `36px`; card remains centered | `220px`–`240px` sticky sidebar; `4-col` stats wrap to `2x2` if needed | `248px` sidebar; `4-col` KPIs become `2x2` below `1100px` (`app.css`) |
| **Tablet** | `681px – 1023px` | Below `900px`: single column; `.auth-art` hidden (saves GPU/bandwidth); card elevated inside `.fd-card--raised` (`padding: 32px`, `max-width: 460px`, centered) | Below `1020px`: sidebar collapses into horizontal scrollable pill bar (`.acct-nav`, `grid-auto-flow: column`) | Below `900px`: sidebar becomes slide-over drawer + `.adm-scrim`; search collapses to icon button |
| **Mobile & Small Phone** | `<= 680px` (down to `360px` / `<= 400px`) | Full-bleed compact topbar (`58px`); card padding `24px 18px` (`18px 14px` at `<= 400px`); inputs `16px` font (prevents iOS auto-zoom); OAuth buttons `>= 48px` tall; Turnstile scales cleanly inside `320px+` | Horizontal scrollable tab strip with `44px` tap targets; `.conn-row` & `.sess-row` wrap action button onto full-width bottom row (`<= 640px`); modals become bottom-sheet-friendly (`margin-top: auto` or full-width) | Drawer menu; stacked single-column forms (`.row-2`, `.row-3` → `1fr`); `.tbl-wrap` horizontal scroll with sticky first column where needed; key-value grids stack `1fr` |

- **Touch Target Minimum:** Every interactive button, checkbox label, tab, `Show/Hide` toggle, and `Revoke` action has at least `44px × 44px` hit area on touch devices (`pointer: coarse`).

---

## 7. Dark Mode & Light Mode Parity

1. **Theme Persistence & Zero Flash:** Keep the inline-blocking head theme script pattern (migrated to an external tiny pre-paint script or CSP-hashed script in Phase 4I) reading `fivedepot_theme` and `fdm_accent` before first paint so switching pages never flashes white in dark mode or black in light mode.
2. **Auth Split-Panel Light Mode Fix:** Currently `.auth-art` assumes a dark background regardless of `[data-theme="light"]`. Keep the atmospheric night-city artwork panel dark/moody on the left split (which frames light-mode white cards cleanly with high contrast for white hero text), OR provide a clean subtle border separator (`1px solid var(--border)`) so the dark art panel looks intentional next to the `#f6f3f4` right surface.
3. **Turnstile & WebAuthn Parity:**
   - Pass `theme: document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'` into `turnstile.render(...)`, and re-render/reset when `#themeBtn` toggles theme.
4. **Error & Status Badges in Light Mode:**
   - Ensure `.form-msg` / `.notice.bad` / `.st-ok` / `.st-warn` / `.st-bad` use dark-ink foregrounds (`#b91c1c`, `#15803d`, `#92400e`) on soft tinted fills in `[data-theme="light"]` (mirroring `[data-theme="light"] .form-msg { color: #b91c1c; }` already started in `auth.html`).
5. **`meta[name="theme-color"]` Sync:** Update `<meta name="theme-color">` dynamically to `#09090c` (dark) or `#f6f3f4` (light) instead of the stale `#0a0e17`.

---

## 8. Accessibility & Keyboard Navigation Specification

- **WCAG 2.2 AA Baseline:** Minimum `4.5:1` contrast for normal text, `3:1` for large text and UI borders/icons, visible `:focus-visible` rings (`2px solid var(--accent-2)` + `--fd-ring`) on every focusable element.
- **Landmarks & Headings:** One `<h1>` per active view; logical heading order (`h1` → `h2` → `h3`); `<main>`, `<nav aria-label="...">`, `<header>`, and `<section aria-labelledby="...">`.
- **Tablist Pattern (`/auth` Sign in / Create account):**
  - `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`.
  - Support `ArrowLeft` / `ArrowRight` / `Home` / `End` between tabs in addition to `Tab`.
- **Form Validation & Live Announcements:**
  - Every input uses an explicit `<label>` or `aria-labelledby`.
  - Field errors bind via `aria-invalid="true"` and `aria-describedby="<id>-err"`.
  - Form-level error banners use `role="alert"` (`aria-live="assertive"`) and receive focus (or focus moves to the first invalid field).
  - Non-blocking status updates (clipboard copy, toast confirmations, cooldown timer completion) use `role="status"` (`aria-live="polite"`).
- **Modal & Step-Up Dialogs:**
  - `role="dialog"`, `aria-modal="true"`, `aria-labelledby`.
  - Full focus trap (`Tab` / `Shift+Tab` wraps inside modal), `Escape` closes (unless an irreversible WebAuthn/submit request is mid-flight, or cancels safely), and focus returns cleanly to the exact triggering button on close.
  - Background document marked `inert` while modal is open.
- **Password Toggle Accessibility:**
  - Button uses `type="button"`, `aria-pressed="true|false"`, and `aria-label="Show password"` / `"Hide password"` (never submits the form on `Enter`).
- **Reduced Motion (`@media (prefers-reduced-motion: reduce)`):**
  - Disables `AuthScene` animation loop (draws one static frame), disables `.btn-primary` sheen sweep, `.discord-signin` sheen, `.fx-ripple`, `.fx-halo`, and view-transition slides.

---

## 9. Cross-Cutting UI State Matrix

Every screen handles all four lifecycle states predictably and maps directly to [AUTH_API_DESIGN §8](AUTH_API_DESIGN.md#8-error-types):

| State / Condition | Visual & Behavioral Treatment |
|---|---|
| **Loading (Initial View)** | Height-matched `.skeleton` blocks (`0` CLS) for `/api/v2/auth/session`, `/account/profile`, `/account/identities`, `/account/sessions`, and `/admin` boot gate. |
| **Loading (Action / Ceremony)** | Submit button enters `disabled` + inline spinner + descriptive verb (`Signing in…`, `Sending link…`, `Waiting for security key…`, `Redirecting to Discord…`). Form inputs remain visible and preserved. |
| **Empty States** | Action-oriented `.empty` cards: No passkeys (*"Add a passkey for faster, phishing-resistant sign-in"* + `Add passkey`), No connected OAuth accounts, No other active sessions (*"Only this device is signed in"*), No security events yet. |
| **Success States** | Enumeration-safe `202` cards (`Check your inbox`), inline confirmation cards on verify/reset/email-confirm, `.toast.success` for quick mutations (profile saved, session revoked, provider unlinked), `Shown once` recovery-codes banner. |
| **`400 invalid_or_expired_token`** | Dedicated recovery card on `/account/verify`, `/account/magic`, `/account/reset`, `/account/email-confirm` with one-click resend or restart CTA—never a dead-end error string. |
| **`401 invalid_credentials`** | Single generic `role="alert"` banner on login; clears password field optionally or preserves focus on password without hinting account existence. |
| **`401 unauthenticated`** | Redirects to `/auth?next=<current_safe_path>` (or opens quick modal if user was browsing storefront). |
| **`403 forbidden` / `email_verification_required`** | Role denial screen in `/admin` with link to `/account`; email-verification gate shows inline `Verify your email` action + resend trigger. |
| **`403 reauthentication_required`** | Intercepted globally by client helper → opens **Step-Up Modal** (§4.5) and replays the pending request automatically upon completion. |
| **`403 turnstile_failed`** | Resets Turnstile widget (`turnstile.reset()`), shows *"Security check didn't complete. Please try again."* without wiping form fields. |
| **`409 last_sign_in_method` / `identity_in_use`** | Explains exact rule (*"Add another login method before disconnecting"* or *"Already linked to another account"*) with direct link to resolve. |
| **`419 csrf_failed`** | Automatic single transparent retry in `Store.v2` / `Admin.api` after refreshing `GET /api/v2/auth/session` (preserving existing `store.js` pattern); if retry also fails, prompts reload. |
| **`422 validation_failed`** | Maps `error.fields` keys to exact input `.bad` + `.err` messages and focuses the first invalid input. |
| **`429 rate_limited`** | Inline warning banner with live countdown (`Try again in 45s`) when returned on non-enumeration-sensitive routes (e.g., MFA verify, export). Silent `202` routes show normal `check_email` UI. |
| **`503` / Network Offline** | Calm retry banner: *"Could not reach FiveMDepot. Check your connection and try again."* preserving all typed form inputs. |

---

## 10. Coordination & Phase 4 Handoff Notes

1. **API Coordination Items Found During Design:**
   - **Email-change cancellation:** [AUTH_SECURITY_THREAT_MODEL §4](AUTH_SECURITY_THREAT_MODEL.md#4-tokens-and-expiry) notes that an `email_change` notice sent to the old address includes a cancellation link, whereas [AUTH_API_DESIGN §6](AUTH_API_DESIGN.md#6-account-customer-dashboard) currently lists `POST /api/v2/account/email` and `/confirm` without a `/cancel` route. Add `POST /api/v2/account/email/cancel` + `/account/email-cancel` prefetch-safe landing page in Phase 4G.
   - **Customer passkeys flag:** Include `passkey: boolean` inside `GET /api/v2/auth/session` `methods` (already sketched in [AUTH_API_DESIGN §2](AUTH_API_DESIGN.md#2-session-and-status)) so `/auth` and `/account/security` toggle passkey UI cleanly between Phase 4H (staff) and later customer rollout.
   - **Notification preference (OD-17):** `GET/PATCH /api/v2/account/profile` (or `/account/security-preferences`) should expose `notifyNewSignIn: boolean` so the Security tab toggle in §5.10 persists cleanly.
2. **Planned File Organization (Phase 4I — not created yet):**
   - Styles: `css/auth.css` (shared by `/auth*` and `/account/verify|reset|magic`), extensions in `css/pages.css` (account security/sessions/profile), extensions in `admin/app.css` (staff security header, MFA wizard, step-up modal).
   - Scripts: `js/auth.js` (replaces inline scripts in `auth.html`), `js/token-landing.js` (prefetch-safe POST landing handler for verify/magic/reset/email-confirm/deletion-cancel), updates to `js/store.js` (`v2` client + upgraded `.fd-auth` modal), `js/account.js`, and `admin/app.js` + `admin/pages/security.js`.
   - Policy updates required in Phase 4I: Add any new CSS/JS/HTML files to `PUBLIC_FILES` in [scripts/asset-policy.mjs](../../scripts/asset-policy.mjs), update `_headers` / `_redirects` in [scripts/asset-controls.mjs](../../scripts/asset-controls.mjs), and add `/auth`, `/auth/*`, `/account`, `/account/*`, `/admin*` to `assets.run_worker_first` in [wrangler.jsonc](../../wrangler.jsonc).
3. **Browser & Accessibility Verification Gate (Phase 4I / 4J):**
   - Test all 13 surfaces at `1440×900`, `1280×800`, `768×1024`, and `390×844` in both `dark` and `light` themes, `prefers-reduced-motion: reduce`, and keyboard-only navigation, plus CSP Report-Only violation checks and `0` CLS verification.
