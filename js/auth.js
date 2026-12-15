(function (client) {
  'use strict';
  const { $, esc, date, query, destination, api, show, action, start, refresh, logout, readProof, ask } = client;
  delete window.identity;
  const restart = '<a href="/auth">Start again</a>';
  const email = '<label>Synthetic email<input name="email" type="email" autocomplete="email" pattern=".+@example[.]invalid" placeholder="name@example.invalid" required></label>';
  const challenge = '<label><input type="checkbox" required> Complete local security check</label>';
  const notice = 'If eligible, check your synthetic mailbox. Open the link in this browser.';
  const next = destination(query.get('returnTo'));
  const titles = { export: 'Download account data', delete: 'Schedule deletion', deletion_cancel: 'Cancel deletion' };
  function mail(path, kind, extra = {}) {
    action('form', async form => {
      const result = await api('auth/' + path, {
        ...extra, email: form.elements.email.value.trim(), turnstileToken: kind + ':' + crypto.randomUUID()
      });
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
        '<label><input type="checkbox" name="terms" required> I accept the sample terms (' + esc(docs.terms) + ')</label>' +
        '<label><input type="checkbox" name="privacy" required> I acknowledge the sample privacy notice (' + esc(docs.privacy) + ')</label>' +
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
      providers.map(p => '<button id="' + p + '">Continue with ' + (p === 'google' ? 'Google' : 'Discord') + ' (local)</button> ').join('') +
      '<nav>' + (signup ? '<a href="/auth">Sign in</a>' : methods.signup ? '<a href="/auth?mode=register">Create account</a>' : '') +
      '<a href="/staff">Staff access</a></nav>',
      error ? 'Provider sign-in failed. ' + (known.includes(error) ? error.replaceAll('_',' ') : 'Try again.') :
        query.get('step') === 'verify_email' ? 'Enter your synthetic email to request a verification link. Choose whether to connect the provider after verification.' : 'Use an @example.invalid address.');
    mail(signup ? 'register' : 'magic-link', signup ? 'register' : 'magic_link');
    providers.forEach(p => action('#' + p, async () => {
      const data = await api('auth/oauth/' + p + '/start', next ? { returnTo: next } : {});
      const url = new URL(data.authorizationUrl, location.origin);
      if (url.origin !== location.origin || url.pathname !== '/auth/' + p + '/callback') throw new Error();
      location.assign(url.href);
    }));
  });
})(window.identity);
