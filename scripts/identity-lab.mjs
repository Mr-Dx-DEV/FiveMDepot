import { unstable_startWorker } from 'wrangler';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { LOCAL_IDENTITY } from './asset-policy.mjs';

export const origin = 'http://localhost:8787';

export async function lab() {
  mkdirSync('.wrangler', { recursive: true });
  const dir = mkdtempSync(resolve('.wrangler/identity-'));
  const persist = resolve(dir, 'state');
  const entrypoint = resolve(dir, 'local.ts');
  const sources = Object.fromEntries(LOCAL_IDENTITY.map(p => [p, readFileSync(p, 'utf8')]));
  writeFileSync(entrypoint, "import {localWorker} from '../../worker/test/workers/support/local-identity';\nexport default localWorker(" + JSON.stringify(sources) + ');');
  /** @param {string} label @param {...string} args */
  function d1(label, ...args) {
    const output = execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js','d1', ...args,
      '--local', '--env', 'development', '--persist-to', persist], { encoding:'utf8', stdio:['ignore','pipe','pipe'] });
    writeFileSync(resolve(dir, label + '.log'), output);
    return output;
  }
  d1('apply','migrations','apply','fivemdepot-dev');
  const replay = d1('replay','migrations','apply','fivemdepot-dev');
  if (!/No migrations to apply/i.test(replay)) throw new Error('Migration replay not empty');
  d1('register','migrations','apply','fivemdepot-register-dev');
  d1('seed','execute','fivemdepot-dev','--file','worker/fixtures/catalogue.synthetic.sql');
  const key = randomUUID();
  const worker = await unstable_startWorker({
    config: resolve('wrangler.jsonc'), entrypoint, env:'development', envFiles:[],
    bindings: { LAB_CONTROL: {type:'secret_text', value:key} },
    dev: { server: { hostname:'127.0.0.1', port:8787 }, inspector:false, persist,
      // The lab writes files right before it starts. A watcher would reload the Worker and cut off a request.
      watch:false }
  });
  await worker.ready;
  /** @param {string} name @param {object} [body] */
  const control = async (name, body) => {
    const response = await globalThis.fetch(origin + '/api/_lab/' + name, {
      method:'POST', redirect:'error', headers:{ 'x-lab-control':key }, body: body ? JSON.stringify(body) : undefined
    });
    if (!response.ok) throw new Error(`Lab control ${name}: ${response.status} ${await response.text()}`);
    return response.json();
  };
  return { dir, persist, control, worker };
}
