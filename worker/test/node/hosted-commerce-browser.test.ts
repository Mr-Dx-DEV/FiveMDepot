import { createHash, randomUUID, X509Certificate } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import { connect } from 'node:tls';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { chrome } from '../../../scripts/identity-chrome.mjs';
import { assertion, COMMERCE, deployable, HOSTED, mailTo, ORIGIN, previewAssets, tebexEvent as sendEvent, world } from './support/hosted-world.js';

// The whole shop in a real Chrome or Edge, against the bundle Wrangler would upload for the preview,
// the built assets, D1 and R2 in local workerd. The real Tebex client runs; a synthetic store answers
// it (support/hosted-world.ts), and this file plays Tebex's two pages, Cloudflare Access and
// Turnstile. So this proves our side of each contract, not the behaviour of a real Tebex store.
// The steps build on each other and run in order.

const OPERATOR = '../../src/lib/staff-operator.ts';
const RECOVERY = '../../src/lib/commerce-recovery.ts';
const REGISTER = '../../src/lib/decision-register.ts';
const { firstOwner } = await import(/* @vite-ignore */ OPERATOR) as {
  firstOwner(db: unknown, action: 'invite' | 'bootstrap', target: string, now: Date): Promise<boolean>;
};
const recovery = await import(/* @vite-ignore */ RECOVERY) as {
  closeForRecovery(db: unknown, epoch: string): Promise<void>; takeSnapshot(db: unknown): Promise<unknown>;
  runCheck(snapshot: unknown, input: unknown): Promise<{ report: { blockers: { code: string }[]; findings: { code: string; tx: string | null }[] }; fingerprint: string }>;
  applyFindings(db: unknown, result: unknown, who: string, now: Date): Promise<{ runId: string; cases: number }>;
  confirmRun(db: unknown, run: string, fingerprint: string, who: string, now: Date): Promise<void>;
};
const { readEntries } = await import(/* @vite-ignore */ REGISTER) as { readEntries(db: unknown): Promise<{ seq: number; store: string }[]> };

const WIDGET = 'https://challenges.cloudflare.com';
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
const SIGNIN = 'https://ident.tebex.io';
const PAY = 'https://pay.tebex.io';
const SUBMIT = 'form button[type=submit]';
const REASON = 'Synthetic browser journey';

type World = ReturnType<typeof world>;
type Browser = Awaited<ReturnType<typeof chrome>>;
type Page = Awaited<ReturnType<Browser['page']>>;

mkdirSync('.wrangler', { recursive: true });
const dir = mkdtempSync(resolve('.wrangler/hosted-commerce-'));
const assets = previewAssets();
const { code } = deployable('preview');
const SHOP = { ...HOSTED, ...COMMERCE };
const w = world(SHOP, code, assets, true, join(dir, 'live'));
let db: Awaited<ReturnType<World['setup']>>;
let browser: Browser;
let staff: Page;
let buyer: Page;
let ownerId = '';
const shopper = 'shopper@gmail.com';
const outside: { url: string; referer: string | undefined }[] = [];
/** Every event Tebex sent, for the recovery: Tebex still has them when our database does not. */
const events: { id: string; type: string; date: string; subject: object }[] = [];
async function tebexEvent(target: World, type: string, subject: object, id: string = randomUUID(), date = new Date().toISOString()) {
  if (target === w && !events.some((e) => e.id === id)) events.push({ id, type, date, subject });
  return sendEvent(target, type, subject, id, date);
}
let passkey = '';
/** The database file of the shop, or of the decision register, below a state folder. */
const databaseFile = (table: string) => (readdirSync(join(dir, 'live'), { recursive: true }) as string[]).filter((f) => /D1.*[a-f0-9]{64}\.sqlite$/.test(f)).find((f) => {
  const source = new DatabaseSync(join(dir, 'live', f));
  try { return source.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table); } finally { source.close(); }
})!;
function copyDatabase(table: string) {
  const file = databaseFile(table);
  const copy = join(dir, 'restored', file);
  mkdirSync(dirname(copy), { recursive: true });
  const source = new DatabaseSync(join(dir, 'live', file));
  source.prepare('VACUUM INTO ?').run(copy);
  source.close();
}
const orders: Record<string, { id: string; subject: ReturnType<World['tebex']['pay']> }> = {};

