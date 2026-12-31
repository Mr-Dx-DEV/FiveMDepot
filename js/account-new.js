(function (client) {
  'use strict';
  const { $, esc, date, show, deadline, ask, api, start, action, logout, refresh, destination } = client;
  const commerce = window.commercePages;
  delete window.identity;
  delete window.commercePages;
  const tabs = [
    ['profile','Profile','customer.profile'], ['security','Security','customer.profile'],
    ['sessions','Sessions','customer.sessions'], ['notifications','Notifications','customer.notifications'],
    ['privacy','Your data','account.reauth'],
    ...(commerce ? [['library','My products','customer.profile'], ['orders','Orders','customer.profile']] : [])
  ];
  async function render(s, feedback = '') {
    if (s.session?.kind === 'staff') return location.replace('/staff');
    if (s.state !== 'active' || s.session?.kind !== 'customer')
      return show('Your account', '<a href="/auth?returnTo=' + (destination(location.pathname) || '/account') + '">Sign in or continue registration</a>');
    const can = permission => s.allowedActions.includes(permission);
    if (commerce && location.pathname === '/account/checkout')
      return can('customer.profile') ? commerce.checkout(client) : show('Checkout unavailable', '<a href="/account">Your account</a>');
    const available = tabs.filter(([, , permission]) => can(permission));
    const current = available.find(([id]) => location.pathname === '/account/' + id) || available[0];
    if (!current) return show('Account unavailable', '<a href="/auth">Restart</a>');
    const [page,title] = current;
    const nav = '<nav aria-label="Account">' + available.map(([id,label]) =>
      '<a href="/account/' + id + '"' + (id === page ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav>';
    let html = '';
    if (page === 'profile') {
      const p = await api('account/profile');
      const initials = p.initialsSource.trim().split(/\s+/).slice(0,2).map(w => Array.from(w)[0]).join('').toUpperCase();
      html = '<h2>' + esc(initials) + ' · ' + esc(p.email) + '</h2><p>Member since ' + date(p.memberSince) +
        '</p><form><label>Display name<input name="displayName" required maxlength="50" value="' + esc(p.displayName) +
        '"></label><button type="submit">Save name</button></form><a href="/staff">Staff access</a>';
    } else if (page === 'security') {
      const { identities } = await api('account/identities');
      const { events } = await api('account/security-events');
      html = '<h2>Connected providers</h2>' + (identities.map(i => '<p>' + esc(i.provider) + ' · ' + date(i.linkedAt) + '</p>').join('') || 'None connected') +
        '<h2>Recent activity</h2>' + (events.map(e => '<article>' + esc(e.event) + ' · ' + esc(e.outcome) + ' · ' + date(e.at) + '</article>').join('') || 'No recent events');
    } else if (page === 'sessions') {
      const { sessions } = await api('account/sessions');
      html = sessions.map((row,i) => '<article><h2>' + (row.current ? 'This session' : 'Other session') +
        '</h2>' + esc(row.method) + ' · Started ' + date(row.createdAt) + deadline(row) +
        (row.current ? '' : '<button id="revoke' + i + '" data-session="' + esc(row.id) + '">Revoke session</button>') + '</article>').join('') +
        '<button id="others">Sign out other sessions</button> ' +
        (can('session.logout_all') ? '<button id="all">Sign out everywhere</button>' : '');
    } else if (page === 'notifications') {
      const prefs = await api('account/notifications');
      html = '<form><label><input type="checkbox" name="alerts"' + (prefs.loginAlerts.enabled ? ' checked' : '') +
        '> Login alerts</label><label><input type="checkbox" checked disabled> Required security notices</label>' +
        '<button type="submit">Save preferences</button></form>';
    } else if (page === 'library' || page === 'orders') {
      html = await commerce[page](client);
    } else {
      if (can('account.deletion_status')) {
        const d = await api('account/deletion');
        if (d.status === 'scheduled') html += '<p>Deletion pending. Cancel before ' + date(d.purgeAfter) + '. Holds may delay removal.</p>';
      }
      html += '<p>Confirm by email before each action. Export is available once every 24 hours.</p>' +
        (can('account.export') ? '<button id="export">Request export</button> ' : '') +
        (can('account.deletion_request') ? '<p>Deletion signs you out immediately. You have 14 days to cancel.</p><button id="delete">Request deletion</button>' : '') +
        (can('account.deletion_cancel') ? '<button id="deletion_cancel">Cancel deletion</button>' : '');
    }
    show(title, nav + html + deadline(s.session), feedback);
    const links = [...document.querySelectorAll('nav a')];
    $('nav').onkeydown = event => {
      const index = links.indexOf(event.target);
      const at = { ArrowLeft: (index + links.length - 1) % links.length, ArrowRight: (index + 1) % links.length, Home: 0, End: links.length - 1 };
      if (Object.hasOwn(at, event.key)) {
        event.preventDefault();
        links[at[event.key]].focus();
      }
    };
    logout(s);
    if (page === 'library' || page === 'orders') return commerce.bind(client, () => render(s));
    action('form', async form => {
      await api('account/' + page, page === 'profile' ? { displayName: form.elements.displayName.value.trim() } :
        { loginAlerts: form.elements.alerts.checked }, 'PATCH');
      await render(await refresh(), 'Saved');
    });
    for (const button of document.querySelectorAll('[data-session]')) action('#' + button.id, async () => {
      if (!await ask('Revoke this session?')) return;
      await api('account/sessions/' + encodeURIComponent(button.dataset.session), undefined, 'DELETE');
      await render(await refresh(), 'Session revoked');
    });
    action('#others', async () => {
      if (!await ask('Sign out all other sessions?')) return;
      await api('account/sessions/revoke-others', undefined, 'POST');
      await render(await refresh(), 'Other sessions signed out');
    });
    if (s.pendingDeletion && can('session.logout_all'))
      $('#view').insertAdjacentHTML('beforeend',' <button id="all">Sign out everywhere</button>');
    action('#all', async () => {
      if (!await ask('Sign out everywhere, including this browser?')) return;
      await api('auth/logout-all', {});
      location.replace('/auth');
    });
    for (const op of ['export','delete','deletion_cancel']) action('#' + op, async () => {
      const result = await api('account/reauth', { action: op });
      if (result.status !== 'check_email' || result.action !== op) throw new Error();
      $('#status').textContent = 'Check your email. Confirm before ' + new Date(result.expiresAt).toLocaleString();
      $('h1').focus();
    });
  }
  start(render);
})(window.identity);
