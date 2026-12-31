// Prepare a single-file review copy. Never open the historical seed or run SQL.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import process from 'node:process';
import console from 'node:console';

export const base = '5427eab334b8f41efd624ab593e4783bf031b1fd';
const fixed = '94a286886daf44c0dcf8de95db5ef46d8ca07a4f';
const before = '580b635319d0ab2c12626704f48847dc1c255185';
const after = '57661f7aa7757381f917386e2e7f677276775cee';
const migrations = '3ffe3ba59cec9963d65cc88264c1afd062cefd6d';
export const pin = 'f1008c923856fa93d180a51bddd9eacd227470511d8409740f6287b5313df7bf';

function git(...args) {
  return execFileSync('git', ['--no-optional-locks', '--no-replace-objects', ...args], {
    env: {...process.env, GIT_NO_LAZY_FETCH:'1', GIT_TERMINAL_PROMPT:'0'},
    stdio:['ignore','pipe','pipe']
  });
}
const object = name => git('rev-parse','--verify',name).toString().trim();
export function validateSchema(data) {
  // The digest enforces the exact reviewed bytes. These checks explain the fresh-install policy.
  const sql = data.toString();
  if (!/`role` ENUM\('BUYER','SELLER','ADMIN'\) NOT NULL DEFAULT 'BUYER'/.test(sql) ||
      !sql.includes('-- No shared administrator. Provision privileged identities separately.') ||
      /default admin|\$2[aby]\$\d{2}\$|\b(?:REPLACE|TRUNCATE|DROP|UPDATE|DELETE)\s+(?:INTO|FROM|TABLE|`?users\b)/i.test(sql) ||
      /\binsert\s+(?!into `(?:categories|site_settings)` )/i.test(sql)) {
    throw Error('Unsafe initialization policy');
  }
  if (createHash('sha256').update(data).digest('hex') !== pin) throw Error('Unexpected schema revision');
}
export function proposal() {
  // A changed cached main invalidates this plan. No fetch, checkout or historical diff payload.
  assert.equal(object('refs/remotes/origin/main'), base);
  assert.equal(object(base+':database.sql'), before);
  assert.equal(object(fixed+':database.sql'), after);
  assert.equal(object(fixed+'^:database.sql'), before);
  for (const ref of [base,fixed,'HEAD']) assert.equal(object(ref+':migrations'),migrations);
  assert.equal(git('ls-tree','-r','--name-only',base+':migrations').toString().trim().split('\n').length,20);
  const stats = git('diff','--no-ext-diff','--no-textconv','--numstat',base,fixed,'--','database.sql','migrations/');
  assert.equal(stats.toString().trim(),'1\t6\tdatabase.sql');
  const data = git('cat-file','blob',after);
  validateSchema(data);
  return data;
}

export function writeReview(folder, data) {
  validateSchema(data);
  assert.equal(realpathSync.native(folder), resolve(folder));
  const path = join(folder,'database.sql');
  writeFileSync(path,data,{flag:'wx',mode:0o600});
  validateSchema(readFileSync(path));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = proposal();
  assert.equal(realpathSync.native('.wrangler'), resolve('.wrangler'));
  const folder = mkdtempSync(resolve('.wrangler','prompt15f-seed-'));
  writeReview(folder,data);
  console.log(JSON.stringify({folder,base,target:'database.sql',after,pin,migrations,execute:false}));
}
