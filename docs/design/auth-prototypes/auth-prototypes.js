/* ============================================================================
   FiveMDepot — Interactive Authentication UI/UX Prototype Engine
   Non-shipping static mockup only. Uses synthetic @example.invalid fixtures.
   Zero real network calls, zero localStorage secrets, zero external avatars.
   ============================================================================ */
(function () {
  'use strict';

  var SCREENS = [
    { id: 'auth-signin', label: '1. Sign In & Register' },
    { id: 'email-confirm', label: '2. Email Verify & Onboard' },
    { id: 'magic-consume', label: '3. Magic Link & Expired' },
    { id: 'interrupted-onboarding', label: '4. Interrupted Onboarding' },
    { id: 'oauth-errors', label: '5. OAuth Callbacks' },
    { id: 'account-profile', label: '6. Profile & Avatars' },
    { id: 'account-connected', label: '7. Connected Accounts' },
    { id: 'account-sessions', label: '8. Active Sessions' },
    { id: 'account-prefs-delete', label: '9. Notifications & Deletion' },
    { id: 'state-matrix', label: '10. States & Errors' }
  ];

  var OAUTH_SLUGS = {
    cancelled: {
      tone: 'info',
      title: 'Sign-in cancelled',
      body: 'You cancelled authorization with the provider. No account changes were made.'
    },
    invalid_request: {
      tone: 'warning',
      title: 'Invalid sign-in request',
      body: 'Start again in this browser using an available method.'
    },
    expired: {
      tone: 'warning',
      title: 'Sign-in session expired',
      body: 'Your sign-in window timed out before returning from the provider. Start again in this browser.'
    },
    try_again: {
      tone: 'danger',
      title: 'Could not complete sign-in',
      body: 'We could not verify the provider response right now. Please try again or use another available method.'
    },
    account_exists: {
      tone: 'warning',
      title: 'Account already exists',
      body: 'Sign in with your existing method first, then connect this provider from Account settings.'
    },
    identity_in_use: {
      tone: 'danger',
      title: 'Provider account already linked',
      body: 'This provider account is already connected to a different FiveMDepot account.'
    },
    already_linked: {
      tone: 'info',
      title: 'Provider already connected',
      body: 'This provider is already linked to your account.'
    },
    account_unavailable: {
      tone: 'danger',
      title: 'Account unavailable',
      body: 'This account cannot sign in right now. Contact support if you believe this is an error.'
    },
    signup_disabled: {
      tone: 'warning',
      title: 'New sign-ups are paused',
      body: 'New account registration is currently disabled. Existing accounts can still sign in with enabled methods.'
    },
    reauthenticate: {
      tone: 'warning',
      title: 'Fresh confirmation required',
      body: 'Your recent verification expired before connecting this provider. Confirm your identity again and retry.'
    },
    rate_limited: {
      tone: 'warning',
      title: 'Too many attempts',
      body: 'Wait 45 seconds before starting another sign-in attempt.'
    }
  };

  var MOCK = {
    user: {
      id: 'usr_01JFX9K2M7Q4P8R3T5W6Y8Z1A0',
      displayName: 'Alex Mercer',
      email: 'alex.mercer@example.invalid',
      emailVerified: true,
      pendingEmail: null,
      status: 'active',
      scheduledPurgeAt: '2026-12-28T11:30:00Z',
      notifyNewSignIn: true,
      isStaffPreview: false
    },
    sessions: [
      {
        id: 'sess_cur_89b41c2e',
        current: true,
        device: 'Windows 11 · Chrome Desktop',
        country: 'GB',
        method: 'Email link',
        createdAt: '2026-12-14 09:12 UTC',
        lastSeenAt: 'Active now',
        policy: '24h idle · 7d max'
      },
      {
        id: 'sess_mob_34d02f9a',
        current: false,
        device: 'iOS · Safari Mobile',
        country: 'GB',
        method: 'Google',
        createdAt: '2026-12-12 19:40 UTC',
        lastSeenAt: '2026-12-13 21:05 UTC',
        policy: '24h idle · 7d max'
      },
      {
        id: 'sess_tab_71a80e5d',
        current: false,
        device: 'macOS · Firefox Desktop',
        country: 'DE',
        method: 'Email link',
        createdAt: '2026-12-10 14:22 UTC',
        lastSeenAt: '2026-12-14 08:15 UTC',
        policy: '24h idle · 7d max'
      }
    ],
    identities: {
      google: { linked: true, detail: 'Connected · a***@example.invalid · Linked 10 Dec 2026' },
      discord: { linked: false, detail: 'Not connected' }
    }
  };

  var state = {
    screen: 'auth-signin',
    authTab: 'login',
    theme: 'dark',
    accent: 'crimson',
    viewport: 'responsive',
    providerMode: 'all', // all | google-only | discord-off | magic-only | none | session-error
    lifecycle: 'default', // default | loading | success | error
    verifyStep: 'ready', // ready | loading | onboard | consent-outdated | complete | expired
    magicStep: 'ready', // ready | loading | success | expired | used | cross-browser | rebind-sent
    interruptedMode: 'surviving', // surviving | lost-session | oauth-no-email
    oauthSlug: 'account_exists',
    freshProofOk: false,
    deletePending: false,
    emailChangeState: 'idle', // idle | pending-sent | confirm-landing | cancel-landing
    sessions: MOCK.sessions.map(function (s) { return Object.assign({}, s); }),
    identities: {
      google: Object.assign({}, MOCK.identities.google),
      discord: Object.assign({}, MOCK.identities.discord)
    },
    user: Object.assign({}, MOCK.user),
    lastFocused: null
  };

  var root = document.documentElement;
  var appEl = document.getElementById('protoApp');
  var tabsBarEl = document.getElementById('protoTabsBar');
  var viewportEl = document.getElementById('protoViewport');
  var stageEl = document.getElementById('protoStage');
  var liveEl = document.getElementById('protoLive');
  var toastEl = document.getElementById('protoToasts');

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initialsOf(name) {
    var clean = String(name || '').trim().replace(/\s+/g, ' ');
    if (!clean) return 'FD';
    var parts = clean.split(' ');
    if (parts.length >= 2) {
      return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
    }
    return Array.from(clean).slice(0, 2).join('').toUpperCase();
  }

  function announce(msg) {
    if (!liveEl) return;
    liveEl.textContent = '';
    setTimeout(function () { liveEl.textContent = msg; }, 20);
  }

  function toast(msg, tone) {
    if (!toastEl) return;
    var item = document.createElement('div');
    item.className = 'toast' + (tone ? ' toast--' + tone : '');
    item.setAttribute('role', 'status');
    item.textContent = msg;
    toastEl.appendChild(item);
    announce(msg);
    setTimeout(function () { item.remove(); }, 3400);
  }

  function methodsForMode() {
    switch (state.providerMode) {
      case 'google-only': return { google: true, discord: false, magicLink: false, signup: false, sessionError: false };
      case 'discord-off': return { google: true, discord: false, magicLink: true, signup: true, sessionError: false };
      case 'magic-only': return { google: false, discord: false, magicLink: true, signup: false, sessionError: false };
      case 'none': return { google: false, discord: false, magicLink: false, signup: false, sessionError: false };
      case 'session-error': return { google: false, discord: false, magicLink: false, signup: false, sessionError: true };
      default: return { google: true, discord: true, magicLink: true, signup: true, sessionError: false };
    }
  }

  function svgDiscord() {
    return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.32 4.37A19.8 19.8 0 0 0 15.38 2.8a13.9 13.9 0 0 0-.63 1.3 18.4 18.4 0 0 0-5.5 0 13.3 13.3 0 0 0-.64-1.3 19.7 19.7 0 0 0-4.94 1.53C.54 9.06-.31 13.62.11 18.12a19.9 19.9 0 0 0 6.06 3.07 14.7 14.7 0 0 0 1.3-2.12 12.9 12.9 0 0 1-2.04-.98l.5-.39a14.2 14.2 0 0 0 12.14 0l.5.39c-.65.39-1.33.71-2.04.98.37.75.81 1.46 1.3 2.12a19.8 19.8 0 0 0 6.06-3.07c.5-5.22-.84-9.74-3.57-13.75ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.96 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z"/></svg>';
  }

  function svgGoogle() {
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  }

  function svgCheck() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  }

  function svgAlert() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>';
  }

  function svgMail() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
  }

  function svgShield() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>';
  }

  function svgLock() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  }

  function topbarHtml() {
    return '<header class="auth-topbar">' +
      '<div class="auth-topbar-inner">' +
        '<a href="#mainContent" class="brand-logo">' +
          '<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40"><path d="M10 29V11l10 8 10-8v18" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
          '<span>FiveMDepot</span>' +
        '</a>' +
        '<div class="topbar-actions">' +
          '<span class="fd-badge fd-badge--warning">Prototype Mock</span>' +
          '<button type="button" class="btn btn-quiet" data-browse-store>Browse store</button>' +
          '<button type="button" class="theme-toggle" data-toggle-theme aria-label="Switch color theme">' +
            (state.theme === 'dark' ? 'Light theme' : 'Dark theme') +
          '</button>' +
        '</div>' +
      '</div>' +
    '</header>';
  }

  function authArtPanelHtml() {
    return '<section class="auth-art" aria-hidden="true">' +
      '<svg class="auth-skyline" viewBox="0 0 800 320" preserveAspectRatio="none">' +
        '<path d="M0 320V210h42v-48h34v48h26v-92h48v92h18v-135h56v135h22v-64h38v64h32v-165h62v165h24v-85h44v85h20v-120h52v120h28v-54h40v54h24v-145h58v145h30v-74h46v74h58v110H0Z" fill="rgba(255,255,255,0.06)"/>' +
      '</svg>' +
      '<div class="auth-art-content">' +
        '<span class="auth-kicker">FIVEMDEPOT IDENTITY</span>' +
        '<h2>Build your FiveM server with verified access.</h2>' +
        '<p>Passwordless-first sign-in, explicit onboarding consent, and session security built on Cloudflare Workers and D1.</p>' +
        '<ul class="auth-art-list">' +
          '<li>' + svgCheck() + '<span>Verified mailbox ownership before account activation</span></li>' +
          '<li>' + svgCheck() + '<span>Protected Google &amp; Discord sign-in with strict state checks</span></li>' +
          '<li>' + svgCheck() + '<span>Session controls, audit-safe recovery, and local initials avatars</span></li>' +
        '</ul>' +
      '</div>' +
    '</section>';
  }

  function turnstileHtml(isError, label) {
    return '<div class="ts-slot' + (isError ? ' is-error' : '') + '" role="group" aria-label="Security verification">' +
      '<div class="ts-left">' +
        '<span class="ts-box">' + (isError ? '!' : svgCheck()) + '</span>' +
        '<span>' + esc(label || (isError ? 'Security check expired — retry before submitting' : 'Managed security check ready (simulated)')) + '</span>' +
      '</div>' +
      '<div class="ts-brand"><strong>Turnstile</strong><br>Cloudflare Mock</div>' +
    '</div>';
  }

  // ---------- Screen 1: Sign In & Register ----------
  function socialButtons(m) {
    if (!m.discord && !m.google) return '';
    return '<div class="social-stack">' +
      (m.discord ? '<button type="button" class="sbtn sbtn-discord" data-oauth-start="discord">' + svgDiscord() + '<span>Continue with Discord</span></button>' : '') +
      (m.google ? '<button type="button" class="sbtn sbtn-google" data-oauth-start="google">' + svgGoogle() + '<span>Continue with Google</span></button>' : '') +
    '</div>';
  }

  function renderAuthSignin() {
    var m = methodsForMode();
    var anyMethod = m.google || m.discord || m.magicLink;
    var hasSocial = m.google || m.discord;

    var cardInner = '';
    if (state.lifecycle === 'loading') {
      cardInner = '<h1 class="sr-only">Loading sign-in options</h1><div aria-busy="true">' +
        '<div class="skeleton" style="height:48px;margin-bottom:20px"></div>' +
        '<div class="skeleton" style="height:28px;width:62%;margin-bottom:10px"></div>' +
        '<div class="skeleton" style="height:18px;width:85%;margin-bottom:22px"></div>' +
        '<div class="skeleton" style="height:50px;margin-bottom:10px"></div>' +
        '<div class="skeleton" style="height:50px;margin-bottom:18px"></div>' +
        '<div class="skeleton" style="height:46px;margin-bottom:14px"></div>' +
        '<div class="skeleton" style="height:66px;margin-bottom:16px"></div>' +
        '<div class="skeleton" style="height:48px"></div>' +
      '</div>';
    } else if (m.sessionError) {
      cardInner = '<h1>Could not load sign-in options</h1>' +
        '<p class="auth-sub">The authentication session service is temporarily unreachable.</p>' +
        '<div class="banner banner--danger" role="alert">' + svgAlert() +
          '<div class="banner-body"><strong>503 · Service unavailable</strong><span>Check your connection and retry. FiveMDepot never falls back to legacy sign-in paths.</span>' +
            '<div class="banner-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-retry-session>Retry loading</button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-browse-store>Browse store</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    } else {
      var tabs = '<div class="auth-tabs" role="tablist" aria-label="Authentication mode">' +
        '<button type="button" role="tab" id="tab-login" aria-controls="authPanel" aria-selected="' + (state.authTab === 'login') + '" tabindex="' + (state.authTab === 'login' ? '0' : '-1') + '">Sign in</button>' +
        '<button type="button" role="tab" id="tab-register" aria-controls="authPanel" aria-selected="' + (state.authTab === 'register') + '" tabindex="' + (state.authTab === 'register' ? '0' : '-1') + '">Create account</button>' +
      '</div>';

      var socialBlock = socialButtons(m);

      var unavailableNote = (!m.discord && m.google) || (!m.google && m.discord)
        ? '<div class="banner banner--info" role="status">' + svgAlert() + '<div class="banner-body"><strong>One provider is currently unavailable</strong><span>' + (!m.discord ? 'Discord sign-in is disabled in this environment.' : 'Google sign-in is disabled in this environment.') + ' Use another available method below.</span></div></div>'
        : '';

      if (state.authTab === 'login') {
        var loginBody = '';
        if (!anyMethod) {
          loginBody = '<div class="banner banner--warning" role="alert">' + svgAlert() +
            '<div class="banner-body"><strong>Sign-in is temporarily unavailable</strong><span>All authentication providers are currently disabled for maintenance. Existing sessions remain unaffected until expiry.</span>' +
              '<div class="banner-actions"><button type="button" class="btn btn-ghost btn-sm" data-browse-store>Return to store</button></div>' +
            '</div></div>';
        } else if (state.lifecycle === 'success') {
          loginBody = '<div class="banner banner--success" role="status">' + svgCheck() +
            '<div class="banner-body"><strong>Check your inbox</strong><span>If eligible, check your inbox for a sign-in link. Open it in this browser within 15 minutes.</span>' +
              '<div class="banner-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-reset-lifecycle>Use another email</button>' +
                '<button type="button" class="btn btn-ghost btn-sm" disabled>Resend in 60s</button>' +
              '</div>' +
            '</div></div>';
        } else {
          var loginError = state.lifecycle === 'error'
            ? '<div class="banner banner--danger" role="alert">' + svgAlert() + '<div class="banner-body"><strong>403 · Security check did not complete</strong><span>Complete the security check below and submit again. Use the default scenario to preview a completed check.</span></div></div>'
            : '';
          loginBody = loginError + unavailableNote + socialBlock +
            (hasSocial && m.magicLink ? '<div class="or-divider"><span>or continue with email link</span></div>' : '') +
            (m.magicLink
              ? '<form id="formMagicLogin">' +
                  '<div class="field">' +
                    '<label class="field-label" for="loginEmail">Email address</label>' +
                    '<input class="fd-input' + (state.lifecycle === 'error' ? ' bad' : '') + '" id="loginEmail" name="email" type="email" autocomplete="off" placeholder="you@example.invalid" value="alex.mercer@example.invalid" required aria-describedby="loginEmailHint">' +
                    '<span class="field-hint" id="loginEmailHint">Passwordless sign-in: we send a one-time link valid for 15 minutes. No password or persistent remember-me is active.</span>' +
                  '</div>' +
                  turnstileHtml(state.lifecycle === 'error') +
                  '<button type="submit" class="btn btn-primary btn-block btn-lg">Send sign-in link</button>' +
                '</form>'
              : '<p class="field-hint" style="margin-top:12px">Email magic links are disabled in this configuration. Use an enabled provider above.</p>');
        }
        cardInner = tabs +
          '<section id="authPanel" role="tabpanel" aria-labelledby="tab-login">' +
            '<h1>Welcome back</h1>' +
            '<p class="auth-sub">Sign in to manage your FiveMDepot account and active sessions.</p>' +
            loginBody +
          '</section>';
      } else {
        var regBody = '';
        if (!m.signup && !hasSocial) {
          regBody = '<div class="banner banner--warning" role="alert">' + svgAlert() +
            '<div class="banner-body"><strong>New account registration is disabled</strong><span>Sign-ups are currently closed in this environment.</span></div></div>';
        } else if (state.lifecycle === 'success') {
          regBody = '<div class="banner banner--success" role="status">' + svgCheck() +
            '<div class="banner-body"><strong>Check your email to continue</strong><span>If eligible, check your inbox for a confirmation link valid for 30 minutes. Display name and Terms/Privacy consent are collected after you verify your mailbox.</span>' +
              '<div class="banner-actions">' +
                '<button type="button" class="btn btn-secondary btn-sm" data-goto-screen="email-confirm">Preview verification landing</button>' +
                '<button type="button" class="btn btn-ghost btn-sm" data-reset-lifecycle>Back</button>' +
              '</div>' +
            '</div></div>';
        } else {
          var regErr = state.lifecycle === 'error'
            ? '<div class="banner banner--danger" role="alert">' + svgAlert() + '<div class="banner-body"><strong>422 · Fix the highlighted field</strong><span>Enter a valid email address before requesting a verification link.</span></div></div>'
            : '';
          regBody = regErr + unavailableNote +
            (hasSocial ? socialBlock + '<p class="field-hint" style="margin-top:8px">OAuth registration still requires verified mailbox proof and explicit Terms &amp; Privacy acceptance before activation.</p>' : '') +
            (hasSocial && m.signup ? '<div class="or-divider"><span>or start with email</span></div>' : '') +
            (m.signup
              ? '<form id="formRegister">' +
                  '<div class="field">' +
                    '<label class="field-label" for="regEmail">Email address</label>' +
                    '<input class="fd-input' + (state.lifecycle === 'error' ? ' bad' : '') + '" id="regEmail" name="email" type="email" autocomplete="off" placeholder="you@example.invalid" value="' + (state.lifecycle === 'error' ? 'not-an-email' : 'alex.mercer@example.invalid') + '" aria-invalid="' + (state.lifecycle === 'error') + '" aria-describedby="' + (state.lifecycle === 'error' ? 'regEmailErr ' : '') + 'regEmailHint" required>' +
                    (state.lifecycle === 'error' ? '<span class="field-err" id="regEmailErr">Enter a valid email address.</span>' : '') +
                    '<span class="field-hint" id="regEmailHint">Step 1 of 2: verify your mailbox first. You will choose your display name and review Terms &amp; Privacy after clicking the email link.</span>' +
                  '</div>' +
                  turnstileHtml(false) +
                  '<button type="submit" class="btn btn-primary btn-block btn-lg">Continue with email</button>' +
                '</form>'
              : '<div class="banner banner--info">' + svgAlert() + '<div class="banner-body"><strong>Email sign-up is paused</strong><span>Continue with an available provider above to begin verified onboarding.</span></div></div>');
        }
        cardInner = tabs +
          '<section id="authPanel" role="tabpanel" aria-labelledby="tab-register">' +
            '<h1>Create your account</h1>' +
            '<p class="auth-sub">Verified onboarding keeps every account bound to a confirmed mailbox.</p>' +
            regBody +
          '</section>';
      }
    }

    return topbarHtml() +
      '<main id="mainContent" class="auth-shell">' +
        authArtPanelHtml() +
        '<section class="auth-panel" aria-label="Authentication">' +
          '<div class="auth-card">' + cardInner + '</div>' +
        '</section>' +
      '</main>';
  }

  // ---------- Screen 2: Email Confirmation + Onboarding Completion ----------
  function renderEmailConfirm() {
    var step = state.verifyStep;
    if (state.lifecycle === 'loading') step = 'loading';
    if (state.lifecycle === 'error' && step === 'ready') step = 'expired';
    if (state.lifecycle === 'success' && step === 'ready') step = 'onboard';

    var body = '';
    if (step === 'ready') {
      body = '<div class="state-icon state-icon--accent">' + svgMail() + '</div>' +
        '<h1>Verify your email address</h1>' +
        '<p class="auth-sub">Confirm your mailbox in this browser to start onboarding. Automated link scanners never trigger activation on page load.</p>' +
        '<div class="banner banner--info">' + svgShield() +
          '<div class="banner-body"><strong>Prefetch-safe fragment handling</strong><span>Design only. A future page would clear the token fragment and wait for your confirmation. This preview reads no tokens.</span></div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-block btn-lg" data-verify-confirm>Verify my email</button>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-set-verify="expired">Preview expired link</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-set-verify="onboard">Jump to onboarding form</button>' +
        '</div>';
    } else if (step === 'loading') {
      body = '<div aria-busy="true">' +
        '<div class="state-icon state-icon--accent"><span class="spinner"></span></div>' +
        '<h1>Verifying your email…</h1>' +
        '<p class="auth-sub">Checking your browser-bound confirmation token.</p>' +
        '<div class="skeleton" style="height:48px"></div>' +
      '</div>';
    } else if (step === 'onboard' || step === 'consent-outdated') {
      var outdatedBanner = step === 'consent-outdated'
        ? '<div class="banner banner--warning" role="alert">' + svgAlert() + '<div class="banner-body"><strong>409 · Terms or Privacy Policy updated</strong><span>The document version changed while you were completing onboarding. Review the updated versions below and submit again.</span></div></div>'
        : '<div class="banner banner--success" role="status">' + svgCheck() + '<div class="banner-body"><strong>Email verified · Restricted onboarding session</strong><span>No provider attached (adoptedProvider = null). Complete your profile and legal acknowledgements to activate your account.</span></div></div>';
      body = '<span class="fd-badge fd-badge--warning" style="margin-bottom:12px">Onboarding · 15m idle / 1h max</span>' +
        '<h1>Complete your account</h1>' +
        '<p class="auth-sub">Verification alone does not activate your account. Confirm your display name and current policies below.</p>' +
        outdatedBanner +
        '<form id="formOnboard">' +
          '<div class="field">' +
            '<label class="field-label" for="onboardName">Display name</label>' +
            '<input class="fd-input" id="onboardName" name="displayName" maxlength="200" value="Alex Mercer" required aria-describedby="onboardNameHint">' +
            '<span class="field-hint" id="onboardNameHint">1–50 characters. Shown on your account profile and support requests. No public @username required.</span>' +
          '</div>' +
          '<label class="check-row"><input type="checkbox" name="acceptTerms" required><span>I accept the <a href="#terms" data-mock-doc="Terms">Terms of Service</a> <span class="mono">(v2026-12-01)</span></span></label>' +
          '<label class="check-row"><input type="checkbox" name="acknowledgePrivacy" required><span>I acknowledge the <a href="#privacy" data-mock-doc="Privacy">Privacy Policy</a> <span class="mono">(v2026-12-01)</span></span></label>' +
          '<button type="submit" class="btn btn-primary btn-block btn-lg" style="margin-top:12px">Activate account</button>' +
        '</form>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-set-verify="consent-outdated">Simulate 409 consent_outdated</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-set-verify="ready">Reset step</button>' +
        '</div>';
    } else if (step === 'complete') {
      body = '<div class="state-icon state-icon--success">' + svgCheck() + '</div>' +
        '<h1>Email verified. Continue to your account.</h1>' +
        '<p class="auth-sub">Your onboarding consent was recorded and your session was rotated to an active customer session.</p>' +
        '<div class="meta-strip">' +
          '<div class="meta-cell"><small>Account state</small><b>Active customer</b></div>' +
          '<div class="meta-cell"><small>Session policy</small><b>24h idle · 7d max</b></div>' +
        '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary btn-lg" data-goto-screen="account-profile">Go to my account</button>' +
          '<button type="button" class="btn btn-ghost" data-set-verify="ready">Replay flow</button>' +
        '</div>';
    } else {
      body = '<div class="state-icon state-icon--warning">' + svgAlert() + '</div>' +
        '<h1>This verification link has expired or been used</h1>' +
        '<p class="auth-sub">For your security, verification links are single-use, expire after 30 minutes, and are bound to the browser that requested them.</p>' +
        '<div class="banner banner--warning">' + svgAlert() +
          '<div class="banner-body"><strong>400 · invalid_or_expired_token</strong><span>Request a fresh link from sign-up, or start cross-browser recovery if you opened this link on a different device.</span></div>' +
        '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary" data-goto-screen="auth-signin" data-register>Request a new link</button>' +
          '<button type="button" class="btn btn-secondary" data-goto-screen="interrupted-onboarding" data-lost>Recovery options</button>' +
          '<button type="button" class="btn btn-ghost" data-set-verify="ready">Back to ready state</button>' +
        '</div>';
    }

    return topbarHtml() +
      '<main id="mainContent" class="center-shell">' +
        '<section class="auth-card auth-card--wide" aria-label="Email verification">' + body + '</section>' +
      '</main>';
  }

  // ---------- Screen 3: Magic Link Consume & Expired / Invalid Links ----------
  function renderMagicConsume() {
    var step = state.magicStep;
    if (state.lifecycle === 'loading') step = 'loading';
    if (state.lifecycle === 'error' && step === 'ready') step = 'expired';
    if (state.lifecycle === 'success' && step === 'ready') step = 'success';

    var body = '';
    if (step === 'ready') {
      body = '<div class="state-icon state-icon--accent">' + svgMail() + '</div>' +
        '<h1>Confirm sign-in</h1>' +
        '<p class="auth-sub">Complete your passwordless sign-in in this browser. Link previews never consume your one-time sign-in link.</p>' +
        '<button type="button" class="btn btn-primary btn-block btn-lg" data-magic-consume>Continue to sign in</button>';
    } else if (step === 'loading') {
      body = '<div aria-busy="true"><div class="state-icon state-icon--accent"><span class="spinner"></span></div>' +
        '<h1>Signing you in…</h1><p class="auth-sub">Validating your single-use link and issuing a fresh session.</p>' +
        '<div class="skeleton" style="height:48px"></div></div>';
    } else if (step === 'success') {
      body = '<div class="state-icon state-icon--success">' + svgCheck() + '</div>' +
        '<h1>Signed in</h1>' +
        '<p class="auth-sub">Your one-time link was verified and a new customer session is active.</p>' +
        '<button type="button" class="btn btn-primary btn-block btn-lg" data-goto-screen="account-profile">Continue to my account</button>';
    } else if (step === 'cross-browser') {
      body = '<div class="state-icon state-icon--warning">' + svgShield() + '</div>' +
        '<h1>Opened in a different browser</h1>' +
        '<p class="auth-sub">This link was requested in another browser or after cookies were cleared. Request a fresh link bound to this browser instead.</p>' +
        turnstileHtml(false, 'Recovery security check ready (simulated)') +
        '<button type="button" class="btn btn-primary btn-block btn-lg" data-magic-rebind>Request a fresh link for this browser</button>';
    } else if (step === 'rebind-sent') {
      body = '<div class="state-icon state-icon--info">' + svgMail() + '</div>' +
        '<h1>Recovery request received</h1>' +
        '<p class="auth-sub">If eligible, check your inbox for a fresh link. Open it in this browser.</p>' +
        '<button type="button" class="btn btn-ghost btn-block" data-set-magic="ready">Back to ready state</button>';
    } else {
      var title = step === 'used' ? 'This sign-in link has already been used' : 'This sign-in link has expired or is invalid';
      body = '<div class="state-icon state-icon--danger">' + svgAlert() + '</div>' +
        '<h1>' + title + '</h1>' +
        '<p class="auth-sub">Sign-in links expire after 15 minutes and can only be used once. Request a new link to continue.</p>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary" data-goto-screen="auth-signin">Request new sign-in link</button>' +
          '<button type="button" class="btn btn-ghost" data-set-magic="ready">Reset preview</button>' +
        '</div>';
    }

    var switcher = '<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);display:flex;gap:6px;flex-wrap:wrap">' +
      '<span class="field-hint" style="width:100%">Preview link state:</span>' +
      ['ready', 'expired', 'used', 'cross-browser', 'success'].map(function (k) {
        return '<button type="button" class="btn btn-ghost btn-sm" data-set-magic="' + k + '"' + (step === k ? ' aria-pressed="true" style="border-color:var(--accent)"' : '') + '>' + k + '</button>';
      }).join('') +
    '</div>';

    return topbarHtml() +
      '<main id="mainContent" class="center-shell">' +
        '<section class="auth-card auth-card--wide" aria-label="Magic link landing">' + body + switcher + '</section>' +
      '</main>';
  }

  // ---------- Screen 4: Interrupted Onboarding Recovery ----------
  function renderInterruptedOnboarding() {
    var mode = state.interruptedMode;
    var content = '';
    if (mode === 'surviving') {
      content = '<span class="fd-badge fd-badge--warning" style="margin-bottom:12px">Restricted Session · Active</span>' +
        '<h1>Resume your onboarding</h1>' +
        '<p class="auth-sub">You already verified your email in this browser, but closed the tab before accepting Terms &amp; Privacy. Continue below without re-verifying.</p>' +
        '<div class="meta-strip">' +
          '<div class="meta-cell"><small>Restricted session</small><b>12m idle · 44m max left</b></div>' +
          '<div class="meta-cell"><small>Onboarding window</small><b>23h 18m remaining</b></div>' +
        '</div>' +
        '<div class="banner banner--info">' + svgAlert() +
          '<div class="banner-body"><strong>No automatic provider merging</strong><span>If you started with OAuth separately, it was not auto-linked here. You can explicitly connect providers in Account settings after finishing onboarding.</span></div>' +
        '</div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary btn-lg" data-goto-screen="email-confirm" data-force-onboard>Continue onboarding</button>' +
          '<button type="button" class="btn btn-ghost" data-goto-screen="auth-signin">Sign out and start over</button>' +
        '</div>';
    } else if (mode === 'lost-session') {
      content = '<span class="fd-badge fd-badge--danger" style="margin-bottom:12px">Session Lost · Cross-Browser Recovery</span>' +
        '<h1>Recover interrupted onboarding</h1>' +
        '<p class="auth-sub">Your restricted onboarding session expired or was opened in a different browser. Fresh mailbox proof in this browser is mandatory to continue.</p>' +
        '<div class="banner banner--warning">' + svgShield() +
          '<div class="banner-body"><strong>Neutral recovery boundary</strong><span>If the response was lost, check session status before doing anything else. Do not resubmit a consumed link. This preview assumes an eligible unused proof for rebind. Delivery is unconfirmed.</span></div>' +
        '</div>' +
        turnstileHtml(false, 'Recovery verification ready (simulated)') +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary" data-toast-msg="Neutral 202 returned. Check your inbox if this proof is eligible for recovery.">Request fresh link in this browser</button>' +
          '<button type="button" class="btn btn-ghost" data-goto-screen="auth-signin">Start over from sign in</button>' +
        '</div>';
    } else {
      content = '<span class="fd-badge fd-badge--warning" style="margin-bottom:12px">OAuth Subject · Verified Email Required</span>' +
        '<h1>Verify an email address in this browser</h1>' +
        '<p class="auth-sub">New provider sign-ups require independent mailbox verification, even with a verified provider email. Prove ownership of an email address in this browser to continue onboarding.</p>' +
        '<form id="formOauthEmailProof">' +
          '<div class="field">' +
            '<label class="field-label" for="oauthProofEmail">Email address</label>' +
            '<input class="fd-input" id="oauthProofEmail" type="email" value="alex.mercer@example.invalid" required>' +
            '<span class="field-hint">If eligible, open the confirmation link in this browser. No existing account is merged automatically.</span>' +
          '</div>' +
          turnstileHtml(false) +
          '<button type="submit" class="btn btn-primary btn-block btn-lg">Send verification link</button>' +
        '</form>';
    }

    var switcher = '<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);display:flex;gap:8px;flex-wrap:wrap">' +
      '<span class="field-hint" style="width:100%">Interrupted onboarding scenario:</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-set-interrupted="surviving">Surviving restricted session</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-set-interrupted="lost-session">Lost session / Cross-browser</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-set-interrupted="oauth-no-email">OAuth without verified email</button>' +
    '</div>';

    return topbarHtml() +
      '<main id="mainContent" class="center-shell">' +
        '<section class="auth-card auth-card--wide" aria-label="Interrupted onboarding recovery">' + content + switcher + '</section>' +
      '</main>';
  }

  // ---------- Screen 5: OAuth Callback Errors ----------
  function renderOauthErrors() {
    var info = OAUTH_SLUGS[state.oauthSlug] || OAUTH_SLUGS.try_again;
    var pills = Object.keys(OAUTH_SLUGS).map(function (slug) {
      return '<button type="button" class="btn btn-ghost btn-sm" data-oauth-slug="' + slug + '"' +
        (state.oauthSlug === slug ? ' style="border-color:var(--accent);background:var(--accent-soft)"' : '') + '>' + slug + '</button>';
    }).join('');

    return topbarHtml() +
      '<main id="mainContent" class="auth-shell">' +
        authArtPanelHtml() +
        '<section class="auth-panel" aria-label="OAuth callback error handling">' +
          '<div class="auth-card auth-card--wide">' +
            '<h1>Sign in to FiveMDepot</h1>' +
            '<p class="auth-sub">Callback query <span class="mono">?error=' + esc(state.oauthSlug) + '</span> maps strictly to an allowlisted message. Arbitrary text is ignored.</p>' +
            '<div class="banner banner--' + info.tone + '" role="alert">' + svgAlert() +
              '<div class="banner-body"><strong>' + esc(info.title) + '</strong><span>' + esc(info.body) + '</span></div>' +
            '</div>' +
            socialButtons(methodsForMode()) +
            '<button type="button" class="btn btn-ghost" data-goto-screen="auth-signin">Back to sign in</button>' +
            '<div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border)">' +
              '<p class="field-hint" style="margin-bottom:10px">Inspect mapped <span class="mono">/auth?error=&lt;slug&gt;</span> states:</p>' +
              '<div style="display:flex;flex-wrap:wrap;gap:6px">' + pills + '</div>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</main>';
  }

  // ---------- Shared Account Shell ----------
  function accountShell(activeScreen, mainHtml) {
    var ini = initialsOf(state.user.displayName);
    var navItems = [
      { id: 'account-profile', label: 'Profile & Avatars' },
      { id: 'account-connected', label: 'Connected Accounts' },
      { id: 'account-sessions', label: 'Active Sessions' },
      { id: 'account-prefs-delete', label: 'Notifications & Deletion' }
    ];
    return topbarHtml() +
      '<main id="mainContent" class="page-wrap">' +
        '<div class="acct">' +
          '<nav class="acct-nav" aria-label="Account sections">' +
            '<div class="acct-nav-who">' +
              '<span class="fd-avatar fd-avatar--sm" aria-hidden="true">' + esc(ini) + '</span>' +
              '<div style="min-width:0"><strong>' + esc(state.user.displayName) + '</strong><small>' + esc(state.user.email) + '</small></div>' +
            '</div>' +
            navItems.map(function (it) {
              return '<button type="button" class="acct-nav-btn" data-goto-screen="' + it.id + '"' +
                (activeScreen === it.id ? ' aria-current="page"' : '') + '>' + esc(it.label) + '</button>';
            }).join('') +
            '<button type="button" class="acct-nav-btn" data-goto-screen="auth-signin">Sign out</button>' +
          '</nav>' +
          '<section class="acct-main">' + mainHtml + '</section>' +
        '</div>' +
      '</main>';
  }

  // ---------- Screen 6: Account Profile & Initials Avatars ----------
  function renderAccountProfile() {
    var ini = initialsOf(state.user.displayName);
    var emailBlock = '';
    if (state.emailChangeState === 'pending-sent') {
      emailBlock = '<div class="banner banner--info" role="status">' + svgMail() +
        '<div class="banner-body"><strong>Email change pending</strong><span>Check the new mailbox for a confirmation link. A cancellation link may arrive at <span class="mono">' + esc(state.user.email) + '</span>. Confirming revokes all active sessions.</span>' +
          '<div class="banner-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-email-state="confirm-landing">Simulate confirmation POST</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-email-state="cancel-landing">Simulate cancellation POST</button>' +
            '<button type="button" class="btn btn-quiet" data-email-state="idle">Reset</button>' +
          '</div>' +
        '</div></div>';
    } else if (state.emailChangeState === 'confirm-landing') {
      emailBlock = '<div class="banner banner--success" role="status">' + svgCheck() +
        '<div class="banner-body"><strong>/account/email-confirm · New address confirmed</strong><span>Prefetch-safe POST completed. Your email was updated and all previous sessions were signed out.</span>' +
          '<div class="banner-actions"><button type="button" class="btn btn-ghost btn-sm" data-email-state="idle">Return to profile</button></div>' +
        '</div></div>';
    } else if (state.emailChangeState === 'cancel-landing') {
      emailBlock = '<div class="banner banner--warning" role="status">' + svgShield() +
        '<div class="banner-body"><strong>/account/email-cancel · Pending change cancelled</strong><span>Illustrative result after explicit confirmation from your existing mailbox. Cancellation design is pending.</span>' +
          '<div class="banner-actions"><button type="button" class="btn btn-ghost btn-sm" data-email-state="idle">Return to profile</button></div>' +
        '</div></div>';
    }

    var main = '<div class="acct-header"><h1>Account profile</h1><p>Manage your display identity, local initials avatar, and verified email address.</p></div>' +
      '<div class="panel panel-pad">' +
        '<div class="identity-card">' +
          '<div class="identity-who">' +
            '<span class="fd-avatar fd-avatar--lg" id="liveAvatarPreview" aria-label="Initials avatar for ' + esc(state.user.displayName) + '">' + esc(ini) + '</span>' +
            '<div class="identity-meta">' +
              '<div class="identity-name-row"><h2>' + esc(state.user.displayName) + '</h2>' +
                '<span class="fd-badge fd-badge--success">Verified email</span>' +
              '</div>' +
              '<span class="sec-meta mono">ID: ' + esc(state.user.id) + '</span>' +
              '<span class="field-hint">OD-16: Initials avatars are generated locally with zero external avatar requests.</span>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-copy-id>Copy ID</button>' +
        '</div>' +
        '<div class="avatar-gallery" aria-label="Initials avatar variations">' +
          '<div class="avatar-sample"><span class="fd-avatar fd-avatar--sm" aria-hidden="true">' + esc(ini) + '</span><div><span>' + esc(state.user.displayName) + '</span><small>Active accent</small></div></div>' +
          '<div class="avatar-sample"><span class="fd-avatar fd-avatar--sm fd-avatar--emerald" aria-hidden="true">KV</span><div><span>Kairo Vance</span><small>Two-word name</small></div></div>' +
          '<div class="avatar-sample"><span class="fd-avatar fd-avatar--sm fd-avatar--indigo" aria-hidden="true">NY</span><div><span>Nyx</span><small>Single-word name</small></div></div>' +
          '<div class="avatar-sample"><span class="fd-avatar fd-avatar--sm fd-avatar--amber" aria-hidden="true">TD</span><div><span>Tanvir D.</span><small>Support staff</small></div></div>' +
        '</div>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="panel-head"><h2>Display details</h2></div>' +
        '<form class="panel-pad" id="formProfile">' +
          '<div class="field">' +
            '<label class="field-label" for="profDisplayName">Display name</label>' +
            '<input class="fd-input" id="profDisplayName" name="displayName" maxlength="200" value="' + esc(state.user.displayName) + '" required>' +
            '<span class="field-hint">Edit to see the local initials avatar update live.</span>' +
          '</div>' +
          '<button type="submit" class="btn btn-primary btn-sm">Save display name</button>' +
        '</form>' +
      '</div>' +
      '<div class="panel">' +
        '<div class="panel-head"><h2>Email address</h2><span class="fd-badge fd-badge--success">Verified</span></div>' +
        '<div class="panel-pad" style="display:grid;gap:14px">' +
          emailBlock +
          '<div class="field" style="margin-bottom:0">' +
            '<label class="field-label" for="profEmail">Primary email</label>' +
            '<input class="fd-input" id="profEmail" value="' + esc(state.user.email) + '" readonly aria-readonly="true">' +
            '<span class="field-hint">Changing your email requires fresh reauthentication, confirmation at the new address, and notifies the current address with a cancel link.</span>' +
          '</div>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-open-email-modal>Change email address</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    return accountShell('account-profile', main);
  }

  // ---------- Screen 7: Connected Accounts ----------
  function renderAccountConnected() {
    var m = methodsForMode();
    var g = state.identities.google;
    var d = state.identities.discord;
    var linkedCount = (g.linked && m.google ? 1 : 0) + (d.linked && m.discord ? 1 : 0);
    // In passwordless mode, verified email magic link remains an active method when magicLink is enabled;
    // simulate last-method block when only 1 provider is linked and magicLink is unavailable.
    var canUnlink = linkedCount > 1 || m.magicLink;

    var proofBanner = state.freshProofOk
      ? '<div class="banner banner--success">' + svgCheck() + '<div class="banner-body"><strong>Simulated action-specific reauthentication available</strong><span>Choose a provider and confirm that specific action. A general mailbox check is insufficient.</span></div></div>'
      : '<div class="banner banner--warning" role="alert">' + svgAlert() + '<div class="banner-body"><strong>403 · Reauthenticate for this action</strong><span>A recent session or general mailbox check alone cannot authorize linking.</span><div class="banner-actions"><button type="button" class="btn btn-primary btn-sm" data-toggle-proof>Preview reauthentication</button></div></div></div>';

    var conflictBanner = state.lifecycle === 'error' && m.discord
      ? '<div class="banner banner--danger" role="alert">' + svgAlert() + '<div class="banner-body"><strong>409 · Provider already linked elsewhere</strong><span>That Discord account is already connected to another FiveMDepot profile. No other account details are exposed.</span></div></div>'
      : '';

    function row(key, name, icoClass, iconSvg, linked, detail, enabled) {
      var actionBtn = '';
      if (!enabled) {
        actionBtn = '<button type="button" class="btn btn-ghost btn-sm" disabled>Unavailable</button>';
      } else if (linked) {
        actionBtn = '<button type="button" class="btn btn-ghost btn-sm" data-unlink-provider="' + key + '"' + (!canUnlink || !state.freshProofOk ? ' disabled' : '') + '>Disconnect</button>';
      } else {
        actionBtn = '<button type="button" class="btn btn-secondary btn-sm" data-link-provider="' + key + '"' + (!state.freshProofOk ? ' disabled' : '') + '>Connect ' + name + '</button>';
      }
      var statusNote = !enabled
        ? 'Provider temporarily disabled in environment configuration'
        : detail;
      var blockHint = enabled && linked && !canUnlink
        ? '<span class="field-err">Blocked (409 last_sign_in_method): Enable email link recovery or connect another provider before disconnecting your only sign-in method.</span>'
        : '';

      return '<div class="sec-row">' +
        '<span class="sec-ico ' + icoClass + '">' + iconSvg + '</span>' +
        '<div class="sec-body">' +
          '<div class="sec-title-line"><b>' + name + '</b>' +
            (linked ? '<span class="fd-badge fd-badge--success">Connected</span>' : '<span class="fd-badge">' + (enabled ? 'Not linked' : 'Unavailable') + '</span>') +
          '</div>' +
          '<span class="sec-meta">' + esc(statusNote) + '</span>' +
          blockHint +
        '</div>' +
        '<div class="sec-actions">' + actionBtn + '</div>' +
      '</div>';
    }

    var main = '<div class="acct-header"><h1>Connected accounts</h1><p>Manage OAuth providers linked to your FiveMDepot identity. Linking never happens automatically by email match.</p></div>' +
      proofBanner +
      conflictBanner +
      '<div class="panel panel-pad">' +
        '<div class="row-list">' +
          row('google', 'Google', 'sec-ico--google', svgGoogle(), g.linked, g.detail, m.google) +
          row('discord', 'Discord', 'sec-ico--discord', svgDiscord(), d.linked, d.detail, m.discord) +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">' +
          '<button type="button" class="btn btn-ghost btn-sm" data-toggle-proof>' + (state.freshProofOk ? 'Simulate expired >10m proof' : 'Preview action-specific reauthentication') + '</button>' +
        '</div>' +
      '</div>';

    return accountShell('account-connected', main);
  }

  // ---------- Screen 8: Active Sessions ----------
  function renderAccountSessions() {
    if (!state.sessions.length) {
      return topbarHtml() + '<main id="mainContent" class="center-shell"><section class="auth-card">' +
        '<h1>Signed out on all devices</h1><button type="button" class="btn btn-primary" data-goto-screen="auth-signin">Sign in again</button></section></main>';
    }
    var rows = state.sessions.map(function (s) {
      return '<div class="sec-row' + (s.current ? ' sec-row--current' : '') + '">' +
        '<div class="sec-body">' +
          '<div class="sec-title-line">' +
            '<b>' + esc(s.device) + '</b>' +
            (s.current ? '<span class="fd-badge fd-badge--success">Current session</span>' : '') +
            '<span class="fd-badge">' + esc(s.method) + '</span>' +
          '</div>' +
          '<span class="sec-meta mono">ID: ' + esc(s.id) + ' · Country: ' + esc(s.country) + ' · ' + esc(s.policy) + '</span>' +
          '<span class="sec-meta">Signed in ' + esc(s.createdAt) + ' · ' + esc(s.lastSeenAt) + '</span>' +
        '</div>' +
        '<div class="sec-actions">' +
          (s.current
            ? '<span class="field-hint">This browser</span>'
            : '<button type="button" class="btn btn-ghost btn-sm" data-revoke-session="' + esc(s.id) + '">Revoke</button>') +
        '</div>' +
      '</div>';
    }).join('');

    var emptyNotice = state.sessions.length <= 1
      ? '<div class="banner banner--success" style="margin-top:12px;margin-bottom:0">' + svgCheck() + '<div class="banner-body"><strong>Only this device is signed in</strong><span>No other active sessions exist on your account.</span></div></div>'
      : '';

    var main = '<div class="acct-header"><h1>Active sessions</h1><p>Review browsers signed in to your account. Session IDs are opaque public identifiers, never token hashes.</p></div>' +
      '<div class="panel">' +
        '<div class="panel-head">' +
          '<h2>' + state.sessions.length + ' active ' + (state.sessions.length === 1 ? 'session' : 'sessions') + '</h2>' +
          '<button type="button" class="btn btn-danger-ghost btn-sm" data-open-logout-all>Sign out everywhere, including here</button>' +
        '</div>' +
        '<div class="panel-pad">' +
          '<div class="row-list">' + rows + '</div>' +
          emptyNotice +
        '</div>' +
      '</div>';

    return accountShell('account-sessions', main);
  }

  // ---------- Screen 9: Notification Preferences & Account Deletion ----------
  function renderPrefsAndDeletion() {
    var pendingBanner = state.deletePending
      ? '<div class="banner banner--warning" role="alert">' + svgAlert() +
          '<div class="banner-body"><strong>Account scheduled for deletion · 14-day grace period</strong>' +
            '<span>Status: <span class="mono">pending_deletion</span> · Illustrative grace period ends: <span class="mono">' + esc(state.user.scheduledPurgeAt) + '</span>. Ordinary account access is suspended until cancelled via your dedicated cancellation link.</span>' +
            '<div class="banner-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-cancel-deletion>Simulate confirmation via cancellation link</button>' +
            '</div>' +
          '</div>' +
        '</div>'
      : '';

    if (state.deletePending) {
      return topbarHtml() + '<main id="mainContent" class="center-shell"><section class="auth-card">' +
        '<h1>Deletion pending</h1>' + pendingBanner + '</section></main>';
    }

    var main = '<div class="acct-header"><h1>Notifications &amp; Account Deletion</h1><p>Control optional customer login alerts separately from mandatory security notices, or schedule account deletion.</p></div>' +
      '<div class="panel">' +
        '<div class="panel-head"><h2>Login notification preferences (OD-17)</h2><span class="fd-badge fd-badge--info">Delivery simulated</span></div>' +
        '<div class="panel-pad row-list">' +
          '<div class="sec-row">' +
            '<div class="sec-body">' +
              '<div class="sec-title-line"><b>New device or country sign-in alerts</b>' +
                '<span class="fd-badge ' + (state.user.notifyNewSignIn ? 'fd-badge--success' : '') + '">' + (state.user.notifyNewSignIn ? 'On (default)' : 'Opted out') + '</span>' +
              '</div>' +
              '<span class="sec-meta">Optional for customers. Sends an email when a sign-in occurs from a new device family or country.</span>' +
            '</div>' +
            '<div class="sec-actions">' +
              '<button type="button" class="switch-btn" role="switch" aria-checked="' + state.user.notifyNewSignIn + '" aria-label="Email me when a sign-in happens from a new device or country" data-toggle-notify></button>' +
            '</div>' +
          '</div>' +
          '<div class="sec-row">' +
            '<span class="sec-ico">' + svgLock() + '</span>' +
            '<div class="sec-body">' +
              '<div class="sec-title-line"><b>Critical security &amp; staff notices</b><span class="fd-badge fd-badge--warning">Always on · Locked</span></div>' +
              '<span class="sec-meta">Email change alerts, account deletion requests, provider link changes, and all staff security notices cannot be disabled.</span>' +
            '</div>' +
            '<div class="sec-actions">' +
              '<button type="button" class="switch-btn" role="switch" aria-checked="true" aria-disabled="true" aria-label="Critical security and staff notices are always enabled"></button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="panel panel-danger">' +
        '<div class="panel-head"><h2>Danger zone · Account deletion (OD-12)</h2><span class="fd-badge fd-badge--danger">14-day grace period</span></div>' +
        '<div class="panel-pad" style="display:grid;gap:14px">' +
          '<p class="sec-meta" style="font-size:14px;color:var(--text-2)">Requesting deletion immediately revokes all active sessions and begins a 14-day grace period before deletion review. Retention and legal holds still need approval.</p>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-danger" data-open-delete-modal>Delete my account</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    return accountShell('account-prefs-delete', main);
  }

  // ---------- Screen 10: States & Error Matrix ----------
  function renderStateMatrix() {
    var main = '<div class="acct-header"><h1>UI States &amp; Error Matrix</h1><p>Reference gallery of loading, success, error, and disabled treatments across FiveMDepot authentication surfaces.</p></div>' +
      '<div class="panel panel-pad" style="display:grid;gap:14px">' +
        '<h2>1. Loading &amp; Busy States</h2>' +
        '<div class="skeleton" style="height:56px"></div>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary" disabled><span class="spinner" aria-hidden="true"></span><span>Sending sign-in link…</span></button>' +
          '<button type="button" class="btn btn-secondary" disabled><span class="spinner" aria-hidden="true"></span><span>Verifying…</span></button>' +
          '<button type="button" class="btn btn-ghost" disabled>Unavailable</button>' +
        '</div>' +
      '</div>' +
      '<div class="panel panel-pad" style="display:grid;gap:12px">' +
        '<h2>2. Success &amp; Neutral Admission</h2>' +
        '<div class="banner banner--success" style="margin:0">' + svgCheck() + '<div class="banner-body"><strong>202 · Neutral check-email state</strong><span>If eligible, check your inbox for a verification link.</span></div></div>' +
        '<div class="banner banner--info" style="margin:0">' + svgMail() + '<div class="banner-body"><strong>200 · Confirmed mailbox</strong><span>Email verified. Continue to your account.</span></div></div>' +
      '</div>' +
      '<div class="panel panel-pad" style="display:grid;gap:12px">' +
        '<h2>3. Contract Error States</h2>' +
        '<div class="banner banner--warning" style="margin:0">' + svgAlert() + '<div class="banner-body"><strong>400 invalid_or_expired_token</strong><span>This link is invalid or has expired. Request a new one.</span></div></div>' +
        '<div class="banner banner--danger" style="margin:0">' + svgAlert() + '<div class="banner-body"><strong>403 reauthentication_required</strong><span>Reauthenticate for this specific action before continuing.</span></div></div>' +
        '<div class="banner banner--warning" style="margin:0">' + svgAlert() + '<div class="banner-body"><strong>409 consent_outdated / last_sign_in_method</strong><span>Updated Terms/Privacy review required, or last sign-in method protected from unlink.</span></div></div>' +
        '<div class="banner banner--warning" style="margin:0">' + svgAlert() + '<div class="banner-body"><strong>429 rate_limited</strong><span>Too many attempts. Wait 45 seconds before trying again.</span></div></div>' +
        '<div class="banner banner--danger" style="margin:0">' + svgAlert() + '<div class="banner-body"><strong>503 service_unavailable</strong><span>Could not reach authentication storage. Retry safely without resubmitting consumed proofs.</span></div></div>' +
      '</div>';

    return accountShell('state-matrix', main);
  }

  // ---------- Accessible Modals ----------
  function openModal(title, bodyHtml, onMount) {
    state.lastFocused = document.activeElement;
    var background = document.querySelectorAll('.skip-link, .proto-bar, #protoStage');
    background.forEach(function (el) { el.inert = true; });

    var wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="fdModalTitle">' +
      '<div class="modal-head">' +
        '<h2 id="fdModalTitle">' + esc(title) + '</h2>' +
        '<button type="button" class="modal-close" data-modal-close aria-label="Close dialog">✕</button>' +
      '</div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
    '</div>';

    function close() {
      wrap.remove();
      document.removeEventListener('keydown', onKey);
      background.forEach(function (el) { el.inert = false; });
      if (state.lastFocused && typeof state.lastFocused.focus === 'function') {
        state.lastFocused.focus();
      }
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === 'Tab') {
        var focusables = wrap.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])');
        if (!focusables.length) return;
        var first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
      }
    }

    wrap.addEventListener('click', function (e) {
      if (e.target === wrap || e.target.closest('[data-modal-close]')) close();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);

    var firstInput = wrap.querySelector('input, button.btn-primary, button.btn-danger, .modal-close');
    if (firstInput) firstInput.focus();
    if (typeof onMount === 'function') onMount(wrap, close);
  }

  function openEmailChangeModal() {
    openModal('Change email address',
      '<div class="banner banner--info" style="margin:0">' + svgShield() + '<div class="banner-body"><strong>Fresh reauthentication verified</strong><span>Changing your email sends verification to the new address, a cancel link to your current address, and signs out all devices on completion.</span></div></div>' +
      '<form id="formChangeEmail">' +
        '<div class="field">' +
          '<label class="field-label" for="newEmailInput">New email address</label>' +
          '<input class="fd-input" id="newEmailInput" type="email" value="alex.new@example.invalid" required>' +
        '</div>' +
        '<div class="modal-foot" style="padding:12px 0 0;border:0">' +
          '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>' +
          '<button type="submit" class="btn btn-primary">Send confirmation</button>' +
        '</div>' +
      '</form>',
      function (wrap, close) {
        wrap.querySelector('#formChangeEmail').addEventListener('submit', function (e) {
          e.preventDefault();
          state.emailChangeState = 'pending-sent';
          close();
          render();
          toast('Simulated email change request received.', 'success');
        });
      });
  }

  function openLogoutAllModal() {
    openModal('Sign out everywhere, including here?',
      '<p class="sec-meta" style="font-size:14px;color:var(--text-2)">This immediately revokes all ' + state.sessions.length + ' active sessions — <strong>including this current browser</strong>.</p>' +
      '<div class="modal-foot" style="padding:12px 0 0;border:0">' +
        '<button type="button" class="btn btn-ghost" data-modal-close>Cancel</button>' +
        '<button type="button" class="btn btn-danger" id="confirmLogoutAll">Sign out everywhere</button>' +
      '</div>',
      function (wrap, close) {
        wrap.querySelector('#confirmLogoutAll').addEventListener('click', function () {
          state.sessions = [];
          state.screen = 'auth-signin';
          state.authTab = 'login';
          state.lifecycle = 'default';
          close();
          render();
          toast('Simulated POST /api/v2/auth/logout-all completed.', 'success');
        });
      });
  }

  function openDeleteModal() {
    openModal('Confirm account deletion',
      '<div class="banner banner--danger" style="margin:0">' + svgAlert() +
        '<div class="banner-body"><strong>14-day grace period · Immediate sign-out</strong><span>All active sessions are revoked immediately. You can cancel during the 14-day window via your dedicated cancellation link.</span></div>' +
      '</div>' +
      '<form id="formDeleteConfirm">' +
        '<div class="field" style="margin-bottom:0">' +
          '<label class="field-label" for="deletePhraseInput">Type or paste <span class="mono">DELETE</span> to confirm</label>' +
          '<input class="fd-input mono" id="deletePhraseInput" type="text" autocomplete="off" placeholder="DELETE" aria-describedby="deletePhraseHint">' +
          '<span class="field-hint" id="deletePhraseHint">Paste is enabled for accessibility and password-manager support.</span>' +
        '</div>' +
        '<div class="modal-foot" style="padding:14px 0 0;border:0">' +
          '<button type="button" class="btn btn-ghost" data-modal-close>Keep my account</button>' +
          '<button type="submit" class="btn btn-danger" id="confirmDeleteBtn" disabled>Schedule deletion</button>' +
        '</div>' +
      '</form>',
      function (wrap, close) {
        var inp = wrap.querySelector('#deletePhraseInput');
        var btn = wrap.querySelector('#confirmDeleteBtn');
        inp.addEventListener('input', function () {
          btn.disabled = inp.value.trim() !== 'DELETE';
        });
        wrap.querySelector('#formDeleteConfirm').addEventListener('submit', function (e) {
          e.preventDefault();
          if (inp.value.trim() !== 'DELETE') return;
          state.deletePending = true;
          state.sessions = [];
          close();
          render();
          toast('Account marked pending_deletion (14-day grace period).', 'danger');
        });
      });
  }

  // ---------- Render & Event Wiring ----------
  function renderWorkbenchTabs() {
    if (!tabsBarEl) return;
    if (tabsBarEl.children.length) {
      tabsBarEl.querySelectorAll('[data-screen-pick]').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.screenPick === state.screen));
      });
      return;
    }
    tabsBarEl.innerHTML = SCREENS.map(function (s) {
      return '<button type="button" class="proto-screen-btn" data-screen-pick="' + s.id + '" aria-pressed="' + (state.screen === s.id) + '">' + esc(s.label) + '</button>';
    }).join('');
  }

  function applyThemeAndViewport() {
    root.setAttribute('data-theme', state.theme);
    root.setAttribute('data-accent', state.accent);
    var themeSel = document.getElementById('ctrlTheme');
    var accentSel = document.getElementById('ctrlAccent');
    var vpSel = document.getElementById('ctrlViewport');
    var provSel = document.getElementById('ctrlProviders');
    var lifeSel = document.getElementById('ctrlLifecycle');
    if (themeSel) themeSel.value = state.theme;
    if (accentSel) accentSel.value = state.accent;
    if (vpSel) vpSel.value = state.viewport;
    if (provSel) provSel.value = state.providerMode;
    if (lifeSel) lifeSel.value = state.lifecycle;

    if (stageEl && viewportEl) {
      var widths = { responsive: '', desktop: '1280px', tablet: '768px', mobile: '390px' };
      var w = widths[state.viewport] || '';
      stageEl.classList.toggle('is-framed', !!w);
      if (w) {
        viewportEl.style.setProperty('--frame-w', w);
        viewportEl.setAttribute('data-sim', state.viewport);
      } else {
        viewportEl.style.removeProperty('--frame-w');
        viewportEl.removeAttribute('data-sim');
      }
    }
  }

  function render() {
    applyThemeAndViewport();
    renderWorkbenchTabs();
    var html = '';
    switch (state.screen) {
      case 'auth-signin': html = renderAuthSignin(); break;
      case 'email-confirm': html = renderEmailConfirm(); break;
      case 'magic-consume': html = renderMagicConsume(); break;
      case 'interrupted-onboarding': html = renderInterruptedOnboarding(); break;
      case 'oauth-errors': html = renderOauthErrors(); break;
      case 'account-profile': html = renderAccountProfile(); break;
      case 'account-connected': html = renderAccountConnected(); break;
      case 'account-sessions': html = renderAccountSessions(); break;
      case 'account-prefs-delete': html = renderPrefsAndDeletion(); break;
      case 'state-matrix': html = renderStateMatrix(); break;
      default: html = renderAuthSignin();
    }
    var previous = document.activeElement;
    var restore = appEl.contains(previous);
    appEl.innerHTML = html;
    var main = document.getElementById('mainContent');
    main.tabIndex = -1;
    if (restore) {
      var target = previous.matches('[data-toggle-notify], [data-toggle-theme]')
        ? appEl.querySelector(previous.matches('[data-toggle-notify]') ? '[data-toggle-notify]' : '[data-toggle-theme]')
        : main;
      (target || main).focus();
    }
  }

  // Global delegated interactions inside prototype
  document.addEventListener('click', function (e) {
    var mockDoc = e.target.closest('[data-mock-doc]');
    if (mockDoc) {
      e.preventDefault();
      toast(mockDoc.dataset.mockDoc + ' text is a placeholder in this design.');
      return;
    }
    var pick = e.target.closest('[data-screen-pick]');
    if (pick) {
      state.screen = pick.dataset.screenPick;
      state.lifecycle = 'default';
      render();
      announce('Viewing ' + pick.textContent);
      return;
    }

    var goto = e.target.closest('[data-goto-screen]');
    if (goto) {
      state.screen = goto.dataset.gotoScreen;
      if (state.screen === 'auth-signin') state.authTab = goto.hasAttribute('data-register') ? 'register' : 'login';
      if (goto.hasAttribute('data-lost')) state.interruptedMode = 'lost-session';
      if (goto.hasAttribute('data-force-onboard')) state.verifyStep = 'onboard';
      state.lifecycle = 'default';
      render();
      return;
    }

    if (e.target.closest('[data-toggle-theme]')) {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyThemeAndViewport();
      announce('Switched to ' + state.theme + ' theme');
      return;
    }

    var tab = e.target.closest('[role="tab"]');
    if (tab && (tab.id === 'tab-login' || tab.id === 'tab-register')) {
      state.authTab = tab.id === 'tab-register' ? 'register' : 'login';
      state.lifecycle = 'default';
      render();
      var nextTab = document.getElementById(tab.id);
      if (nextTab) nextTab.focus();
      return;
    }

    var oauthBtn = e.target.closest('[data-oauth-start]');
    if (oauthBtn) {
      var prov = oauthBtn.dataset.oauthStart;
      oauthBtn.disabled = true;
      oauthBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>Preparing ' + esc(prov) + ' redirect…</span>';
      setTimeout(function () {
        if (!oauthBtn.isConnected) return;
        toast('Simulated POST /api/v2/auth/oauth/' + prov + '/start (no live provider connected).', 'success');
        render();
      }, 650);
      return;
    }

    if (e.target.closest('[data-retry-session]')) {
      state.providerMode = 'all';
      state.lifecycle = 'default';
      render();
      toast('Simulated session discovery reloaded.', 'success');
      return;
    }

    if (e.target.closest('[data-reset-lifecycle]')) {
      state.lifecycle = 'default';
      render();
      return;
    }

    if (e.target.closest('[data-verify-confirm]')) {
      state.verifyStep = 'loading';
      render();
      setTimeout(function () {
        if (state.verifyStep !== 'loading') return;
        state.verifyStep = 'onboard';
        if (state.screen !== 'email-confirm') return;
        render();
        announce('Email verified. Complete onboarding details below.');
      }, 550);
      return;
    }

    var setVerify = e.target.closest('[data-set-verify]');
    if (setVerify) {
      state.verifyStep = setVerify.dataset.setVerify;
      state.lifecycle = 'default';
      render();
      return;
    }

    if (e.target.closest('[data-magic-consume]')) {
      state.magicStep = 'loading';
      render();
      setTimeout(function () {
        if (state.magicStep !== 'loading') return;
        state.magicStep = 'success';
        if (state.screen !== 'magic-consume') return;
        render();
        announce('Signed in successfully.');
      }, 550);
      return;
    }

    if (e.target.closest('[data-magic-rebind]')) {
      state.magicStep = 'rebind-sent';
      render();
      announce('Cross-browser recovery request received.');
      return;
    }

    var setMagic = e.target.closest('[data-set-magic]');
    if (setMagic) {
      state.magicStep = setMagic.dataset.setMagic;
      state.lifecycle = 'default';
      render();
      return;
    }

    var setInt = e.target.closest('[data-set-interrupted]');
    if (setInt) {
      state.interruptedMode = setInt.dataset.setInterrupted;
      render();
      return;
    }

    var slugBtn = e.target.closest('[data-oauth-slug]');
    if (slugBtn) {
      state.oauthSlug = slugBtn.dataset.oauthSlug;
      render();
      return;
    }

    if (e.target.closest('[data-copy-id]')) {
      function copyFailed() { toast('Copy unavailable. Select the account ID manually.', 'danger'); }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(state.user.id).then(function () {
          toast('Account ID copied to clipboard.', 'success');
        }, copyFailed);
      } else copyFailed();
      return;
    }

    var emailStateBtn = e.target.closest('[data-email-state]');
    if (emailStateBtn) {
      state.emailChangeState = emailStateBtn.dataset.emailState;
      if (state.emailChangeState === 'confirm-landing') state.sessions = [];
      render();
      return;
    }

    if (e.target.closest('[data-open-email-modal]')) {
      openEmailChangeModal();
      return;
    }

    if (e.target.closest('[data-toggle-proof]')) {
      state.freshProofOk = !state.freshProofOk;
      render();
      return;
    }

    var linkProv = e.target.closest('[data-link-provider]');
    var unlinkProv = e.target.closest('[data-unlink-provider]');
    if (linkProv || unlinkProv) {
      var provider = linkProv ? linkProv.dataset.linkProvider : unlinkProv.dataset.unlinkProvider;
      var action = linkProv ? 'Connect' : 'Disconnect';
      openModal(action + ' ' + provider + '?',
        '<p>Preview reauthentication for this action only (within 10 minutes).</p>' +
        '<button type="button" class="btn btn-primary" data-confirm-provider>Simulate reauthentication and ' + action.toLowerCase() + '</button>',
        function (wrap, close) {
          wrap.querySelector('[data-confirm-provider]').addEventListener('click', function () {
            state.identities[provider] = { linked: !!linkProv, detail: linkProv ? 'Connected · Mock Identity' : 'Not connected' };
            state.freshProofOk = false;
            close();
            render();
            toast('Simulated provider change completed.', 'success');
          });
        });
      return;
    }

    var revSess = e.target.closest('[data-revoke-session]');
    if (revSess) {
      var sid = revSess.dataset.revokeSession;
      state.sessions = state.sessions.filter(function (s) { return s.id !== sid; });
      render();
      toast('Session ' + sid + ' revoked.', 'success');
      return;
    }

    if (e.target.closest('[data-open-logout-all]')) {
      openLogoutAllModal();
      return;
    }

    if (e.target.closest('[data-toggle-notify]')) {
      state.user.notifyNewSignIn = !state.user.notifyNewSignIn;
      render();
      toast('Login alerts ' + (state.user.notifyNewSignIn ? 'enabled' : 'opted out') + '.', 'success');
      return;
    }

    if (e.target.closest('[data-open-delete-modal]')) {
      openDeleteModal();
      return;
    }

    if (e.target.closest('[data-cancel-deletion]')) {
      state.deletePending = false;
      state.screen = 'auth-signin';
      state.authTab = 'login';
      state.lifecycle = 'default';
      render();
      toast('Simulated cancellation. Sign in again.', 'success');
      return;
    }

    if (e.target.closest('[data-browse-store]')) {
      toast('Store browsing remains available without signing in.', 'success');
      return;
    }

    var toastTrigger = e.target.closest('[data-toast-msg]');
    if (toastTrigger) {
      toast(toastTrigger.dataset.toastMsg, 'success');
    }
  });

  // Keyboard support for segmented tablist (ArrowLeft / ArrowRight / Home / End)
  document.addEventListener('keydown', function (e) {
    var tab = e.target.closest('[role="tab"]');
    if (!tab) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      if (e.key === 'Home') state.authTab = 'login';
      else if (e.key === 'End') state.authTab = 'register';
      else state.authTab = state.authTab === 'login' ? 'register' : 'login';
      state.lifecycle = 'default';
      render();
      var target = document.getElementById(state.authTab === 'login' ? 'tab-login' : 'tab-register');
      if (target) target.focus();
    }
  });

  // Live initials avatar preview when typing Display Name
  document.addEventListener('input', function (e) {
    if (e.target.name === 'displayName') e.target.setCustomValidity('');
    if (e.target && e.target.id === 'profDisplayName') {
      var preview = document.getElementById('liveAvatarPreview');
      if (preview) preview.textContent = initialsOf(e.target.value);
    }
  });

  document.addEventListener('submit', function (e) {
    if (!e.target) return;
    if (e.target.id === 'formMagicLogin' || e.target.id === 'formRegister') {
      e.preventDefault();
      if (e.target.id === 'formMagicLogin' && state.lifecycle === 'error') {
        announce('Security check expired. Select Default to reset the mock challenge.');
        return;
      }
      state.lifecycle = 'success';
      render();
      return;
    }
    if (e.target.id === 'formOnboard' || e.target.id === 'formProfile') {
      e.preventDefault();
      var field = e.target.elements.displayName;
      var name = field.value.normalize('NFC').replace(/\s+/gu, ' ').trim();
      if (!name || Array.from(name).length > 50 || /[\p{C}\p{Zl}\p{Zp}]/u.test(name)) {
        field.setCustomValidity('Enter a display name of 1 to 50 visible characters.');
        field.reportValidity();
        return;
      }
      state.user.displayName = name;
      if (e.target.id === 'formProfile') {
        render();
        toast('Display name updated in mock profile.', 'success');
        return;
      }
      state.verifyStep = 'complete';
      render();
      toast('Onboarding completed (prototype simulation).', 'success');
      return;
    }
    if (e.target.id === 'formOauthEmailProof') {
      e.preventDefault();
      toast('Request received. If eligible, check your inbox (simulated 202).', 'success');
      return;
    }
  });

  // Workbench selector bindings
  document.getElementById('ctrlTheme')?.addEventListener('change', function (e) {
    state.theme = e.target.value; applyThemeAndViewport();
  });
  document.getElementById('ctrlAccent')?.addEventListener('change', function (e) {
    state.accent = e.target.value; applyThemeAndViewport();
  });
  document.getElementById('ctrlViewport')?.addEventListener('change', function (e) {
    state.viewport = e.target.value; applyThemeAndViewport();
  });
  document.getElementById('ctrlProviders')?.addEventListener('change', function (e) {
    state.providerMode = e.target.value; render();
  });
  document.getElementById('ctrlLifecycle')?.addEventListener('change', function (e) {
    state.lifecycle = e.target.value; render();
  });

  render();
})();