async function open(target: World, b: Browser): Promise<Page> {
  const page = await b.page();
  page.intercept(({ requestId, request }) => {
    const url = new URL(request.url);
    const answer = (responseCode: number, name: string, value: string, body = '') => void page.cdp('Fetch.fulfillRequest', {
      requestId, responseCode, responseHeaders: [{ name, value }], body: Buffer.from(body).toString('base64'),
    });
    if (FONTS.includes(url.origin)) return answer(200, 'Content-Type', 'text/css');
    if (url.origin === WIDGET) {
      return url.pathname.endsWith('api.js') ? answer(200, 'Content-Type', 'text/javascript', `window.turnstile = { remove() {}, render(box, o) {
        setTimeout(() => o.callback(o.action + ':' + crypto.randomUUID()), 30); return 'w'; } };`) : answer(404, 'Content-Type', 'text/plain');
    }
    outside.push({ url: url.href, referer: request.headers.Referer });
    const basket = target.tebex.baskets.get(url.pathname.slice(1));
    if (basket && url.origin === SIGNIN) {
      basket.username = 'synthetic-player';
      return answer(302, 'Location', url.searchParams.get('returnUrl')!);
    }
    if (basket && url.origin === PAY) return answer(200, 'Content-Type', 'text/html', '<link rel="icon" href="data:,"><h1>Synthetic payment page</h1>');
    return void page.cdp('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
  });
  await page.cdp('Fetch.enable', { patterns: [WIDGET, SIGNIN, PAY, ...FONTS].map((o) => ({ urlPattern: o + '/*' })) });
  return page;
}

async function launch(target: World, name: string): Promise<Browser> {
  const port = Number((await target.mf.ready).port);
  const pin = await new Promise<string>((done, fail) => {
    const socket = connect({ port, host: '127.0.0.1', rejectUnauthorized: false }, () => {
      const key = new X509Certificate(socket.getPeerCertificate().raw).publicKey.export({ type: 'spki', format: 'der' });
      done(createHash('sha256').update(key).digest('base64'));
      socket.destroy();
    });
    socket.on('error', fail);
  });
  mkdirSync(join(dir, name), { recursive: true });
  return chrome(join(dir, name), false, {
    origin: ORIGIN, resolver: `MAP auth-preview.fivemdepot.com 127.0.0.1:${port}`, args: ['--ignore-certificate-errors-spki-list=' + pin],
    external: [WIDGET, SIGNIN, PAY, ...FONTS], storefront: true,
  });
}

const text = (page: Page) => page.evaluate('document.body.innerText') as Promise<string>;
const says = (page: Page, part: string) => page.wait(`document.body.innerText.includes(${JSON.stringify(part)}) && ${page.ready}`);
const status = (page: Page, part: string) => page.wait(`document.querySelector('#status').textContent.includes(${JSON.stringify(part)}) && ${page.ready}`);
const at = (page: Page, origin: string) => page.wait(`location.origin===${JSON.stringify(origin)} && document.readyState==='complete'`);
const api = (page: Page, path: string) => page.evaluate(`fetch('/api/v2/${path}').then(async r=>[r.status,(await r.json()).data])`) as Promise<[number, any]>;
const press = async (page: Page, key: string, shift = false) => {
  const codes: Record<string, number> = { Tab: 9, Enter: 13, Escape: 27 };
  for (const type of ['keyDown', 'keyUp']) {
    await page.cdp('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: codes[key], modifiers: shift ? 8 : 0,
      ...(type === 'keyDown' && key === 'Enter' ? { text: '\r' } : {}) });
  }
};
const clean = () => expect(browser.violations).toEqual([]);
const userId = async (email: string) => (await db.prepare('SELECT id FROM users WHERE email = ?').bind(email).first<string>('id'))!;
const scheduled = async () => (await w.mf.getWorker() as unknown as { scheduled(o: { cron: string; scheduledTime: Date }): Promise<{ outcome: string }> })
  .scheduled({ cron: '0 * * * *', scheduledTime: new Date() });

async function link(target: World, to: string, path: string) {
  for (;;) {
    const found = new RegExp(`${ORIGIN}${path}#token=[\\w-]{43}`).exec((await mailTo(target, to)).text)?.[0];
    if (found) return found;
  }
}
async function signUp(page: Page, email: string) {
  await db.prepare('DELETE FROM rate_limit_counters').run();
  await page.go('/auth?mode=register');
  await page.fill('email', email);
  await page.click(SUBMIT);
  await page.title('Check your email');
  await page.go(await link(w, email, '/auth/verify'));
  await page.title('Verify your email');
  await page.click(SUBMIT);
  await page.title('Finish your profile');
  await page.fill('displayName', 'Hosted Person');
  await page.click('[name=terms]');
  await page.click('[name=privacy]');
  await page.click(SUBMIT);
  await page.title('Profile');
}
/** Signs in by mail from a form that is already open. */
async function signIn(target: World, page: Page, email: string, title: string) {
  await page.title('Welcome back');
  await page.fill('email', email);
  await page.click(SUBMIT);
  await page.title('Check your email');
  await page.go(await link(target, email, '/auth/sign-in'));
  await page.title('Confirm sign-in');
  await page.click(SUBMIT);
  await page.title(title);
}

/** Fills one staff form, answers the question and lets the passkey confirm it. */
async function staffWrite(form: string, values: Record<string, string>, done: string) {
  await staff.wait(`!!document.querySelector(${JSON.stringify(form)})`);
  await staff.evaluate(`{const f=document.querySelector(${JSON.stringify(form)}).elements;for(const [k,v] of Object.entries(${JSON.stringify(values)}))f[k].value=v};true`);
  await staff.click(form + ' button[type=submit]');
  await staff.wait("document.querySelector('dialog').open");
  await staff.click('#confirm');
  await status(staff, done);
}
async function tab(name: string, title: string) {
  await staff.click('#tab-' + name);
  await staff.title(title);
}
async function openRow(part: string) {
  await staff.evaluate(`[...document.querySelectorAll('article')].find(a=>a.textContent.includes(${JSON.stringify(part)})).querySelector('button').click();true`);
}

