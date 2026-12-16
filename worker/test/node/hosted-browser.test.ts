import { randomUUID, X509Certificate, createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { connect } from 'node:tls';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { chrome } from '../../../scripts/identity-chrome.mjs';
import { assertion, deployable, grant, HOSTED, mailTo, ORIGIN, previewAssets, PROVIDERS, providers, SITEVERIFY, world, wrangler, type Provider } from './support/hosted-world.js';

// The hosted pages in a real Chrome or Edge, against the bundle Wrangler would upload and the built
// assets. The browser opens https://auth-preview.fivemdepot.com, which resolves to this machine only.
// Three outside services are played locally: Cloudflare Access (its signed header is added to the
// request), the Google and Discord consent pages, and Cloudflare's Turnstile script. So this proves
// our side of the widget (key, action, token, CSP, errors), not Cloudflare's script.

const WIDGET = 'https://challenges.cloudflare.com';
const SUBMIT = 'form button[type=submit]';
const OPERATOR = '../../src/lib/staff-operator.ts';
const { offlineAttempt } = await import(/* @vite-ignore */ OPERATOR) as {
  offlineAttempt(input: { environment: 'development'; action: string; target: string }, now: Date): { list: [string, string[]][] | null };
};

type Browser = Awaited<ReturnType<typeof chrome>>;
type Page = Awaited<ReturnType<Browser['page']>>;
type Mode = 'solve' | 'wait' | 'blocked';

const dir = (() => { mkdirSync('.wrangler', { recursive: true }); return mkdtempSync(resolve('.wrangler/hosted-browser-')); })();
const assets = previewAssets();
const { code } = deployable('preview');
const w = world(HOSTED, code, assets, true);
const off = world(wrangler.env.preview.vars, code, assets, true);
let db: Awaited<ReturnType<typeof w.setup>>;
let browser: Browser;
let mode: Mode = 'solve';
const subjects: Record<Provider, string> = { google: '10987654321', discord: '223456789012345678' };

/** Only the parts of the documented widget API that the page uses. It frames the widget origin, as the real one does. */
const standIn = (auto: boolean) => `window.turnstile = { seen: [], live: {},
  render(box, options) {
    const id = 'w' + this.seen.length, frame = document.createElement('iframe');
    frame.src = '${WIDGET}/synthetic-frame'; frame.width = options.size === 'compact' ? 150 : 300; frame.height = 65; frame.title = 'Security check';
    box.append(frame);
    this.seen.push({ sitekey: options.sitekey, action: options.action, size: options.size }); this.live[id] = { options, frame }; this.last = options;
    ${auto ? "setTimeout(() => this.live[id] && options.callback(options.action + ':' + crypto.randomUUID()), 60);" : ''}
    return id; },
  remove(id) { this.live[id].frame.remove(); delete this.live[id]; } };`;

async function spki(port: number) {
  return new Promise<string>((done, fail) => {
    const socket = connect({ port, host: '127.0.0.1', rejectUnauthorized: false }, () => {
      const key = new X509Certificate(socket.getPeerCertificate().raw).publicKey.export({ type: 'spki', format: 'der' });
      done(createHash('sha256').update(key).digest('base64'));
      socket.destroy();
    });
    socket.on('error', fail);
  });
}

async function open(target: Browser, context?: string): Promise<Page> {
  const page = await target.page(context);
  page.intercept(({ requestId, request }) => {
    const url = new URL(request.url);
    const answer = (responseCode: number, name: string, value: string, body = '') => page.cdp('Fetch.fulfillRequest', {
      requestId, responseCode, responseHeaders: [{ name, value }], body: Buffer.from(body).toString('base64'),
    });
    if (url.href === WIDGET + '/turnstile/v0/api.js?render=explicit') return mode === 'blocked'
      ? void page.cdp('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }) : void answer(200, 'Content-Type', 'text/javascript', standIn(mode === 'solve'));
    if (url.href === WIDGET + '/synthetic-frame') return void answer(200, 'Content-Type', 'text/html', '<p>Synthetic security check</p>');
    const provider = providers.find((p) => PROVIDERS[p].authorize === url.origin + url.pathname);
    if (provider) return void answer(302, 'Location', ORIGIN + grant(w, provider, url.href, subjects[provider]));
    return void page.cdp('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
  });
  await page.cdp('Fetch.enable', { patterns: [WIDGET, 'https://accounts.google.com', 'https://discord.com'].map((o) => ({ urlPattern: o + '/*' })) });
  return page;
}
const launch = async (target: typeof w, name: string) => {
  const port = Number((await target.mf.ready).port);
  mkdirSync(join(dir, name), { recursive: true });
  return chrome(join(dir, name), false, {
    origin: ORIGIN, resolver: `MAP auth-preview.fivemdepot.com 127.0.0.1:${port}`,
    args: ['--ignore-certificate-errors-spki-list=' + await spki(port)], external: [WIDGET, 'https://accounts.google.com', 'https://discord.com'],
  });
};

const text = (page: Page) => page.evaluate('document.body.innerText') as Promise<string>;
const note = (page: Page, part: string) => page.wait(`document.querySelector('#challenge-note')?.textContent.includes(${JSON.stringify(part)})`);
const error = (page: Page, part: string) => page.wait(`document.querySelector('#error').textContent.includes(${JSON.stringify(part)}) && ${page.ready}`);
const solve = (page: Page, value = 'undefined') => page.evaluate(`turnstile.last.callback(${value} ?? turnstile.last.action + ':' + crypto.randomUUID());true`);
/** The approved limits stay in force inside each step; a step is not held back by the one before it. */
const resetLimits = () => db.prepare('DELETE FROM rate_limit_counters').run();

async function link(to: string, path: string) {
  for (;;) {
    const mail = await mailTo(w, to);
    const found = new RegExp(`${ORIGIN}${path}#token=[\\w-]{43}`).exec(mail.text)?.[0];
    if (found) return found;
  }
}
async function request(page: Page, email: string, signup = false) {
  await resetLimits();
  await page.go(signup ? '/auth?mode=register' : '/auth');
  await page.fill('email', email);
  await page.click(SUBMIT);
  await page.title('Check your email');
  return link(email, signup ? '/auth/verify' : '/auth/sign-in');
}
async function finish(page: Page, name: string) {
  await page.title('Finish your profile');
  expect(await text(page)).not.toMatch(/sample|synthetic\b(?!\.1)/i);
  await page.fill('displayName', name);
  await page.click('[name=terms]');
  await page.click('[name=privacy]');
  await page.click(SUBMIT);
  await page.title('Profile');
}
async function signUp(page: Page, email: string) {
  await page.go(await request(page, email, true));
  await page.title('Verify your email');
  await page.click(SUBMIT);
  await finish(page, 'Hosted Person');
}
async function login(page: Page, email: string) {
  await page.go(await request(page, email));
  await page.title('Confirm sign-in');
  await page.click(SUBMIT);
  await page.title('Profile');
}
const access = (page: Page, token: string | null) =>
  page.cdp('Network.setExtraHTTPHeaders', { headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {} });

beforeAll(async () => {
  db = await w.setup();
  browser = await launch(w, 'on');
});
afterAll(async () => {
  if (browser) {
    writeFileSync(join(dir, 'requests.log'), browser.events.join('\n') + '\n');
    browser.close();
  }
  await Promise.all([w.mf.dispose(), off.mf.dispose()]);
  rmSync(assets, { recursive: true, force: true });
  console.log('Browser evidence:', dir);
});
/** Nothing but the listed outside origins was asked for, no CSP refusal, page error, leaked proof or missing CSRF. */
const clean = () => expect(browser.violations).toEqual([]);

it('shows the real 404 page, and no sign-in page, while hosted identity is off', async () => {
  const closed = await launch(off, 'off');
  try {
    const page = await closed.page();
    for (const path of ['/auth', '/auth/verify', '/account', '/staff']) {
      await page.cdp('Page.navigate', { url: ORIGIN + path });
      await page.wait(`location.pathname===${JSON.stringify(path)} && document.readyState==='complete' && document.title.includes('not found')`);
      expect(await page.evaluate("!!document.querySelector('#view') || 'identity' in window")).toBe(false);
    }
    await page.screenshot('auth-off');
  } finally {
    closed.close();
  }
}, 60_000);

it('signs up with an ordinary address only after the Turnstile widget answers', async () => {
  const page = await open(browser);
  mode = 'wait';
  await page.go('/auth?mode=register');
  await page.title('Create an account');
  await note(page, 'Complete the security check');
  const shown = await text(page);
  expect(shown).toContain('PRIVATE PREVIEW');
  expect(shown).toContain('Continue with Google');
  expect(shown).not.toMatch(/synthetic accounts|local|example\.invalid/i);
  expect(await page.evaluate('turnstile.seen')).toEqual([{ sitekey: HOSTED.TURNSTILE_SITE_KEY, action: 'register', size: 'flexible' }]);
  await page.wait("document.querySelector('#challenge iframe')?.contentWindow !== null");

  // No token, an expired one or a failed widget keeps the form closed.
  const closed = () => page.evaluate(`document.querySelector(${JSON.stringify(SUBMIT)}).disabled`);
  expect(await closed()).toBe(true);
  await solve(page);
  expect(await closed()).toBe(false);
  await page.evaluate("turnstile.last['expired-callback']();true");
  await note(page, 'expired');
  expect(await closed()).toBe(true);
  await page.evaluate("turnstile.last['error-callback']('300010');true");
  await note(page, 'failed');
  expect(await closed()).toBe(true);

  // The server's refusal is explained, and the page offers a fresh widget.
  const email = 'ordinary.person+shop@gmail.com';
  await page.fill('email', email);
  for (const bad of ["'magic_link:wrong-action'", "'register:refused'"]) {
    await resetLimits();
    await solve(page, bad);
    await page.fill('email', email);
    await page.click(SUBMIT);
    await error(page, 'The security check failed');
    await note(page, 'Complete the security check');
    expect(await closed()).toBe(true);
    expect(await page.evaluate('Object.keys(turnstile.live).length')).toBe(1);
  }
  expect(w.mails).toEqual([]);
  await resetLimits();
  // Browser and server agree on what is not an address.
  await page.fill('email', 'not an address');
  await solve(page);
  await page.click(SUBMIT);
  await page.wait("document.querySelector('[name=email]').getAttribute('aria-invalid')==='true'");
  await page.fill('email', email);
  await page.click(SUBMIT);
  await page.title('Check your email');
  mode = 'solve';

  const url = await link(email, '/auth/verify');
  await page.go(url);
  await page.title('Verify your email');
  expect(await page.evaluate('location.hash + document.referrer + document.cookie')).toBe('');
  expect(await text(page)).toMatch(/\*\*\*@gmail\.com/);
  await page.click(SUBMIT);
  await finish(page, 'Ordinary Person');
  expect(await text(page)).toContain(email);
  await page.screenshot('account');
  clean();
}, 60_000);

it('signs in by link, works through the account pages and confirms an action by email', async () => {
  const page = await open(browser);
  const email = 'member@outlook.com';
  await signUp(page, email);
  await page.click('#out');
  await page.title('Welcome back');
  await login(page, email);
  expect(await page.evaluate('location.pathname')).toBe('/account');
  for (const [path, title] of [['security', 'Security'], ['sessions', 'Sessions'], ['notifications', 'Notifications'], ['privacy', 'Your data'], ['profile', 'Profile']]) {
    await page.go('/account/' + path);
    await page.title(title!);
  }
  await page.fill('displayName', 'Renamed Member');
  await page.click(SUBMIT);
  await page.wait("document.querySelector('#status').textContent==='Saved'");

  await resetLimits();
  await page.go('/account/privacy');
  await page.click('#export');
  await page.wait("document.querySelector('#status').textContent.includes('Check your email')");
  await page.go(await link(email, '/auth/reauth'));
  await page.title('Confirm your identity');
  await page.click('#verify');
  await page.title('Download account data');
  await page.cdp('Browser.setDownloadBehavior', { behavior: 'allow', browserContextId: page.browserContextId, downloadPath: dir });
  await page.click(SUBMIT);
  await page.title('Export downloaded');
  const name = 'fivemdepot-account-export.json';
  await expect.poll(() => readdirSync(dir).includes(name)).toBe(true);
  expect(JSON.parse(readFileSync(join(dir, name), 'utf8')).profile).toMatchObject({ displayName: 'Renamed Member' });
  clean();
}, 60_000);

it('moves an unused link to another browser with the recovery action', async () => {
  const email = 'two.browsers@gmail.com';
  const url = await request(await open(browser), email, true);
  const page = await open(browser);
  await request(page, email, true).catch(() => undefined);
  await resetLimits();
  await page.go(url);
  await page.title('Link unavailable here');
  expect(await page.evaluate('turnstile.seen.at(-1).action')).toBe('recovery');
  await page.fill('email', email);
  await page.click(SUBMIT);
  await page.title('Check your email');
  await page.go(await link(email, '/auth/verify'));
  await page.title('Verify your email');
  await page.click(SUBMIT);
  await finish(page, 'Second Browser');
  clean();
}, 60_000);

it('explains a Turnstile script that cannot load, and stays closed', async () => {
  const page = await open(browser);
  mode = 'blocked';
  await page.go('/auth');
  await note(page, 'could not load');
  expect(await page.evaluate(`document.querySelector(${JSON.stringify(SUBMIT)}).disabled`)).toBe(true);
  mode = 'solve';
  await page.go('/auth?mode=register');
  await note(page, 'Security check complete');
}, 60_000);

it.each(providers)('goes to the real %s address and back, with the connection chosen by the person', async (provider) => {
  await resetLimits();
  const page = await open(browser);
  const email = provider + '.account@gmail.com';
  await page.go('/auth');
  await page.click('#' + provider);
  await page.title('Create an account');
  expect(await page.evaluate('location.search')).toBe('?step=verify_email');
  const authorize = new URL(PROVIDERS[provider].authorize);
  expect(browser.events).toContain('GET ' + authorize.origin + authorize.pathname);
  await note(page, 'Security check complete');
  await page.fill('email', email);
  await page.click(SUBMIT);
  await page.title('Check your email');
  await page.go(await link(email, '/auth/verify'));
  await page.title('Verify your email');
  await page.click('[name=attach]');
  await page.click(SUBMIT);
  await finish(page, 'Provider Person');
  await page.go('/account/security');
  expect(await text(page)).not.toContain('None connected');
  await page.click('#out');
  await page.title('Welcome back');
  await page.click('#' + provider);
  await page.title('Profile');
  clean();
}, 60_000);

it('enrols staff passkeys, verifies MFA and recovers, only behind Cloudflare Access', async () => {
  const page = await open(browser);
  const email = 'staff.owner@gmail.com';
  await signUp(page, email);
  const target = (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
  const operator = async (action: string) => {
    const plan = offlineAttempt({ environment: 'development', action, target }, new Date());
    await db.batch(plan.list!.map(([sql, args]) => db.prepare(sql).bind(...args)));
  };
  const count = (table: string) => db.prepare('SELECT count(*) AS n FROM ' + table).first<number>('n');
  const missing = async () => {
    const before = browser.violations.length;
    await page.cdp('Page.navigate', { url: ORIGIN + '/staff' });
    await page.wait("location.pathname==='/staff' && document.readyState==='complete' && document.title.includes('not found')");
    // A refused private path gets the site's 404 page under the API's "load nothing" policy (app.ts),
    // so the browser reports that page's own styles and fonts as blocked. Only these may be dropped.
    await pause(200);
    const blocked = browser.violations.splice(before);
    expect(blocked.filter((v) => !v.includes("default-src 'none'") && v !== 'unexpected destination, proof or referrer')).toEqual([]);
  };
  await operator('invite');
  await login(page, email);
  await missing();
  await access(page, assertion({ aud: ['b'.repeat(64)] }));
  await missing();
  await access(page, assertion());
  const begin = async (title: string) => {
    await page.go('/staff');
    await page.title('Begin staff sign-in');
    await page.click('#begin');
    await page.title(title);
  };
  await begin('Enroll two passkeys');
  // The edge stops vouching for this browser: the session alone opens nothing.
  await access(page, null);
  await page.evaluate("document.querySelector('#register').click();true");
  await page.title('Staff access');
  await access(page, assertion());
  await page.go('/staff');
  await page.title('Enroll two passkeys');

  await page.cdp('WebAuthn.enable');
  const key = async () => (await page.cdp('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'usb', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
  } })).authenticatorId as string;
  const enrol = async () => {
    const first = await key();
    await page.click('#register');
    await page.wait("document.querySelector('#status').textContent.includes('different authenticator')");
    await page.cdp('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId: first, enabled: false });
    const second = await key();
    await page.click('#register');
    await page.title('Save your recovery codes');
    expect(await page.evaluate("new Set(Array.from(document.querySelectorAll('li'), el => el.textContent)).size")).toBe(10);
    return [first, second];
  };
  const keys = await enrol();
  await operator('bootstrap');
  expect(await count('staff_owners')).toBe(1);

  const verify = async () => {
    await login(page, email);
    await begin('Verify your passkey');
    await page.click('#authenticate');
    await page.title('Staff security');
  };
  await verify();
  expect(await page.evaluate("document.querySelectorAll('article').length")).toBe(2);
  await page.screenshot('staff-active');
  // A customer tab left open must not clear the staff session.
  const tab = await open(browser, page.browserContextId);
  await access(tab, assertion());
  await tab.cdp('Page.navigate', { url: ORIGIN + '/account' });
  await tab.wait("location.pathname==='/staff' && document.querySelector('h1')?.textContent==='Staff security'");
  await page.cdp('Page.bringToFront');
  await page.click('#codes');
  await page.wait("document.querySelector('dialog').open");
  await page.click('#confirm');
  await page.title('Save your recovery codes');
  const recovery = await page.evaluate("document.querySelector('li').textContent") as string;

  await login(page, email);
  await begin('Verify your passkey');
  await page.fill('code', randomUUID());
  await page.click(SUBMIT);
  await error(page, 'Staff access denied');
  expect(await page.evaluate("document.querySelector('h1').textContent")).toBe('Verify your passkey');
  await page.fill('code', recovery);
  await page.click(SUBMIT);
  await page.title('Replace both passkeys');
  expect(await count('staff_owners')).toBe(0);
  for (const authenticatorId of keys) await page.cdp('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
  await enrol();
  expect(await count('staff_owners')).toBe(1);
  expect(await count('staff_credentials')).toBe(2);
  await verify();
  await page.click('#leave');
  await page.title('Staff access');
  clean();
}, 120_000);

it('fits narrow screens in both themes, and contacted only the stand-ins', async () => {
  const page = await open(browser);
  for (const width of [320, 390, 1280]) {
    await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    await page.go('/auth');
    await note(page, 'Security check complete');
    expect(await page.evaluate('turnstile.seen.at(-1).size')).toBe(width === 320 ? 'compact' : 'flexible');
    for (const theme of ['dark', 'light']) {
      if (await page.evaluate('document.documentElement.dataset.theme') !== theme) await page.click('#theme');
      expect(await page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')).toBe(0);
      await pause(50);
      await page.screenshot(`signin-${theme}-${width}`);
    }
  }
  clean();
  expect(w.outbound.every((url) => [SITEVERIFY, 'https://api.resend.com/emails', ...providers.flatMap((p) => [PROVIDERS[p].token, PROVIDERS[p].second])].includes(url)
    || url.startsWith('https://synthetic.cloudflareaccess.com/'))).toBe(true);
}, 60_000);
