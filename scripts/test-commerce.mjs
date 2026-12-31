// Commerce in a real browser against the local Worker and D1. Signed synthetic events, no provider, no payment.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chrome } from './identity-chrome.mjs';
import { lab } from './identity-lab.mjs';

const { worker, dir, control } = await lab();
console.log('Disposable lab', dir);
let browser, shop;
try {
  const slug = 'example-police-job';
  const packageId = await control('sell', { slug, minor: 1999 });
  browser = await chrome(dir);
  const p = await browser.page();
  const submit = 'form button[type=submit]';
  const text = () => p.evaluate('document.querySelector("#view").textContent');
  /** @param {string} path @param {string} [method] @param {Record<string,string>} [headers] */
  const status = (path, method = 'GET', headers = {}) => p.evaluate(`fetch('/api/v2/${path}',${JSON.stringify({ method, headers })}).then(r=>r.status)`);

  const email = 'buyer@example.invalid';
  async function link() {
    for (let i = 0; i < 40; i++) {
      const found = /** @type {{to:string,link?:string}[]} */ (await control('mail')).find(m => m.to === email && m.link);
      if (found?.link) return found.link;
      await pause(75);
    }
    throw new Error('No captured proof');
  }
  await p.go('/auth?mode=register');
  await p.fill('email', email);
  await p.click('input[type=checkbox]');
  await p.click(submit);
  await p.title('Check your email');
  await p.go(await link());
  await p.title('Verify your email');
  await p.click(submit);
  await p.title('Finish your profile');
  await p.fill('displayName', 'Synthetic Buyer');
  for (const box of await p.evaluate("Array.from(document.querySelectorAll('form input[type=checkbox]')).map((_,i)=>i)"))
    await p.evaluate(`{const b=document.querySelectorAll('form input[type=checkbox]')[${box}];if(!b.checked)b.click()};true`);
  await p.click(submit);
  await p.title('Profile');
  console.log('Real registration and session');

  await p.go('/account/library');
  await p.title('My products');
  assert.match(await text(), /No products yet/);
  assert.equal(await status(`account/products/${slug}/access`), 403);

  /** @param {string} type @param {object} subject */
  const tebex = async (type, subject) => assert.equal(await control('tebex', {
    id: randomUUID(), type, date: new Date().toISOString(), subject }), 200);
  /** @returns {Promise<string>} */
  async function buy() {
    await p.go('/account/checkout?product=' + slug);
    await p.title('Checkout');
    assert.match(await text(), /Example Police Job/);
    await p.click('#pay');
    await p.title('Waiting for confirmation');
    return p.evaluate("new URLSearchParams(location.search).get('ref')");
  }
  /** @param {string} ref @param {string} tx @param {number} amount */
  const payment = (ref, tx, amount) => ({
    transaction_id: tx, price: { amount, currency: 'USD' }, custom: { order_ref: ref },
    products: [{ id: packageId, name: 'Example Police Job', quantity: 1, base_price: { amount: 19.99, currency: 'USD' }, paid_price: { amount, currency: 'USD' } }],
  });

  // Returning from the payment page unlocks nothing. Only the signed event does.
  const ref = await buy();
  assert.equal(await status(`account/products/${slug}/access`), 403);
  const tx = 'TX-LAB-' + randomUUID();
  await tebex('payment.completed', payment(ref, tx, 19.99));
  await p.title('Payment confirmed');
  await p.screenshot('payment-confirmed');
  await p.go('/account/library');
  await p.title('My products');
  await p.click('[data-product]');
  await p.wait("/access confirmed/.test(document.querySelector('#status').textContent)");
  assert.equal(await status(`account/products/${slug}/access`), 200);
  console.log('Checkout, signed payment, library and delivery gate');

  // An owned product is never offered for payment again.
  await p.go('/account/checkout?product=' + slug);
  await p.title('Already yours');
  assert.equal(await p.evaluate("document.querySelector('#pay')"), null);

  await tebex('payment.dispute.opened', { transaction_id: tx, price: { amount: 19.99, currency: 'USD' } });
  assert.equal(await status(`account/products/${slug}/access`), 403);
  await tebex('payment.dispute.won', { transaction_id: tx, price: { amount: 19.99, currency: 'USD' } });
  assert.equal(await status(`account/products/${slug}/access`), 200);
  console.log('Dispute pauses access, a win restores it');

  await p.go('/account/orders');
  await p.title('Orders');
  assert.match(await text(), /Paid · \$19\.99/);
  await p.click('[data-order]');
  await p.title('Order');
  await p.fill('reason', 'Synthetic refund reason');
  await p.click(submit);
  await p.title('Orders');
  await p.click('[data-order]');
  await p.title('Order');
  assert.match(await text(), /Refund request: sent, a person will review it/);
  await tebex('payment.refunded', { transaction_id: tx, price: { amount: 19.99, currency: 'USD' } });
  await p.go('/account/library');
  await p.title('My products');
  assert.match(await text(), /No products yet/);
  assert.equal(await status(`account/products/${slug}/access`), 403);
  console.log('Refund request, Tebex refund, access removed');

  const second = await buy();
  await tebex('payment.completed', payment(second, 'TX-LAB-' + randomUUID(), 0.01));
  await p.title('Order received');
  assert.match(await text(), /Being checked/);
  assert.equal(await status(`account/products/${slug}/access`), 403);
  console.log('A wrong amount waits for review without access');

  // Written by a page without the session's token, and staff routes for a customer.
  assert.equal(await status('store/checkout', 'POST', { 'X-CSRF-Token': 'x'.repeat(43) }), 419);
  assert.equal(await status('admin/orders'), 403);
  for (const width of [390, 1440]) {
    await p.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    await p.go('/account/orders');
    await p.title('Orders');
    assert.equal(await p.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth'), 0);
    await p.screenshot('orders-' + width);
  }
  const other = await browser.page();
  await other.go('/auth');
  assert.equal(await other.evaluate("fetch('/api/v2/account/orders').then(r=>r.status)"), 401);
  assert.deepEqual(browser.violations, []);
  console.log('CSRF, staff and signed-out refusals, no overflow, no page errors or external requests');
  // Every page leads to the four texts, by mouse and by keyboard. The lab shows marked samples.
  // Shop pages send their own site a referrer, so this walk has its own signed-out browser.
  const folder = join(dir, 'texts');
  mkdirSync(folder);
  shop = await chrome(folder, false, { storefront: true, external: ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'] });
  const q = await shop.page();
  const texts = /** @type {const} */ ([['/terms', 'Terms of Service'], ['/privacy', 'Privacy Policy'], ['/refunds', 'Refund Policy'], ['/contact', 'Contact us']]);
  for (const width of [390, 1440]) {
    await q.cdp('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false });
    for (const from of ['/', '/store', '/products/' + slug, '/cart', '/auth', '/staff', '/contact']) {
      for (const [path, title] of texts) {
        await q.go(from);
        const link = `Array.from(document.querySelectorAll('footer a')).find(a=>new URL(a.href).pathname===${JSON.stringify(path)})`;
        await q.wait(`!!(${link})`);
        if (from === '/store') {
          await q.evaluate(`${link}.focus();true`);
          for (const type of ['keyDown', 'keyUp']) await q.cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
        } else await q.evaluate(`${link}.click();true`);
        await q.wait(`location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent===${JSON.stringify(title)}`);
        assert.equal(await q.evaluate("document.querySelector('[data-legal]').dataset.legal"), 'sample');
        assert.equal(await q.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth'), 0);
        // Account and staff pages tell nobody where the person came from.
        if (from === '/auth' || from === '/staff') assert.equal(await q.evaluate('document.referrer'), '');
        if (from === '/') await q.screenshot(path.slice(1) + '-' + width);
      }
    }
  }
  for (const [from, to] of /** @type {[string, string][]} */ ([['/refund-policy', '/refunds'], ['/support', '/contact']])) {
    await q.evaluate(`location.href=${JSON.stringify(from)};true`);
    await q.wait(`location.pathname===${JSON.stringify(to)}&&!!document.querySelector('[data-legal]')`);
  }
  console.log('Terms, privacy, refunds and contact from every page, mouse and keyboard');
  assert.deepEqual(shop.violations, []);
} finally {
  shop?.close();
  if (browser) {
    writeFileSync(join(dir, 'requests.log'), browser.events.join('\n') + '\n');
    browser.close();
  }
  await worker.dispose();
}