/** From the filled cart to the payment page, through the sign-in at Tebex. */
async function payPage() {
  await buyer.go('/account/checkout');
  await buyer.title('Checkout');
  await buyer.click('#pay');
  await buyer.title('Sign in at Tebex');
  await buyer.click('#signin0');
  await at(buyer, PAY);
  return (await buyer.evaluate('location.pathname.slice(1)')) as string;
}
async function back(ident: string, how: 'complete' | 'cancel') {
  const basket = w.tebex.baskets.get(ident)!;
  const url = new URL(how === 'complete' ? basket.completeUrl : basket.cancelUrl);
  await buyer.go(url.pathname + url.search);
}
const cart = (...slugs: string[]) => buyer.evaluate(`localStorage.setItem('fivemdepot-cart', JSON.stringify(${JSON.stringify(slugs.map((slug) => ({ id: 'p-' + slug, slug, title: slug, price: 1 })))}));true`);
async function remember(name: string, subject: ReturnType<World['tebex']['pay']>) {
  const id = (await db.prepare('SELECT id FROM orders WHERE transaction_id = ?').bind(subject.transaction_id).first<string>('id'))!;
  orders[name] = { id, subject };
}

beforeAll(async () => {
  db = await w.setup();
  const add = db.prepare(`INSERT INTO products (id, slug, title, description, price_cents, features) VALUES (?, ?, ?, '<p>Synthetic</p>', 100, '["Synthetic feature"]')`);
  await db.batch([add.bind('p-pack', 'pack', 'Pack for Tebex'), add.bind('p-file', 'file', 'File from this site'), add.bind('p-extra', 'extra', 'Extra product')]);
  w.tebex.packages.set(501, { name: 'Tebex pack', price: 12.5 }).set(502, { name: 'Tebex file', price: 5 }).set(503, { name: 'Tebex extra', price: 20 });
  browser = await launch(w, 'live-profile');
});
afterAll(async () => {
  if (browser) {
    writeFileSync(join(dir, 'requests.log'), browser.events.join('\n') + '\n');
    browser.close();
  }
  await w.mf.dispose();
  rmSync(assets, { recursive: true, force: true });
  console.log('Browser evidence:', dir);
});

/** The order emails this buyer got so far, oldest first, after one more scheduled run. */
async function orderMails() {
  await db.prepare('DELETE FROM rate_limit_counters').run();
  expect((await scheduled()).outcome).toBe('ok');
  // 'sent' is written before the attempt, so the recorded result says when the email has left.
  await expect.poll(() => db.prepare(`SELECT (SELECT count(*) FROM email_outbox WHERE status IN ('pending', 'sending'))
    + (SELECT count(*) FROM mail_deliveries WHERE state = 'pending') AS n`).first('n')).toBe(0);
  return w.mails.filter((m) => m.to[0] === shopper && /order|Tebex/i.test(m.subject)).map((m) => m.subject);
}

