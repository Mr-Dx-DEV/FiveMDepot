(function (client) {
  'use strict';
  const { $, esc, show, deadline, api, start, action, refresh, ask } = client;
  const commerce = window.staffCommerce;
  delete window.identity;
  delete window.staffCommerce;
  const endpoint = 'admin/session';
  const primary = '<a href="/auth?returnTo=/staff">Sign in with email first</a>';
  let controller;
  async function render(s, message = '') {
    if (s.state === 'denied') return show('Staff access', primary +
      '<p>Check Access and your invitation. If interrupted, retry here.</p><a href="/staff">Check again</a>');
    const admin = s;
    const state = admin.state;
    const send = payload => api(endpoint, payload, 'POST', admin);
    const restricted = ['enrollment','recovery'].includes(state);
    const active = state === 'active';
    const title = { primary: 'Begin staff sign-in', enrollment: 'Enroll two passkeys', recovery: 'Replace both passkeys',
      mfa_pending: 'Verify your passkey', active: 'Staff security' }[state];
    if (!title || (state !== 'primary' && (s.session.kind !== 'staff' || state !== s.state))) throw { code: 403 };
    const shop = active && commerce ? commerce(client, prove, async () => render(await refresh())) : null;
    let html = (shop ? shop.nav('security') : '') + deadline(admin);
    if (state === 'primary') html += '<button id="begin">Continue to staff verification</button>';
    if (restricted || active) html += '<p>Use two independent authenticators with user verification. Only one may sync. Save ten recovery codes offline when shown. Security changes sign you out.</p><button id="register">Add passkey</button>';
    if (state === 'mfa_pending') html += '<button id="authenticate">Verify passkey</button><form><label>Single-use recovery code<input type="password" name="code" autocomplete="off" maxlength="128" required></label><button type="submit">Begin recovery</button></form>';
    if (active) html += ' <button id="codes">Rotate recovery codes</button>' +
      '<h2>Passkeys</h2>' + admin.factors.map((factor,i) =>
        '<article>…' + esc(factor.id.slice(-10)) + (factor.synced ? ' · Synced' : ' · Device bound') +
        (admin.factors.length > 2 ? ' <button id="drop' + i + '">Remove passkey</button>' : '') + '</article>').join('') +
      '<form><label>Security action<select name="operation">' +
      ['invite','grant','remove','suspend','ban','restore','hold','release'].map(a => '<option>' + a + '</option>').join('') +
      '</select></label><label>Target user UUID or deletion request UUID for hold and release<input name="target" required maxlength="1364"></label><button type="submit">Review action</button></form>';
    if (state !== 'primary') html += '<p><button id="leave">Sign out</button> ' + (!active ? '<button id="abort">Cancel and restart</button>' : '') + '</p>';
    show(title, html, message);
    shop?.bind();
    if (state === 'primary') $('#view').insertAdjacentHTML('beforeend','<a href="/account">Return to account</a>');
    async function done(result) {
      const fresh = await refresh();
      if (result.codes) {
        if (result.codes.length !== 10) throw new Error();
        show('Save your recovery codes', '<p>Shown only once. Keep offline. You are signed out.</p><ol>' +
          result.codes.map(code => '<li>' + esc(code) + '</li>').join('') + '</ol><button id="saved">I saved the codes</button>');
        action('#saved', () => location.replace('/staff'));
        window.addEventListener('pagehide', () => $('#view').replaceChildren(), { once: true });
      } else await render(fresh, result.remaining ? 'Use a different authenticator for the second passkey.' : result.ok ? 'Action completed.' : '');
    }
    async function ceremony(intent) {
      await done(await prove(intent));
    }
    async function prove(intent) {
      if (!window.PublicKeyCredential?.parseCreationOptionsFromJSON || !PublicKeyCredential.parseRequestOptionsFromJSON)
        throw { type: 'cancelled' };
      const options = await send({ command: 'options', intent });
      const payload = { command: 'finish', intent };
      controller = new AbortController();
      const signal = controller.signal;
      const stop = document.createElement('button');
      stop.textContent = 'Cancel credential request';
      stop.onclick = () => controller.abort();
      $('#view').append(stop);
      try {
        if (options.assertion) payload.assertion = (await navigator.credentials.get({
          signal, publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options.assertion)
        })).toJSON();
        if (options.registration) payload.registration = (await navigator.credentials.create({
          signal, publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options.registration)
        })).toJSON();
      } catch { throw { type: 'cancelled' }; }
      finally { stop.remove(); }
      return send(payload);
    }
    for (const [id,command] of [['begin','start'],['leave','logout'],['abort','cancel']])
      action('#' + id, async () => done(await send({ command })));
    for (const op of ['register','authenticate','codes']) action('#' + op, async () => {
      if (op !== 'codes' || await ask('Replace all recovery codes and sign out?')) await ceremony({ action: op });
    });
    if (active) admin.factors.forEach((factor,i) => action('#drop' + i,async () => {
      if (await ask('Remove passkey ending ' + factor.id.slice(-10) + ' and sign out?'))
        await ceremony({ action:'drop-key', target:factor.id });
    }));
    action('form', async form => {
      if (!active) return done(await send({ command: 'recover', code: form.elements.code.value.trim() }));
      const intent = { action: form.elements.operation.value, target: form.elements.target.value.trim() };
      if (await ask(intent.action + ' · ' + intent.target)) await ceremony(intent);
    });
  }
  start(render);
})(window.identity);
