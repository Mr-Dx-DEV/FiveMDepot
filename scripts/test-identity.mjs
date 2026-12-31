import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
/** @typedef {Awaited<ReturnType<Awaited<ReturnType<typeof import('./identity-chrome.mjs').chrome>>['page']>>} LabPage */
const operatorModule = '../worker/src/lib/staff-operator.ts';
/** @type {{offlineAttempt:(input:{environment:'development',action:string,target:string},now:Date)=>{list:[string,string[]][]|null}}} */
const { offlineAttempt } = await import(operatorModule);
import { lab, origin } from './identity-lab.mjs';
import { chrome } from './identity-chrome.mjs';

const { worker, dir, persist, control } = await lab();
console.log('Disposable lab',dir);
let browser;
/** @type {DatabaseSync | undefined} */
let connection;
try {
  const folder = join(persist,'v3/d1/miniflare-D1DatabaseObject');
  // The folder also holds the decision register. Only the shop database has accounts.
  const files = readdirSync(folder).filter(f => /^[a-f0-9]{64}\.sqlite$/.test(f));
  for (const file of files) {
    const open = new DatabaseSync(join(folder,file));
    if (open.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='users'").get()) connection = open;
    else open.close();
  }
  assert(connection);
  const db = connection;
  db.exec('PRAGMA foreign_keys=ON');
  function integrity() {
    const ledger = db.prepare('SELECT name FROM d1_migrations ORDER BY id').all();
    // This disposable lab replays the combined legacy Worker chain. The two
    // Kwelq staging databases have their own, independent migration histories.
    const names = ledger.map(row => String(row.name));
    assert.deepEqual(names, readdirSync('worker/migrations').filter(name => name.endsWith('.sql')).sort());
    assert.deepEqual(names.map(name => name.slice(0,4)), [
      ...Array.from({length:28}, (_, i) => String(i+1).padStart(4,'0')), '0030', '0031', '0032',
    ]);
    assert.equal(names.at(-1),'0032_agency_enquiries.sql');
    assert.equal(db.prepare('PRAGMA integrity_check').get()?.integrity_check,'ok');
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
    console.log('D1 0001–0028 and 0030–0032, empty replay, integrity ok, no FK violations');
  }
  integrity();
  for (const [path,status] of /** @type {[string, number][]} */ ([['/auth',200],['/auth.html',307],['/staff.html',307],['/account.html',307],
    ['/dashboard?tab=profile',301],['/dashboard/buyer?tab=settings',301],['/account/sessions',200],['/staff/unknown',404],
    ['/auth/verify',200],['/auth/reauth',200],['/auth/sign-in',200],['/auth/google/callback',303]])) {
    for (const method of ['GET','HEAD']) {
      const r = await globalThis.fetch(origin + path,{method,redirect:'manual'});
      assert.equal(r.status,status,path);
      assert.equal(r.headers.get('referrer-policy'),'no-referrer',path);
      assert.equal(r.headers.get('cache-control'),'no-store',path);
      assert.match(r.headers.get('content-security-policy') || '',/default-src 'none'/);
      assert.match(r.headers.get('x-robots-tag') || '',/noindex/);
      if (status===301) assert.equal(r.headers.get('location'),'/account/profile');
      await r.arrayBuffer();
    }
  }
  assert.equal((await globalThis.fetch(origin+'/store')).status,200);
  console.log('Local routes, GET/HEAD, CSP, referrer, cache, robots, catalogue passed');
  browser = await chrome(dir);
  const p = await browser.page();
  const email = 'member@example.invalid';
  const submit = 'form button[type=submit]';
  /** @type {{to:string, link?:string}[]} */
  const inbox = [];
/** @param {string} to */
  async function link(to) {
    for (let i=0;i<40;i++) {
      const batch = await control('mail');
      assert(Array.isArray(batch));
      inbox.push(...batch);
      const j = inbox.findIndex(m => m.to===to && m.link);
      if (j>=0) return String(inbox.splice(j,1)[0]?.link);
      await pause(75);
    }
    throw new Error('No captured proof');
  }
/** @param {LabPage} page */
  async function mail(page,signup=false,to=email) {
    await page.go(signup?'/auth?mode=register':'/auth');
    await page.fill('email',to);
    await page.click('input[type=checkbox]');
    await page.click(submit);
    await page.title('Check your email');
    return link(to);
  }
/** @param {LabPage} page @param {string} url @param {string} title */
  async function proof(page,url,title) {
    await page.go(url);
    await page.title(title);
    assert.equal(await page.evaluate('location.hash + document.referrer + document.cookie'),'');
    assert.match(await page.evaluate('document.querySelector("#view").textContent'),/\*\*\*@example.invalid/);
  }
/** @param {LabPage} page */
  async function login(page) {
    await proof(page,await mail(page),'Confirm sign-in');
    await page.click(submit);
    await page.title('Profile');
  }
/** @param {LabPage} page @param {string} name */
  async function matrix(page,name) {
    for (const theme of ['dark','light']) {
      if (await page.evaluate('document.documentElement.dataset.theme')!==theme) await page.click('#theme');
      await page.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      for (const width of [320,390,768,1280]) {
        await page.cdp('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:false});
        const result = await page.evaluate('[innerWidth,document.documentElement.scrollWidth-document.documentElement.clientWidth,document.documentElement.dataset.theme]');
        assert.deepEqual(result,[width,0,theme]);
        assert(await page.evaluate("Array.from(document.querySelectorAll('input')).every(el=>parseFloat(getComputedStyle(el).fontSize)>=16)"));
        await page.screenshot(name+'-'+theme+'-'+width);
      }
    }
    const accessible = await page.cdp('Accessibility.getFullAXTree');
    assert(accessible.nodes.some(/** @param {{role:{value:string}}} n */ n=>n.role?.value==='heading'));
    await page.evaluate("document.documentElement.style.zoom='200%'");
    assert(await page.evaluate("document.documentElement.scrollWidth===document.documentElement.clientWidth"));
    await page.evaluate("document.documentElement.style.zoom=''");
    await page.cdp('Emulation.setEmulatedMedia',{features:[{name:'forced-colors',value:'active'}]});
    assert(await page.evaluate("matchMedia('(forced-colors: active)').matches"));
    await page.cdp('Emulation.setEmulatedMedia',{features:[]});
    console.log(name,'both themes, 320/390/768/1280, no overflow, reduced motion and forced colors emulation');
  }
  await p.go('/auth');
  await matrix(p,'signin');
  await p.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Tab',windowsVirtualKeyCode:9});
  assert.equal(await p.evaluate('document.activeElement.name'),'email');
  const registration = await mail(p,true);
  await proof(p,registration,'Verify your email');
  assert(!browser.events.includes('POST /api/v2/auth/verify-email'));
  await matrix(p,'masked');
  const history = await p.cdp('Page.getNavigationHistory');
  assert(history.entries.every(/** @param {{url:string}} item */ item => !item.url.includes('#token=')));
  await p.go('/auth/verify');
  await p.title('Open a fresh link');
  await proof(p,registration,'Verify your email');
  await p.click(submit);
  await p.title('Finish your profile');
  await p.go('/auth');
  await p.title('Finish your profile');
  await matrix(p,'onboarding');
  await p.fill('displayName','Local Member');
  await p.click('[name=terms]');
  await p.click('[name=privacy]');
  await control('terms');
  await p.click(submit);
  await p.wait("document.querySelector('#error').textContent.includes('Documents changed')");
  assert(!await p.evaluate("document.querySelector('input:checked')!==null"));
  await p.fill('displayName','Local Member');
  await p.click('[name=terms]');
  await p.click('[name=privacy]');
  await p.click(submit);
  console.log('History, reload and renewed consent after real 409 passed');
  await p.title('Profile');
  console.log('Registration, inspection without consumption, masked proof, interrupted onboarding, consent passed');
  await matrix(p,'profile');
  await p.evaluate("document.querySelector('nav a').focus()");
  await p.cdp('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'ArrowRight',windowsVirtualKeyCode:39});
  assert.equal(await p.evaluate('document.activeElement.pathname'),'/account/security');
  await p.fill('displayName','   ');
  await p.click(submit);
  await p.wait("document.activeElement.getAttribute('aria-invalid')==='true'");
  assert.equal(await p.evaluate('document.activeElement.name'),'displayName');
  await p.fill('displayName','Member Test');
  await p.click(submit);
  await p.wait("document.querySelector('#status').textContent==='Saved'");
  await p.go('/account/notifications');
  await matrix(p,'preferences');
  await p.click('[name=alerts]');
  await p.click(submit);
  await p.wait("document.querySelector('#status').textContent==='Saved'");
  await p.go('/account/security');
  await p.wait(p.has('article'));
  await matrix(p,'activity');
  await p.go('/account/sessions');
  await p.wait(p.has('#others'));
  await matrix(p,'sessions');
  await p.click('#out');
  await p.title('Welcome back');
  await login(p);
  console.log('Profile, notifications, security events, sessions, logout and magic login passed');
  // Drop a real committed response, then remove CSRF on a separate attempt.
  for (const stage of ['Response','Request']) {
    let intercepted = 0;
    p.intercept(({requestId,request,responseStatusCode}) => {
      if (request.method!=='PATCH') return p.cdp('Fetch.continueRequest',{requestId});
      intercepted++;
      if (stage==='Response') {
        assert.equal(responseStatusCode,200);
        return p.cdp('Fetch.failRequest',{requestId,errorReason:'Failed'});
      }
      const headers = Object.entries(request.headers).filter(([name])=>name.toLowerCase()!=='x-csrf-token').map(([name,value])=>({name,value}));
      return p.cdp('Fetch.continueRequest',{requestId,headers});
    });
    await p.cdp('Fetch.enable',{patterns:[{urlPattern:'*/api/v2/account/profile',requestStage:stage}]});
    await p.fill('displayName',stage==='Response'?'Persisted Name':'Rejected Change');
    const from = browser.events.length;
    await p.click(submit);
    await p.wait("document.querySelector('#error').textContent.includes('"+(stage==='Response'?'unknown':'session changed')+"')");
    await p.cdp('Fetch.disable');
    assert.equal(intercepted,1);
    assert.equal(await p.evaluate('document.querySelector("[name=displayName]").value'),'Persisted Name');
    const sequence = browser.events.slice(from);
    assert.equal(sequence.filter(e=>e==='PATCH /api/v2/account/profile').length,1);
    assert.equal(sequence.slice(sequence.indexOf('PATCH /api/v2/account/profile')).filter(e=>e==='GET /api/v2/auth/session').length,1);
    if (stage==='Request') assert(sequence.includes('419 /api/v2/account/profile'));
  }
  console.log('Lost response reconciled, real 419 refreshed once, no write replay');
  const other = await browser.page();
  await login(other);
  await p.go('/account/sessions');
  await p.click('[data-session]');
  await p.wait("document.querySelector('dialog').open");
  await p.click('#confirm');
  await p.wait("document.querySelector('#status').textContent==='Session revoked'");
  await other.go('/account');
  await other.title('Your account');
  await login(other);
  await p.go('/account/sessions');
  await p.click('#others');
  await p.wait("document.querySelector('dialog').open");
  await p.click('#confirm');
  await p.wait("document.querySelector('#status').textContent.includes('Other sessions signed out')");
  await other.go('/account');
  await other.title('Your account');
  const oldTab = await browser.page(p.browserContextId);
  await oldTab.go('/account');
  await p.cdp('Page.bringToFront');
  await p.wait('document.visibilityState==="visible" && '+p.ready);
  await p.click('#all');
  await p.wait("document.querySelector('dialog').open");
  await p.click('#confirm');
  await p.title('Welcome back');
  await oldTab.cdp('Page.bringToFront');
  await oldTab.title('Your account');
  await p.cdp('Page.bringToFront');
  await login(p);
  console.log('Targeted revocation, revoke others, logout-all and same-browser tab resume passed');
  const claimant = await browser.page();
  const target = 'claim@example.invalid';
  const stale = await mail(other,true,target);
  await claimant.go('/auth?mode=register');
  await claimant.fill('email',target);
  await claimant.click('input[type=checkbox]');
  await claimant.click(submit);
  await claimant.title('Check your email');
  await claimant.go(stale);
  await claimant.title('Link unavailable here');
  await claimant.fill('email',target);
  await claimant.click('input[type=checkbox]');
  await claimant.click(submit);
  await claimant.title('Check your email');
  await proof(claimant,await link(target),'Verify your email');
  assert(!await claimant.evaluate(claimant.has('[name=attach]')));
  await claimant.click(submit);
  await claimant.title('Finish your profile');
  console.log('Eligible cross-browser proof rebind, no provider inherited');
/** @param {string} op @param {string} title */
  async function reauth(op,title) {
    await p.go('/account/privacy');
    await p.click('#'+op);
    await p.wait("document.querySelector('#status').textContent.includes('Check your email')");
    await proof(p,await link(email),'Confirm your identity');
    assert(await p.evaluate('document.querySelector("#view").textContent.includes('+JSON.stringify(title)+')'));
    await p.click('#verify');
    await p.title(title);
  }
  await p.cdp('Page.bringToFront');
  await reauth('export','Download account data');
  await p.cdp('Browser.setDownloadBehavior',{behavior:'allow',browserContextId:p.browserContextId,downloadPath:dir});
  await p.click(submit);
  await p.title('Export downloaded');
  const attachment = join(dir,'fivemdepot-account-export.json');
  for (let i=0; i<40 && !readdirSync(dir).includes('fivemdepot-account-export.json'); i++) await pause(50);
  const exported = JSON.parse(readFileSync(attachment,'utf8'));
  assert(exported.profile && Array.isArray(exported.sessions) && Array.isArray(exported.securityEvents));
  await reauth('export','Download account data');
  await p.click(submit);
  await p.wait("document.querySelector('#error').textContent.includes('24 hours')");
  await reauth('delete','Schedule deletion');
  await matrix(p,'delete');
  await p.fill('check','NO');
  await p.click(submit);
  assert(!await p.evaluate('document.querySelector("dialog").open'));
  await p.fill('check','DELETE');
  await p.evaluate("document.querySelector('form button').focus()");
  await p.click(submit);
  await p.wait("document.querySelector('dialog').open");
  await p.cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',windowsVirtualKeyCode:27});
  await p.wait("!document.querySelector('dialog').open && "+p.ready);
  assert.equal(await p.evaluate('document.activeElement.type'),'submit');
  await p.click(submit);
  await p.wait("document.querySelector('dialog').open");
  await p.click('#confirm');
  await p.title('Signed out');
  await proof(p,await mail(p),'Confirm sign-in');
  await p.click(submit);
  await p.title('Your data');
  await matrix(p,'grace');
  assert(!await p.evaluate('!!document.querySelector("[href=\'/account/profile\']")'));
  await reauth('deletion_cancel','Cancel deletion');
  await p.click(submit);
  await p.title('Profile');
  console.log('Reauth masking, JSON attachment, 429, typed deletion, Escape, grace restrictions and cancellation passed');
  for (const provider of ['google','discord']) {
    const q = await browser.page();
    await q.go('/auth');
    await q.click('#'+provider);
    await q.title('Create an account');
    assert.equal(await q.evaluate('location.search'),'?step=verify_email');
    const address = provider+'@example.invalid';
    await q.fill('email',address);
    await q.click('input[type=checkbox]');
    await q.click(submit);
    await q.title('Check your email');
    const url = await link(address);
    await proof(q,url,'Verify your email');
    assert.equal(await q.evaluate("document.querySelector('[name=attach]').checked"),false);
    if (provider==='google') await q.click('[name=attach]');
    await q.click(submit);
    await q.title('Finish your profile');
    assert.equal(await q.evaluate("document.querySelector('#status').textContent"),
      provider==='google'?'Connected google':'Email verified. No provider connected.');
    await q.fill('displayName','Provider User');
    await q.click('[name=terms]');
    await q.click('[name=privacy]');
    await q.click(submit);
    await q.title('Profile');
    await q.go('/account/security');
    assert.equal(await q.evaluate("document.querySelector('#view').textContent.includes('None connected')"),provider!=='google');
    await q.click('#out');
    await q.title('Welcome back');
    await q.go(url);
    await q.title('Link unavailable here');
    if (provider==='google') {
      await q.go('/auth');
      await q.click('#google');
      await q.title('Profile');
    }
    console.log(provider,'synthetic callback, masked verification, explicit provider choice and replay passed');
  }
/** @param {string} action */
  function operator(action) {
    const target = db.prepare('SELECT id FROM users WHERE email=?').get(email)?.id;
    assert(typeof target==='string');
    const plan = offlineAttempt({environment:'development',action,target},new Date());
    assert(plan.list);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const [sql,args] of plan.list) db.prepare(sql).run(...args);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  operator('invite');
  await login(p);
  await p.go('/staff');
  await p.title('Begin staff sign-in');
  await p.click('#begin');
  await p.title('Enroll two passkeys');
  await matrix(p,'enrollment');
  await control('interrupt');
  await p.go('/staff');
  await p.title('Staff access');
  assert(!await p.evaluate(p.has('#register')));
  await control('interrupt');
  await p.go('/staff');
  await p.title('Enroll two passkeys');
  console.log('Synthetic Access interruption and restart passed');
  await p.cdp('WebAuthn.enable');
  async function key() {
    return (await p.cdp('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'usb',
      hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}})).authenticatorId;
  }
  const first = await key();
  await p.click('#register');
  await p.wait("document.querySelector('#error').textContent.includes('denied') || document.querySelector('#status').textContent.includes('different authenticator')");
  assert.equal(browser.attestations.size,1);
  console.log('Chrome attestation formats', [...browser.attestations]);
  // Owner policy 16 December 2026: none conveyance. Native enrollment must succeed with no shim.
  assert(browser.attestations.has('none/no certificate'), 'native enrollment must use none attestation, saw ' + [...browser.attestations]);
  assert(!await p.evaluate("document.querySelector('#error').textContent.includes('denied')"));
  await p.wait("document.querySelector('#status').textContent.includes('different authenticator')");
  await p.cdp('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId:first,enabled:false});
  const second = await key();
  await p.click('#register');
  await p.title('Save your recovery codes');
  assert.equal(await p.evaluate('document.querySelectorAll("li").length'),10);
  operator('bootstrap');
  console.log('Offline invitation, two UV virtual authenticators, ten codes and offline bootstrap passed');
  await login(p);
  await p.go('/staff');
  await p.click('#begin');
  await p.title('Verify your passkey');
  await p.click('#authenticate');
  await p.title('Staff security');
  await matrix(p,'active-staff');
  await oldTab.go('/staff');
  await oldTab.title('Staff security');
  await oldTab.cdp('Page.navigate',{url:origin+'/account'});
  await oldTab.wait("location.pathname==='/staff' && document.querySelector('h1')?.textContent==='Staff security'");
  await p.cdp('Page.bringToFront');
  await p.click('#leave');
  await p.title('Staff access');
  console.log('Native Chrome UV assertion, rotation to active staff, logout passed');

  await login(p);
  await p.go('/staff');
  await p.click('#begin');
  await p.title('Verify your passkey');
  await p.click('#authenticate');
  await p.title('Staff security');
  await p.click('#codes');
  await p.wait("document.querySelector('dialog').open");
  await p.click('#confirm');
  await p.title('Save your recovery codes');
  const code = await p.evaluate("document.querySelector('li').textContent");
  assert.equal(await p.evaluate('new Set(Array.from(document.querySelectorAll("li"),el=>el.textContent)).size'),10);
  await p.click('#saved');
  await p.title('Staff access');
  await login(p);
  await p.go('/staff');
  await p.click('#begin');
  await p.title('Verify your passkey');
  await matrix(p,'mfa');
  await p.evaluate("document.querySelector('[name=code]').focus()");
  await p.cdp('Input.insertText',{text:code});
  await p.click(submit);
  await p.title('Replace both passkeys');
  await matrix(p,'recovery');
  assert(!await p.evaluate(p.has('#codes')));
  assert.equal(db.prepare('SELECT count(*) n FROM staff_owners').get()?.n,0);
  // Recovery replaces lost devices: remove the old virtual authenticators so exactly one answers each ceremony.
  for (const old of [first, second]) await p.cdp('WebAuthn.removeVirtualAuthenticator',{authenticatorId:old});
  const replacement = await key();
  await p.click('#register');
  await p.wait("document.querySelector('#status').textContent.includes('different authenticator')");
  await p.cdp('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId:replacement,enabled:false});
  await key();
  await p.click('#register');
  await p.title('Save your recovery codes');
  assert.equal(db.prepare('SELECT count(*) n FROM staff_owners').get()?.n,1);
  assert.equal(db.prepare('SELECT count(*) n FROM staff_credentials').get()?.n,2);
  console.log('Native code rotation step-up, restricted recovery, two replacement factors passed');
  const expired = await mail(other,true,'expiry@example.invalid');
  await control('expire');
  await control('disable');
  await other.go(expired);
  await other.title('Link unavailable here');
  await other.go('/auth');
  assert(!await other.evaluate(other.has('#google,#discord')));
  console.log('Expired proof refused, disabled providers absent, no page errors, external or PHP requests');
  assert.deepEqual(browser.violations,[]);
  integrity();
} finally {
  if (browser) {
    writeFileSync(join(dir,'requests.log'),browser.events.join('\n')+'\n');
    browser.close();
  }
  connection?.close();
  await worker.dispose();
}