it('journey 9a: the owner enrols passkeys, signs in and opens every commerce screen', async () => {
  staff = await open(w, browser);
  const email = 'owner@gmail.com';
  await signUp(staff, email);
  ownerId = await userId(email);
  // The owner's tool runs this same plan against the hosted database.
  expect(await firstOwner(db, 'bootstrap', ownerId, new Date())).toBe(false);
  expect(await firstOwner(db, 'invite', ownerId, new Date())).toBe(true);
  expect(await firstOwner(db, 'invite', ownerId, new Date())).toBe(false);
  await staff.cdp('Network.setExtraHTTPHeaders', { headers: { 'Cf-Access-Jwt-Assertion': assertion() } });
  const begin = async (title: string) => {
    await db.prepare('DELETE FROM rate_limit_counters').run();
    await staff.go('/auth?returnTo=/staff');
    await signIn(w, staff, email, 'Begin staff sign-in');
    await staff.click('#begin');
    await staff.title(title);
  };
  await begin('Enroll two passkeys');
  await staff.cdp('WebAuthn.enable');
  for (const last of [false, true]) {
    const { authenticatorId } = await staff.cdp('WebAuthn.addVirtualAuthenticator', { options: {
      protocol: 'ctap2', transport: 'usb', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    passkey = authenticatorId;
    await staff.click('#register');
    if (last) await staff.title('Save your recovery codes');
    else {
      await status(staff, 'different authenticator');
      await staff.cdp('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: false });
    }
  }
  expect(await firstOwner(db, 'bootstrap', ownerId, new Date())).toBe(true);
  expect(await firstOwner(db, 'bootstrap', ownerId, new Date())).toBe(false);
  await begin('Verify your passkey');
  await staff.click('#authenticate');
  await staff.title('Staff security');
  for (const [name, title] of [['orders', 'Orders'], ['cases', 'Cases'], ['refunds', 'Refund requests'], ['issues', 'Issues'], ['products', 'Products'], ['packages', 'Tebex packages'], ['access', 'Customer access'], ['store', 'Store status'], ['security', 'Staff security']]) {
    await tab(name!, title!);
  }
  clean();
}, 120_000);

it('journey 9b: puts products on sale with recorded rights, each change confirmed by passkey', async () => {
  await tab('packages', 'Tebex packages');
  await staff.click('#sync');
  await staff.wait("document.querySelector('dialog').open");
  await staff.click('#confirm');
  await status(staff, '3 active packages copied');

  for (const [title, packageId, delivery] of [['Pack for Tebex', '501', 'tebex'], ['File from this site', '502', 'site_file'], ['Extra product', '503', 'tebex']] as const) {
    await tab('products', 'Products');
    await openRow(title);
    await staff.title(title);
    if (packageId === '501') {
      // Without recorded rights the sale is refused and the reason is shown.
      await staff.evaluate(`{const f=document.querySelector('#map').elements;f.package.value='501';f.reason.value=${JSON.stringify(REASON)}};true`);
      await staff.click('#map button[type=submit]');
      await staff.wait("document.querySelector('dialog').open");
      await staff.click('#confirm');
      await staff.wait("document.querySelector('#error').textContent.includes('Record the rights')");
    }
    await staffWrite('#rights', { basis: 'own_work', delivery, reference: 'Synthetic record 1' }, 'Rights recorded');
    await staffWrite('#map', { package: packageId, reason: REASON }, 'Package saved');
    await staffWrite('#show', { reason: REASON }, 'Product published');
  }

  const bytes = 'synthetic archive';
  const sha = createHash('sha256').update(bytes).digest('hex');
  const bucket = await w.mf.getR2Bucket('FILES');
  await bucket.put('private/file.zip', bytes, { sha256: sha });
  await tab('products', 'Products');
  await openRow('File from this site');
  await staff.title('File from this site');
  await staffWrite('#file', { version: '1.0', name: 'file.zip', key: 'private/file.zip', sha, reason: REASON }, 'File published');
  // The forms start from what is saved, so saving one again changes nothing by accident.
  expect(await staff.evaluate("['#rights [name=basis]','#rights [name=delivery]','#rights [name=reference]','#map [name=package]'].map(s=>document.querySelector(s).value)"))
    .toEqual(['own_work', 'site_file', 'Synthetic record 1', '502']);
  await staff.screenshot('staff-product');
  expect(await db.prepare(`SELECT count(*) AS n FROM activity_log WHERE user_id = ? AND action LIKE 'commerce.%'`).bind(ownerId).first('n')).toBe(11);
  expect(await db.prepare('SELECT count(*) AS n FROM staff_confirmations WHERE used_at IS NULL').first('n')).toBe(1); // the refused sale
  clean();
}, 120_000);

it('journeys 1 to 3: a visitor browses and fills the cart, registers, and signs in again on the way to checkout', async () => {
  buyer = await open(w, browser);
  for (const [path, notice] of [
    ['/pricing', 'Plans and pricing. Subscription plans are not on sale yet. You can browse single products in the store.'],
    ['/welcome', 'Plans are not on sale yet, so this page confirms no subscription and no payment.'],
  ] as const) {
    await buyer.go(path);
    await says(buyer, 'Payment, tax and receipts are handled by Tebex.');
    expect((await text(buyer)).replace(/\s+/g, ' ')).toContain(notice);
    expect(await text(buyer)).not.toMatch(/free trial|unavailable|and subscription plans|\$10/i);
    await buyer.screenshot(path.slice(1));
  }
  await buyer.go('/store');
  await says(buyer, 'Pack for Tebex');
  expect(await text(buyer)).not.toContain('Preview only');
  await buyer.go('/products/pack');
  await says(buyer, 'Tax is added at checkout');
  expect(await text(buyer)).toContain('$12.50');
  await buyer.evaluate("document.querySelector('[data-add]').focus();true");

  // Keyboard only: open the cart, stay inside it, close it and return to the button.
  await press(buyer, 'Enter');
  await buyer.wait("document.querySelector('.cd-checkout') !== null && document.activeElement.matches('.cd-head button')");
  expect(await text(buyer)).toContain('$12.50');
  await press(buyer, 'Tab', true);
  expect(await buyer.evaluate("document.activeElement.matches('.cd a:last-of-type, .cd button')")).toBe(true);
  await press(buyer, 'Tab');
  expect(await buyer.evaluate("document.activeElement.matches('.cd-head button')")).toBe(true);
  await press(buyer, 'Escape');
  await buyer.wait("!document.querySelector('.cd-wrap').classList.contains('open') && document.activeElement.matches('[data-add]')");

  await buyer.go('/products/file');
  await buyer.click('[data-add]');
  await buyer.go('/cart');
  await says(buyer, '$17.50');
  await buyer.screenshot('cart');
  await buyer.evaluate(`document.querySelector('[data-rm]').click();true`);
  await buyer.wait("document.querySelector('#cart .total')?.textContent.includes('$5.00')");
  expect(await buyer.evaluate("document.querySelector('#cart').innerText")).not.toContain('Pack for Tebex');

  // Signed out: checkout asks for an account and comes back afterwards.
  await buyer.go('/account/checkout');
  await buyer.title('Your account');
  await signUp(buyer, shopper);
  await buyer.click('#out');
  await buyer.title('Welcome back');
  await buyer.go('/account/checkout');
  await buyer.title('Your account');
  await db.prepare('DELETE FROM rate_limit_counters').run();
  await buyer.click('#view a');
  await signIn(w, buyer, shopper, 'Checkout');
  expect(await text(buyer)).toContain('File from this site');
  await buyer.go('/account/library');
  await says(buyer, 'No products yet');
  clean();
}, 120_000);

it('journeys 4 to 6: signs in at Tebex, pays, and finds the order and one download in the library', async () => {
  await cart('pack', 'file');
  const ident = await payPage();
  // Tebex received no address of a private page.
  expect(outside.map((r) => new URL(r.url).origin)).toEqual([SIGNIN, PAY]);
  expect(outside.every((r) => r.referer === undefined)).toBe(true);
  expect(w.tebex.baskets.get(ident)!.packages.map((p) => p.id)).toEqual([501, 502]);

  await back(ident, 'cancel');
  await buyer.title('Checkout cancelled');
  expect((await api(buyer, 'account/entitlements'))[1]).toEqual([]);

  // Coming back proves nothing. Only the signed event opens the library.
  await back(ident, 'complete');
  await buyer.title('Waiting for confirmation');
  expect((await api(buyer, 'account/entitlements'))[1]).toEqual([]);
  const subject = w.tebex.pay(ident);
  expect(await tebexEvent(w, 'payment.completed', subject)).toBe(200);
  await buyer.title('Payment confirmed');
  await buyer.screenshot('payment-confirmed');
  await buyer.wait("localStorage.getItem('fivemdepot-cart')==='[]'");
  await remember('first', subject);

  await buyer.go('/account/orders');
  await says(buyer, 'Paid · $17.50');
  await buyer.go('/account/library');
  await says(buyer, 'Delivered by Tebex');
  await buyer.cdp('Browser.setDownloadBehavior', { behavior: 'allow', browserContextId: buyer.browserContextId, downloadPath: dir });
  await buyer.click('[data-download]');
  await status(buyer, 'file.zip');
  await expect.poll(() => readdirSync(dir).includes('file.zip')).toBe(true);
  expect(readFileSync(join(dir, 'file.zip'), 'utf8')).toBe('synthetic archive');
  await buyer.screenshot('library');

  await buyer.go('/products/pack');
  await says(buyer, 'In your library');
  await cart('pack');
  await buyer.go('/account/checkout');
  await buyer.title('Already yours');
  await db.prepare('DELETE FROM rate_limit_counters').run(); // the sign-in alerts above used up this address's hourly notices
  expect((await scheduled()).outcome).toBe('ok');
  const subjects = () => w.mails.filter((m) => m.to[0] === shopper).map((m) => m.subject);
  await expect.poll(() => subjects().filter((s) => s.includes('order is confirmed')).length).toBe(1);
  expect((await scheduled()).outcome).toBe('ok');
  expect(subjects().filter((s) => s.includes('order is confirmed'))).toHaveLength(1);
  clean();
}, 120_000);

it('journey 7: a repeated event changes nothing, a wrong amount waits for staff', async () => {
  const count = (table: string) => db.prepare('SELECT count(*) AS n FROM ' + table).first<number>('n');
  const before = [await count('orders'), await count('entitlements')];
  const id = randomUUID();
  expect(await tebexEvent(w, 'payment.completed', orders.first!.subject, id)).toBe(200);
  expect(await tebexEvent(w, 'payment.completed', orders.first!.subject, id)).toBe(200);
  expect([await count('orders'), await count('entitlements')]).toEqual(before);

  await cart('extra');
  const ident = await payPage();
  const cent = { amount: '0.01', currency: 'USD' };
  const subject = w.tebex.pay(ident, { price: cent, price_paid: cent });
  expect(await tebexEvent(w, 'payment.dispute.won', subject, undefined, '2026-12-02T00:00:00Z')).toBe(200);
  expect(await tebexEvent(w, 'payment.completed', subject)).toBe(200);
  await back(ident, 'complete');
  await buyer.title('Order received');
  expect(await text(buyer)).toContain('Being checked');
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(403);
  await remember('wrong', subject);
  expect((await orderMails()).at(-1)).toBe('Your order is being checked');

  await tab('issues', 'Issues');
  await says(staff, subject.transaction_id);
  await staff.screenshot('staff-issues');
  await staff.click('#see0');
  await staff.title('Order');
  expect(await text(staff)).toContain('In review');
  // The owner decides to take it. Only then the product opens.
  await staffWrite('#status-form', { reason: REASON }, 'Order accepted');
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(200);
  await tab('issues', 'Issues');
  expect((await orderMails()).filter((s) => s === 'Your order is confirmed')).toHaveLength(2);
  while (await staff.evaluate("!!document.querySelector('#resolve0')")) await staffWrite('#resolve0', { reason: REASON }, 'Issue resolved');
  await says(staff, 'No open issues');
  clean();
}, 120_000);

it('journey 8: a refund request, the decision, the refund at Tebex and a dispute each change the access', async () => {
  // A copy of the database from before the refund, for journey 10.
  copyDatabase('orders');

  await buyer.go('/account/orders');
  await buyer.evaluate(`document.querySelector('[data-order="${orders.first!.id}"]').click();true`);
  await buyer.title('Order');
  await buyer.fill('reason', 'It does not fit my server');
  await buyer.click(SUBMIT);
  await status(buyer, 'Refund request sent');
  await tab('refunds', 'Refund requests');
  expect(await text(staff)).toContain('It does not fit my server');
  await staffWrite('#decide0', { decision: 'approved', reason: REASON }, 'Decision saved');
  // The decision moves no money, takes no access and is not shown as a refund.
  await buyer.go('/account/orders');
  await buyer.evaluate(`document.querySelector('[data-order="${orders.first!.id}"]').click();true`);
  await buyer.title('Order');
  expect(await text(buyer)).toContain('Refund request: approved by us, not yet confirmed by Tebex');
  expect((await orderMails()).filter((s) => /refund/i.test(s))).toEqual([]);
  expect((await api(buyer, 'account/entitlements'))[1]).toHaveLength(3);
  const token = (await buyer.evaluate(`(async()=>{const s=(await(await fetch('/api/v2/auth/session')).json()).data;
    return (await(await fetch('/api/v2/account/products/file/download',{method:'POST',headers:{'X-CSRF-Token':s.csrf,'Content-Type':'application/json'},body:'{}'})).json()).data.url})()`)) as string;

  expect(await tebexEvent(w, 'payment.refunded', orders.first!.subject)).toBe(200);
  await buyer.go('/account/library');
  await says(buyer, 'Extra product');
  expect(await text(buyer)).not.toContain('Pack for Tebex');
  expect((await api(buyer, token.replace('/api/v2/', '')))[0]).toBe(404); // a link from before the refund
  expect((await orderMails()).at(-1)).toBe('Tebex reported your refund');
  expect(await tebexEvent(w, 'payment.completed', orders.first!.subject)).toBe(200); // late and older
  expect((await api(buyer, 'account/products/pack/access'))[0]).toBe(403);

  expect(await tebexEvent(w, 'payment.dispute.opened', orders.wrong!.subject)).toBe(200);
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(403);
  await buyer.go('/account/orders');
  await says(buyer, 'In dispute, access paused');
  expect((await orderMails()).at(-1)).toBe('Your order is in dispute');
  expect(await tebexEvent(w, 'payment.dispute.won', orders.wrong!.subject)).toBe(200);
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(200);
  // Older news that arrives late does not close it again.
  expect(await tebexEvent(w, 'payment.dispute.opened', orders.wrong!.subject, undefined, '2026-12-01T00:00:00+00:00')).toBe(200);
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(200);
  const told = await orderMails();
  expect(told.at(-1)).toBe('Your order is open again');
  expect(await orderMails()).toEqual(told);
  await tab('access', 'Customer access');
  await staff.fill('user', await userId(shopper));
  await staff.click('#who button');
  await says(staff, 'Extra product');
  expect((await api(buyer, 'admin/orders'))[0]).toBe(403);
  clean();
}, 120_000);

it('a paused order, a reported purchase and their cases: the customer keeps the order and reads the truth', async () => {
  const { subject, id } = orders.wrong!;
  await tab('orders', 'Orders');
  await openRow(subject.transaction_id);
  await staff.title('Order');
  await staffWrite('#pause', { reason: REASON }, 'Access paused');
  expect(await text(staff)).toContain('On hold');
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(403);
  await buyer.go('/account/orders');
  await says(buyer, 'On hold, we are checking this order');
  expect(await text(buyer)).toContain('You keep your rights to this order and its refund');
  await buyer.screenshot('order-on-hold');
  expect((await orderMails()).at(-1)).toBe('News about your order');

  await staff.click('#case0');
  await staff.wait("document.querySelector('h1').textContent.startsWith('Case ') && !document.querySelector('[aria-busy]')");
  await staff.screenshot('staff-case');
  await staffWrite('#settle', { outcome: 'released', reason: REASON }, 'Case settled');
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(200);
  expect(await db.prepare('SELECT status FROM orders WHERE id = ?').bind(id).first('status')).toBe('paid');

  // Somebody names a payment that is not theirs. It becomes a case, never an order of theirs. Keyboard only.
  await buyer.go('/account/orders');
  await buyer.fill('transaction', 'tbx-of-somebody-else');
  await buyer.fill('statement', 'I bought the police pack yesterday');
  await buyer.evaluate("document.querySelector('#claim [name=statement]').focus();true");
  await press(buyer, 'Enter');
  await status(buyer, 'is open');
  await says(buyer, 'Your case never runs out');
  await buyer.screenshot('reported-purchase');
  await tab('cases', 'Cases');
  await openRow('reported by a customer');
  await staff.wait("!!document.querySelector('#link')");
  expect(await text(staff)).toContain('A report is no proof');
  await staff.evaluate(`document.querySelector('#link').elements.reason.value=${JSON.stringify(REASON)};true`);
  await staff.click('#link button[type=submit]');
  await staff.wait("document.querySelector('dialog').open");
  await staff.click('#confirm');
  await staff.wait("document.querySelector('#error').textContent.length > 0");
  await staffWrite('#settle', { outcome: 'closed', reason: REASON }, 'Case settled');
  expect(await db.prepare("SELECT count(*) AS n FROM orders WHERE transaction_id = 'tbx-of-somebody-else'").first('n')).toBe(0);
  await buyer.go('/account/orders');
  await says(buyer, 'ask Tebex to check your receipt');
  expect(await text(buyer)).not.toContain('Tebex processed it');
  clean();
}, 120_000);

it('fits narrow and wide screens in both themes', async () => {
  await cart('extra', 'pack');
  for (const width of [320, 390, 1440]) {
    for (const page of [buyer, staff]) await page.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    const overflow = (page: Page) => page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    for (const theme of ['dark', 'light']) {
      await buyer.evaluate(`localStorage.setItem('fivedepot_theme','${theme}');true`);
      for (const [path, ready] of [['/store', 'Pack for Tebex'], ['/products/pack', 'Tax is added'], ['/cart', 'Order summary'], ['/account/checkout', 'Edit cart'], ['/account/library', 'Extra product'], ['/account/orders', 'Details']]) {
        await buyer.go(path!);
        await says(buyer, ready!);
        expect(await overflow(buyer), path + ' ' + width).toBe(0);
        await pause(50);
        await buyer.screenshot(`${path!.slice(1).replaceAll('/', '-')}-${theme}-${width}`);
        if (path === '/account/checkout' && width >= 390) {
          await buyer.evaluate("document.querySelector('a[href=\"/cart.html\"]').focus();true");
          await press(buyer, 'Enter');
          await says(buyer, 'Order summary');
        }
      }
    }
    for (const [name, title] of [['orders', 'Orders'], ['cases', 'Cases'], ['store', 'Store status']] as const) {
      await tab(name, title);
      expect(await overflow(staff), `staff ${name} ${width}`).toBe(0);
      await staff.screenshot(`staff-${name}-${width}`);
    }
  }
  clean();
}, 120_000);

it('journey 10: an older copy stays closed until two people compared it and the owner opens it, and gives nothing back unproved', async () => {
  const epoch = 'restored-1';
  // The register is a database of its own, so it did not go back in time with the shop.
  copyDatabase('entries');
  const restored = world({ ...SHOP, COMMERCE_DATA_EPOCH: epoch }, code, assets, true, join(dir, 'restored'));
  const live = staff;
  let other: Browser | undefined;
  try {
    const copy = await restored.mf.getD1Database('DB');
    const usable = async () => (await copy.prepare('SELECT count(*) AS n FROM usable_access').first<number>('n'))!;
    expect(await usable()).toBe(3);
    const quote = await restored.mf.dispatchFetch(`${ORIGIN}/api/v2/store/quote?items=pack`);
    expect(quote.status).toBe(503);
    await quote.arrayBuffer();
    const retry = events.find((event) => event.type === 'payment.completed' && event.subject === orders.first!.subject)!;
    expect(await sendEvent(restored, retry.type, retry.subject, retry.id, retry.date)).toBe(503);

    await recovery.closeForRecovery(copy, epoch);
    const cutoff = new Date().toISOString();
    const entries = await readEntries(await restored.mf.getD1Database('REGISTER'));
    const last = entries.at(-1)!;
    const list = [...w.tebex.payments.values()].map((p) => ({ ...p, status: { id: p === orders.first!.subject ? 2 : 1 } }));
    const input = {
      meta: { store: last.store, environment: 'preview', revision: 'synthetic', epoch, cutoff, wayBack: 'Synthetic restore', rollback: 'Synthetic copy', closure: { at: cutoff, lastSeq: last.seq, witness: 'Synthetic witness' } },
      register: entries, copies: ['Synthetic Person A', 'Synthetic Person B'].map((holder) => ({ holder, throughSeq: last.seq, matches: true })),
      provider: { from: '2020-01-01T00:00:00.000Z', to: cutoff, pages: [list.length], pageCount: 1, total: list.length, payments: list, events, eventTotal: events.length },
      accounts: { through: cutoff, source: 'Synthetic list', states: [], owners: [ownerId] },
    };
    const result = await recovery.runCheck(await recovery.takeSnapshot(copy), input);
    expect(result.report.blockers).toEqual([]);
    expect(new Set(result.report.findings.filter((x) => x.tx === orders.first!.subject.transaction_id).map((x) => x.code))).toContain('outcome_differs');
    const { runId } = await recovery.applyFindings(copy, result, 'Synthetic Person A', new Date());
    expect(await usable()).toBe(0);
    expect(await copy.prepare('SELECT count(*) AS n FROM sessions WHERE revoked_at IS NULL').first('n')).toBe(0);
    expect((await copy.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);

    // The owner signs in with both factors while the store is closed, and cannot open it alone.
    await copy.prepare('DELETE FROM rate_limit_counters').run();
    other = await launch(restored, 'restored-profile');
    staff = await open(restored, other);
    await staff.cdp('Network.setExtraHTTPHeaders', { headers: { 'Cf-Access-Jwt-Assertion': assertion() } });
    await staff.cdp('WebAuthn.enable');
    const { authenticatorId } = await staff.cdp('WebAuthn.addVirtualAuthenticator', { options: {
      protocol: 'ctap2', transport: 'usb', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
    const { credentials } = await live.cdp('WebAuthn.getCredentials', { authenticatorId: passkey });
    for (const credential of credentials) await staff.cdp('WebAuthn.addCredential', { authenticatorId, credential });
    await staff.go('/auth?returnTo=/staff');
    await signIn(restored, staff, 'owner@gmail.com', 'Begin staff sign-in');
    await staff.click('#begin');
    await staff.title('Verify your passkey');
    await staff.click('#authenticate');
    await staff.title('Staff security');
    await tab('store', 'Store status');
    await says(staff, 'A second person has to repeat the comparison');
    expect(await staff.evaluate("!!document.querySelector('#open-store')")).toBe(false);
    await staff.click('#tab-orders');
    await says(staff, 'This screen is not available');
    const again = await recovery.runCheck(await recovery.takeSnapshot(await w.mf.getD1Database('DB')), input);
    expect(again.fingerprint).not.toBe(result.fingerprint); // another database gives another result
    await recovery.confirmRun(copy, runId, result.fingerprint, 'Synthetic Person B', new Date());
    await tab('store', 'Store status');
    await staff.screenshot('store-closed');
    await staffWrite('#open-store', { reason: REASON }, 'The store is open');

    // Open again: the customer finds both orders on hold, with a case and no access.
    const page = await open(restored, other);
    await page.go('/auth?returnTo=/account/orders');
    await signIn(restored, page, shopper, 'Orders');
    expect(await text(page)).toContain('On hold, we are checking this order');
    for (const slug of ['pack', 'file', 'extra']) expect((await api(page, `account/products/${slug}/access`))[0]).toBe(403);
    await page.screenshot('restored-orders');
    // Tebex sends what the copy lost. The refund ends the first order for good.
    for (const e of events) expect(await sendEvent(restored, e.type, e.subject, e.id, e.date)).toBe(200);
    expect((await api(page, 'account/products/pack/access'))[0]).toBe(403);
    await page.go('/account/orders');
    await says(page, 'Refunded');
    // The other order comes back only after a person settled its case on the facts.
    expect((await api(page, 'account/products/extra/access'))[0]).toBe(403);
    await tab('orders', 'Orders');
    await openRow(orders.wrong!.subject.transaction_id);
    await staff.title('Order');
    await staff.click('#case0');
    await staffWrite('#settle', { outcome: 'released', reason: REASON }, 'Case settled');
    // Its dispute ended while it was on hold. The case says the records agree, the owner still accepts the order.
    expect((await api(page, 'account/products/extra/access'))[0]).toBe(403);
    await staff.click('#order');
    await staffWrite('#status-form', { reason: REASON }, 'Order accepted');
    expect((await api(page, 'account/products/extra/access'))[0]).toBe(200);
    expect(other.violations).toEqual([]);
  } finally {
    staff = live;
    other?.close();
    await restored.mf.dispose();
  }
}, 120_000);

it('keeps a mixed refund and dispute closed on the preview and sends only current notices', async () => {
  const { subject, id } = orders.wrong!;
  const tx = subject.transaction_id;
  const changed = { ...subject, price: { amount: '3.00', currency: 'USD' } };
  w.tebex.payments.set(tx, changed);
  await db.prepare("UPDATE orders SET created_at = ? WHERE id = ?").bind(new Date(Date.now() - 8 * 86400000).toISOString(), id).run();
  await db.prepare("DELETE FROM commerce_checks WHERE kind = 'order' AND ref = ?").bind(id).run();
  await orderMails();
  const issues = () => db.prepare("SELECT count(*) AS n FROM commerce_issues WHERE order_id = ? AND kind = 'payment_changed'").bind(id).first('n');
  expect(await issues()).toBe(1);
  expect(await tebexEvent(w, 'payment.completed', changed)).toBe(200);
  expect(await issues()).toBe(1);
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(200);

  expect(await tebexEvent(w, 'payment.dispute.opened', subject)).toBe(200);
  expect(await tebexEvent(w, 'payment.refunded', { ...changed, price_paid: changed.price })).toBe(200);
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(403);
  const inspect = async () => {
    await tab('orders', 'Orders');
    await says(staff, tx);
    await openRow(tx);
    await staff.title('Order');
    return staff.evaluate("!!document.querySelector('#status-form')");
  };
  expect(await inspect()).toBe(false);
  expect(await text(staff)).toContain('refund_unclear');
  expect((await orderMails()).at(-1)).toBe('Your order is in dispute');
  expect(await tebexEvent(w, 'payment.dispute.won', subject)).toBe(200);
  expect((await api(buyer, 'account/products/extra/access'))[0]).toBe(403);
  expect(await inspect()).toBe(true);
  const sent = await orderMails();
  expect(sent.at(-1)).toBe('Your order is being checked');
  expect(await orderMails()).toEqual(sent);
  clean();
}, 120_000);

it('a decision on a page that is out of date is refused, and an order without a known buyer offers none to pick', async () => {
  const { subject, id } = orders.wrong!;
  const order = async (tx: string) => {
    await tab('orders', 'Orders');
    await says(staff, tx);
    await openRow(tx);
    await staff.title('Order');
  };
  const decisions = () => db.prepare("SELECT count(*) AS n FROM activity_log WHERE entity_id = ? AND action = 'commerce.order.status_change'").bind(id).first<number>('n');
  const before = (await decisions())!;
  await order(subject.transaction_id);
  // Another refund arrives while the owner is reading. The passkey is still given, the order stays closed.
  const four = { amount: '4.00', currency: 'USD' };
  expect(await tebexEvent(w, 'payment.refunded', { ...subject, price: four, price_paid: four })).toBe(200);
  await staff.evaluate(`{const f=document.querySelector('#status-form').elements;f.reason.value=${JSON.stringify(REASON)}};true`);
  await staff.click('#status-form button[type=submit]');
  await staff.wait("document.querySelector('dialog').open");
  await staff.click('#confirm');
  await staff.wait("document.querySelector('#error').textContent.includes('This order changed')");
  expect([await decisions(), (await api(buyer, 'account/products/extra/access'))[0]]).toEqual([before, 403]);
  await order(subject.transaction_id);
  await staffWrite('#status-form', { reason: REASON }, 'Order accepted');
  expect([await decisions(), (await api(buyer, 'account/products/extra/access'))[0]]).toEqual([before + 1, 200]);

  // A payment that names nobody stays without a buyer. Staff cannot choose one, only a proved claim can.
  const tx = 'tbx-without-a-buyer';
  expect(await tebexEvent(w, 'payment.completed', { ...subject, transaction_id: tx, custom: null })).toBe(200);
  await order(tx);
  expect(await staff.evaluate("['#buyer','#grant','#status-form'].some(s=>document.querySelector(s))")).toBe(false);
  expect((await api(staff, `admin/orders?q=${tx}`))[1][0]).toMatchObject({ userId: null, status: 'on_hold' });
  await staff.click('#case0');
  await staff.wait("!!document.querySelector('#settle')");
  expect(await staff.evaluate("!!document.querySelector('#link')")).toBe(false); // nobody claimed it
  await staff.screenshot('staff-lost-buyer');
  clean();
}, 120_000);
