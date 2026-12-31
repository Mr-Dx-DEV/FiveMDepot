// Chrome DevTools Protocol over anonymous pipes. Use a new profile and block external traffic.
import { spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { URL } from 'node:url';
import { decodeAttestationObject } from '@simplewebauthn/server/helpers';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { origin as lab } from './identity-lab.mjs';

/**
 * `site` points the browser at another local Worker (worker/test/node/hosted-browser.test.ts).
 * `external` lists the only other origins a page may ask for; the caller must answer those itself.
 * `storefront` admits the shop pages, which send their own site the address and others the origin only.
 * @param {string} dir
 * @param {boolean} [interactive]
 * @param {{origin?:string, resolver?:string, args?:string[], external?:string[], storefront?:boolean}} [site]
 */
export async function chrome(dir, interactive = false, { origin = lab, resolver = 'MAP localhost 127.0.0.1', args = [], external = [], storefront = false } = {}) {
  const executable = [process.env.CHROME_PATH, ...['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'].flatMap(k =>
    ['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p => join(process.env[k] || '',p))),
    '/usr/bin/google-chrome','/usr/bin/chromium'].find(p => p && existsSync(p));
  if (!executable) throw new Error('Chrome or Edge required. Set CHROME_PATH.');
  // The browser has another working directory, so a relative profile would fail or hang.
  const profile = resolve(dir,'profile');
  const child = spawn(executable, [...(interactive ? [] : ['--headless=new']),'--remote-debugging-pipe','--disable-background-networking',
    '--no-first-run','--no-default-browser-check','--disable-sync','--disable-component-update',
    '--host-resolver-rules=' + resolver + ', MAP * ~NOTFOUND',...args,'--user-data-dir=' + profile,'about:blank'],
  { stdio:['ignore','ignore','pipe','pipe','pipe'], windowsHide:!interactive });
  // Why a browser did not start is only in its own output.
  let said = '';
  child.stderr?.setEncoding('utf8').on('data', text => { said = (said + text).slice(-2000); });
  let seq = 0, buffer = '';
  const waiting = new Map();
  /** @type {string[]} */
  const events = [];
  /** @type {string[]} */
  const violations = [];
  const attestations = new Set();
  const handlers = new Map();
  const input = /** @type {import('node:stream').Writable} */ (child.stdio[3]);
  const output = /** @type {import('node:stream').Readable} */ (child.stdio[4]);
  /** @param {string} method @param {object} [params] @param {string} [sessionId] */
  function send(method,params = {},sessionId) {
    const id = ++seq;
    return new Promise((resolve,reject) => {
      waiting.set(id,{resolve,reject,method});
      input.write(JSON.stringify({id,method,params,sessionId}) + '\0');
    });
  }
  /** @param {URL} to @param {string} from */
  const known = (to, from) => storefront && (from === origin + '/' || to.origin === origin);
  child.on('exit', (code, signal) => {
    for (const task of waiting.values()) task.reject(new Error(`Browser exited (${signal ?? code}): ${executable}\n${said}`));
  });
  output.setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    while (buffer.includes('\0')) {
      const i = buffer.indexOf('\0');
      const {id,method,params,result,error,sessionId} = JSON.parse(buffer.slice(0,i));
      buffer = buffer.slice(i+1);
      if (id) {
        const task = waiting.get(id);
        waiting.delete(id);
        if (error) task.reject(new Error(task.method + ' ' + error.code));
        else task.resolve(result);
      }
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') violations.push('console error');
      if (method === 'Runtime.exceptionThrown') violations.push('page exception');
      if (method === 'Log.entryAdded' && params.entry.source === 'security') violations.push('security: ' + params.entry.text);
      if (method === 'Network.requestWillBeSent' && !params.request.url.startsWith('data:')) {
        const r = params.request, u = new URL(r.url);
        if ((u.origin !== origin && !external.includes(u.origin)) || u.pathname.includes('.php') || (r.headers.Referer && !known(u, r.headers.Referer)) || u.hash || u.searchParams.has('token'))
          violations.push('unexpected destination, proof or referrer');
        if (r.method !== 'GET' && !Object.keys(r.headers).some(k => k.toLowerCase() === 'x-csrf-token')) violations.push('missing CSRF');
        if (u.pathname==='/api/v2/admin/session' && r.postData) {
          const encoded = JSON.parse(r.postData).registration?.response?.attestationObject;
          if (encoded) {
            const object = decodeAttestationObject(new Uint8Array(Buffer.from(encoded,'base64url')));
            attestations.add(object.get('fmt') + (object.get('attStmt').get('x5c') ? '/certificate' : '/no certificate'));
          }
        }
        events.push(r.method + ' ' + (u.origin === origin ? '' : u.origin) + u.pathname);
      }
      if (method === 'Network.responseReceived' && params.response.url.startsWith(origin))
        events.push(params.response.status + ' ' + new URL(params.response.url).pathname);
      if (method === 'Fetch.requestPaused') handlers.get(sessionId)?.(params);
    }
  });
  console.log((await send('Browser.getVersion')).product);
/** @param {string} [browserContextId] */
  async function page(browserContextId) {
    if (!browserContextId) ({browserContextId} = await send('Target.createBrowserContext'));
    const {targetId} = await send('Target.createTarget',{url:'about:blank',browserContextId});
    const {sessionId} = await send('Target.attachToTarget',{targetId,flatten:true});
    /** @param {string} method @param {object} [params] */
    const cdp = (method,params) => send(method,params,sessionId);
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Network.enable');
    await cdp('Log.enable');
/** @param {string} expression */
    const evaluate = async expression => {
      const r = await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});
      if (r.exceptionDetails) throw new Error('Browser evaluation failed');
      return r.result.value;
    };
/** @param {string} expression */
    async function wait(expression) {
      const end = Date.now()+5000;
      while (Date.now()<end) {
        if (await evaluate(expression).catch(()=>false)) return;
        await pause(40);
      }
      console.error('Last requests',events.slice(-8),await evaluate('[location.pathname,document.querySelector("h1")?.textContent,document.querySelector("#error")?.textContent]'));
      throw new Error('Browser condition failed: ' + expression);
    }
    const ready = "!document.querySelector('[aria-busy]')";
/** @param {string} selector */
    const has = selector => '!!document.querySelector(' + JSON.stringify(selector) + ')';
/** @param {string} path */
    async function go(path) {
      const url = new URL(path, origin);
      assert.equal(url.origin,origin);
      await cdp('Page.navigate',{url:url.href});
      await wait("location.pathname===" + JSON.stringify(url.pathname) + " && document.readyState==='complete' && document.querySelector('#status')?.textContent!=='Checking session…' && " + ready);
    }
/** @param {string} selector */
    async function click(selector) {
      await wait(has(selector + ':enabled') + " || " + has(selector + '[href]'));
      await evaluate('document.querySelector(' + JSON.stringify(selector) + ').click();true');
    }
/** @param {string} name @param {string} value */
    const fill = (name,value) => evaluate('document.getElementsByName(' + JSON.stringify(name) + ')[0].value=' + JSON.stringify(value) + ';true');
/** @param {string} value */
    const title = value => wait("document.querySelector('h1')?.textContent===" + JSON.stringify(value) + ' && ' + ready);
/** @param {string} file */
    async function screenshot(file) {
      const {data} = await cdp('Page.captureScreenshot',{captureBeyondViewport:true});
      writeFileSync(join(dir,file + '.png'),Buffer.from(data,'base64'));
    }
    return { cdp, evaluate, click, fill, wait, go, title, screenshot, browserContextId, has, ready,
      /** @param {(event:{requestId:string,request:{url:string,method:string,headers:Record<string,string>},responseStatusCode?:number})=>void} fn */
      intercept: fn => handlers.set(sessionId,fn) };
  }
  return { page,events,violations,attestations, close: () => child.kill() };
}
