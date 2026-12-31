(function () {
  'use strict';
  function strip() {
    const fragment = location.hash;
    if (fragment) history.replaceState(null, '', location.pathname + location.search);
    return /^#token=([\w-]{43})$/.exec(fragment)?.[1];
  }
  let proof = strip();
  window.addEventListener('hashchange', () => {
    proof = strip();
    if ($('dialog')?.open) $('dialog').close();
    session = null;
    resume();
  });
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const date = s => esc(new Date(s).toLocaleString());
  const query = new URLSearchParams(location.search);
  function destination(path) {
    if (!path || !/^\/(?!\/)/.test(path) || /[\\%#\s]/.test(path)) return;
    const u = new URL(path, location.origin);
    if (u.origin === location.origin && /^\/(?:account(?:\/(?:profile|sessions|privacy|security|notifications|library|orders|checkout))?|staff|store|shop)?$/.test(u.pathname)
      && !u.search && u.pathname === path) return u.pathname;
  }
  const messages = {
    400: 'This link is invalid or expired. Start again.', 401: 'Sign in again.',
    403: 'Access denied. Check your session and permissions.', 409: 'Details changed. Review and try again.',
    413: 'The request is too large.', 415: 'Unsupported request format.',
    419: 'Your session changed. Review before trying again.', 422: 'Check your entries and try again.',
    429: 'Too many attempts. Please wait.', 503: 'Service unavailable. Try again later.',
    account_pending_deletion: 'Deletion is pending. Only recovery and export are available.',
    reauthentication_required: 'Request a new confirmation email.',
    reauth_pending: 'Use your outstanding email link or wait until it expires.',
    reauth_action_unavailable: 'That action is no longer available.',
    export_limited: 'Exports are limited to one every 24 hours.',
    consent_outdated: 'Documents changed. Review the new versions and give consent again.',
    cancelled: 'The credential request was cancelled or unavailable.',
    turnstile_failed: 'The security check failed. Complete it again.',
    denied: 'Staff access denied. Check Access and restart if needed.'
  };
  let session, render, busy = false, pending = false, timer;
  const api = async (path, body, method = body === undefined ? 'GET' : 'POST', context = session) => {
    const headers = {};
    if (method !== 'GET') {
      if (!context?.csrf) throw { code: 419 };
      headers['X-CSRF-Token'] = context.csrf;
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch('/api/v2/' + path, {
      method, headers, body: JSON.stringify(body), credentials: 'same-origin',
      mode: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store'
    });
    if (res.ok && path === 'account/export') {
      if (!/^attachment/i.test(res.headers.get('Content-Disposition'))) throw new Error();
      return res.blob();
    }
    if (res.status === 204) return;
    const json = await res.json();
    if (!res.ok && json.error?.type === 'staff_session') location.replace('/staff');
    if (!res.ok) throw { fields: json.error?.fields, message: json.error?.message, code: res.status, type: json.error?.type || json.error?.code };
    return json.data;
  };
  function show(title, html, status = '') {
    $('h1').textContent = title;
    $('#view').innerHTML = html;
    $('#status').textContent = status;
    $('h1').focus();
  }
  function deadline(s) {
    return '<p>Idle until ' + date(s.idleExpiresAt) + ' · Ends ' + date(s.absoluteExpiresAt) + '</p>';
  }
  function ask(message) {
    const dialog = $('dialog');
    $('#reason').textContent = message;
    return new Promise(resolve => {
      dialog.returnValue = '';
      dialog.onclose = () => resolve(dialog.returnValue === 'yes');
      $('#confirm').onclick = () => dialog.close('yes');
      $('#cancel').onclick = () => dialog.close();
      dialog.showModal();
    });
  }
  async function refresh() {
    const staff = location.pathname === '/staff';
    let s;
    if (staff) {
      try {
        const admin = await api('admin/session');
        s = { ...admin, session: { ...admin, kind: admin.state === 'primary' ? 'customer' : 'staff' }, allowedActions: [] };
      } catch (e) {
        if (e.code !== 403) throw e;
        s = { state: 'denied', allowedActions: [], csrf: null };
      }
    } else s = await api('auth/session');
    if ((!s.csrf && s.state !== 'denied') || !Array.isArray(s.allowedActions)) throw new Error();
    clearTimeout(timer);
    if (s.session) {
      const expiry = Math.min(Date.parse(s.session.idleExpiresAt), Date.parse(s.session.absoluteExpiresAt));
      if (!(expiry > Date.now())) throw { code: 401 };
      timer = setTimeout(resume, Math.min(2147483647, expiry - Date.now() + 5));
    }
    session = s;
    return s;
  }
  async function run(task) {
    if (busy) return;
    busy = true;
    $('#error').textContent = '';
    const view = $('#view');
    view.setAttribute('aria-busy', 'true');
    const focus = document.activeElement;
    const status = $('#status');
    const previous = status.textContent;
    status.textContent = 'Working…';
    const buttons = [...view.querySelectorAll('button:enabled')];
    buttons.forEach(b => b.disabled = true);
    try {
      await task();
    } catch (e) {
      // Re-read once, even after an uncertain write. Never retry the mutation.
      try { await render(await refresh()); }
      catch { show('Session unavailable', '<a href="/auth">Restart sign-in</a>'); }
      $('#error').textContent = messages[e.type] || messages[e.code] ||
        'Result unknown. Check the current state before trying again.';
      const field = [...view.querySelectorAll('input')].find(input => Object.hasOwn(e.fields || {}, input.name));
      if (field) {
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby','error');
        if (field.name === 'displayName') $('#error').textContent = 'Enter a display name of 1 to 50 characters.';
        field.focus();
      } else $('#error').focus();
    } finally {
      if (status.textContent === 'Working…') status.textContent = previous;
      buttons.forEach(b => b.disabled = false);
      // A dialog that has just closed may still hold the focus. The browser drops it a moment later.
      if (focus?.isConnected && document.activeElement.matches('body, dialog:not([open]) *')) focus.focus();
      view.removeAttribute('aria-busy');
      busy = false;
      if (pending) { pending = false; resume(); }
    }
  }
  function action(selector, fn) {
    const el = $(selector);
    if (!el) return;
    el.addEventListener(el.matches('form') ? 'submit' : 'click', e => {
      e.preventDefault();
      run(async () => {
        const before = session;
        const now = await refresh();
        if (before.csrf !== now.csrf || before.state !== now.state ||
          JSON.stringify(before.allowedActions) !== JSON.stringify(now.allowedActions)) throw { code: 419 };
        await fn(el, now);
      });
    });
  }
  function resume() {
    if (busy) { pending = true; return; }
    run(async () => {
      const old = session;
      const now = await refresh();
      if (!old || old.csrf !== now.csrf || old.state !== now.state ||
        JSON.stringify(old.pendingDeletion) !== JSON.stringify(now.pendingDeletion) ||
        JSON.stringify(old.methods) !== JSON.stringify(now.methods)) await render(now);
    });
  }
  function start(fn) {
    render = fn;
    const root = document.documentElement;
    try { root.dataset.theme = localStorage.fivedepot_theme || ''; } catch {}
    if (!root.dataset.theme) root.dataset.theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.addEventListener('DOMContentLoaded', () => {
      $('#skip').onclick = () => $('h1').focus();
      document.addEventListener('invalid', event => {
        $('#error').textContent = event.target.validationMessage;
        event.target.setAttribute('aria-invalid','true');
        event.target.setAttribute('aria-describedby','error');
      }, true);
      document.addEventListener('input', event => event.target.removeAttribute('aria-invalid'));
      $('#theme').onclick = () => {
        root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
        try { localStorage.fivedepot_theme = root.dataset.theme; } catch {}
      };
      document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
      window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
      resume();
    });
  }
  function logout(s) {
    if (!s.allowedActions.includes('session.logout')) return;
    $('#view').insertAdjacentHTML('beforeend', '<button id="out">Sign out</button>');
    action('#out', async () => {
      await api('auth/logout', {});
      location.replace('/auth');
    });
  }
  // Hand the fragment to one entry module only. No proof in storage or DOM attributes.
  window.identity = { $, esc, date, query, destination, api, show, deadline, ask, action, start, refresh, logout, readProof: () => proof };
})();
