(function (client) {
  'use strict';
  const { $, esc, date, query, destination, api, show, action, start, refresh, logout, readProof, ask } = client;
  delete window.identity;
  const restart = '<a href="/auth">Start again</a>';
  // The hosted page carries the public Turnstile site key. Without it these are the local lab rules.
  const siteKey = document.documentElement.dataset.turnstileSitekey;
  const nonce = document.currentScript.nonce;
  const text = siteKey ? {
    mailbox: 'your mailbox', sample: '', local: '', address: 'your email address', hint: ''
  } : {
    mailbox: 'your synthetic mailbox', sample: 'sample ', local: ' (local)', address: 'your synthetic email', hint: 'Use an @example.invalid address.'
  };
  const email = siteKey ? '<label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" required></label>' :
    '<label>Synthetic email<input name="email" type="email" autocomplete="email" pattern=".+@example[.]invalid" placeholder="name@example.invalid" required></label>';
  const challenge = siteKey ? '<div id="challenge"></div><p id="challenge-note">Loading the security check…</p>' :
    '<label><input type="checkbox" required> Complete local security check</label>';
  const notice = 'If eligible, check ' + text.mailbox + '. Open the link in this browser.';
  const authorize = { google: 'https://accounts.google.com/o/oauth2/v2/auth', discord: 'https://discord.com/oauth2/authorize' };
  const next = destination(query.get('returnTo'));
  const titles = { export: 'Download account data', delete: 'Schedule deletion', deletion_cancel: 'Cancel deletion' };
  let script, widget;
  function turnstile() {
    return script ||= new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.nonce = nonce;
      el.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      el.onload = () => window.turnstile ? resolve(window.turnstile) : reject(new Error());
      el.onerror = () => { el.remove(); reject(new Error()); };
      document.head.append(el);
    }).catch(error => { script = null; throw error; });
  }
  function dropWidget() {
    if (widget !== undefined) window.turnstile.remove(widget);
    widget = undefined;
  }
  // Returns a function that hands over the token once. The form cannot be sent before there is one.
  function security(kind) {
    if (!siteKey) return () => kind + ':' + crypto.randomUUID();
    dropWidget();
    const box = $('#challenge'), note = $('#challenge-note'), send = $('form button[type=submit]');
    if (!box) return;
    let token = '';
    const set = (value, message) => {
      token = value;
      send.disabled = !value;
      note.textContent = message;
    };
    set('', 'Loading the security check…');
    turnstile().then(t => {
      if (!box.isConnected) return;
      note.textContent = 'Complete the security check to continue.';
      widget = t.render(box, {
        sitekey: siteKey, action: kind, 'response-field': false,
        theme: document.documentElement.dataset.theme || 'auto', size: box.clientWidth < 300 ? 'compact' : 'flexible',
        callback: value => set(value, 'Security check complete.'),
        'expired-callback': () => set('', 'The security check expired. Complete it again.'),
        'timeout-callback': () => set('', 'The security check timed out. Complete it again.'),
        'error-callback': () => { set('', 'The security check failed. Reload the page to try again.'); return true; }
      });
    }).catch(() => { if (box.isConnected) set('', 'The security check could not load. Check your connection and reload the page.'); });
    return () => {
      const value = token;
      if (!value) throw { type: 'turnstile_failed' };
      token = '';
      return value;
    };
  }
  function mail(path, kind, extra = {}) {
    const check = security(kind);
    action('form', async form => {
      const result = await api('auth/' + path, {
        ...extra, email: form.elements.email.value.trim(), turnstileToken: check()
      });
      if (siteKey) dropWidget();
      if (result.status !== 'check_email') throw new Error();
      if (path === 'magic-link') {
        try { sessionStorage.setItem('identityReturn', next || ''); } catch {}
      }
      show('Check your email', restart, notice);
    });
  }
  function onboarding(s, status) {
    const docs = s.onboarding?.documents;
    if (!docs?.terms || !docs.privacy || !s.allowedActions.includes('onboarding.complete_profile')) {
      show('Registration unavailable', restart);
    } else {
      show('Finish your profile', '<p>Complete before ' + date(s.onboarding.expiresAt) + '</p>' +
        '<form><label>Display name<input name="displayName" maxlength="50" autocomplete="nickname" required></label>' +
        '<label><input type="checkbox" name="terms" required> I accept the ' + text.sample + '<a href="/terms" target="_blank" rel="noopener">terms</a> (' + esc(docs.terms) + ')</label>' +
        '<label><input type="checkbox" name="privacy" required> I acknowledge the ' + text.sample + '<a href="/privacy" target="_blank" rel="noopener">privacy notice</a> (' + esc(docs.privacy) + ')</label>' +
        '<button type="submit">Finish registration</button></form>', status);
      action('form', async form => {
        const f = form.elements;
        await api('auth/onboarding/complete', {
          displayName: f.displayName.value.trim(), acceptTerms: f.terms.checked, acknowledgePrivacy: f.privacy.checked,
          termsVersion: docs.terms, privacyVersion: docs.privacy
        });
        location.replace('/account');
      });
    }
    logout(s);
  }
  async function reauth(s) {
    const proof = readProof();
    if (!proof || !s.allowedActions.includes('account.reauth')) return show('Confirmation unavailable', restart);
    const info = await api('account/reauth/inspect', { token: proof });
    const op = info.action;
    const permission = { export: 'export', delete: 'deletion_request', deletion_cancel: 'deletion_cancel' }[op];
    if (!info.usableHere || !permission || !s.allowedActions.includes('account.' + permission))
      return show('Link unavailable', '<a href="/account">Return to account</a>');
    show('Confirm your identity', '<p>' + titles[op] + ' for ' + esc(info.maskedEmail) + '</p><button id="verify">Confirm identity</button>');
    action('#verify', async () => {
      const grant = await api('account/reauth/confirm', { token: proof });
      const end = Date.parse(grant.usableUntil);
      if (grant.action !== op || !(end > Date.now() && end <= Date.now() + 600000)) throw new Error();
      show(titles[op], '<p>For ' + esc(info.maskedEmail) + ' · Use once before ' + date(end) + '</p><form>' +
        (op === 'delete' ? '<p>You will be signed out immediately. Sign back in within 14 days to cancel. Holds may delay removal.</p><label>Type DELETE<input name="check" autocomplete="off" required pattern="DELETE"></label>' : '') +
        '<button type="submit">' + titles[op] + '</button></form><a href="/account">Back to account</a>');
      action('form', async form => {
        if (op === 'delete' && (form.elements.check.value !== 'DELETE' || !await ask('Schedule deletion and sign out now?'))) return;
        if (Date.now() >= end) throw { type: 'reauthentication_required' };
        const result = await api('account/' + ({ export: 'export', delete: 'deletion', deletion_cancel: 'deletion/cancel' })[op], undefined, 'POST');
        if (op === 'export') {
          const link = document.createElement('a');
          link.download = 'fivemdepot-account-export.json';
          link.href = URL.createObjectURL(result);
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
          show('Export downloaded', '<a href="/account">Back to account</a>');
        } else if (op === 'delete') {
          await refresh();
          show('Signed out', '<p>Deletion scheduled after ' + date(result.purgeAfter) + '. Sign back in to cancel.</p>' + restart);
        } else location.replace('/account');
      });
    });
  }
  async function landing(signup) {
    const proof = readProof();
    if (!proof) return show('Open a fresh link', restart);
    const purpose = signup ? 'signup' : 'login';
    const preview = await api('auth/proof/inspect', { token: proof, purpose });
    if (!preview.usableHere) {
      show('Link unavailable here', '<p>First request a link for the same address in this browser. Then reopen the original email and request a replacement here. Provider choices do not transfer.</p><form>' +
        email + challenge + '<button type="submit">Request a new link</button></form>' + restart);
      return mail('proof/rebind', 'recovery', { token: proof, purpose });
    }
    const provider = signup && preview.providerOffered;
    show(signup ? 'Verify your email' : 'Confirm sign-in', '<p>Continue as ' + esc(preview.maskedEmail) + '</p><form>' +
      (provider ? '<label><input type="checkbox" name="attach" autocomplete="off"> Also connect ' + esc(provider) + '</label>' : '') +
      '<button type="submit">' + (signup ? 'Verify email' : 'Sign in') + '</button></form>' + restart);
    action('form', async form => {
      if (signup) {
        const data = await api('auth/verify-email', { token: proof, ...(form.elements.attach?.checked ? { adoptProvider: provider } : {}) });
        onboarding(await refresh(), data.adoptedProvider ? 'Connected ' + data.adoptedProvider : 'Email verified. No provider connected.');
      } else {
        let returnTo = next;
        try {
          returnTo ||= destination(sessionStorage.getItem('identityReturn'));
          sessionStorage.removeItem('identityReturn');
        } catch {}
        const data = await api('auth/magic-link/consume', { token: proof, ...(returnTo ? { returnTo } : {}) });
        location.replace(destination(data.next) || '/account');
      }
    });
  }
  start(async s => {
    if (siteKey) dropWidget();
    if (location.pathname === '/auth/reauth') return reauth(s);
    if (s.session?.kind === 'staff') return location.replace('/staff');
    if (s.state === 'onboarding') return onboarding(s);
    if (s.state !== 'anonymous') return location.replace('/account');
    if (location.pathname !== '/auth') return landing(location.pathname === '/auth/verify');
    const signup = query.get('mode') === 'register' || query.get('step') === 'verify_email';
    const methods = s.methods;
    const providers = ['google','discord'].filter(p => methods[p]);
    const error = query.get('error');
    const known = ['cancelled','invalid_request','expired','try_again','account_exists','identity_in_use','already_linked','account_unavailable','signup_disabled','reauthenticate','rate_limited'];
    show(signup ? 'Create an account' : 'Welcome back',
      ((signup ? methods.signup : methods.magicLink) ? '<form>' + email + challenge + '<button type="submit">' +
        (signup ? 'Register' : 'Send sign-in link') + '</button></form>' : '') +
      providers.map(p => '<button id="' + p + '">Continue with ' + (p === 'google' ? 'Google' : 'Discord') + text.local + '</button> ').join('') +
      '<nav>' + (signup ? '<a href="/auth">Sign in</a>' : methods.signup ? '<a href="/auth?mode=register">Create account</a>' : '') +
      '<a href="/staff">Staff access</a></nav>',
      error ? 'Provider sign-in failed. ' + (known.includes(error) ? error.replaceAll('_',' ') : 'Try again.') :
        query.get('step') === 'verify_email' ? 'Enter ' + text.address + ' to request a verification link. Choose whether to connect the provider after verification.' : text.hint);
    mail(signup ? 'register' : 'magic-link', signup ? 'register' : 'magic_link');
    providers.forEach(p => action('#' + p, async () => {
      const data = await api('auth/oauth/' + p + '/start', next ? { returnTo: next } : {});
      const url = new URL(data.authorizationUrl, location.origin);
      // Hosted: exactly the provider's authorization endpoint, returning here. Lab: its own callback.
      const back = location.origin + '/auth/' + p + '/callback';
      if (url.origin + url.pathname !== (siteKey ? authorize[p] : back) || (siteKey && url.searchParams.get('redirect_uri') !== back)) throw new Error();
      location.assign(url.href);
    }));
  });
})(window.identity);
