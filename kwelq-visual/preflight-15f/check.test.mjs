import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import process from 'node:process';
import {proposal, validateSchema, writeReview} from './seed.mjs';
import {checkpoint, checkPublication} from './ci.mjs';

const root=resolve(process.env.KWELQ_FROZEN_15D);
const m=checkpoint(root);
const tsv=readFileSync(join(root,'publication.tsv'),'utf8');
const source=join(root,'monorepo');
const sql=proposal();
assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
const scratch=mkdtempSync(resolve('.wrangler','prompt15f-tests-'));
function put(path,data) {
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,data,{flag:'wx'});
}

test('review emits the exact seed-free postimage as one file and refuses a second write',()=>{
  const dir=mkdtempSync(join(scratch,'review-'));
  writeReview(dir,sql);
  assert.deepEqual(readdirSync(dir),['database.sql']);
  assert.throws(()=>writeReview(dir,sql),{code:'EEXIST'});
  validateSchema(readFileSync(join(dir,'database.sql')));
});

test('synthetic privileged defaults, inserted identities and unreviewed edits fail closed',()=>{
  const text=sql.toString();
  for (const line of [
    "INSERT INTO users (role) VALUES ('ADMIN');",
    "INSERT IGNORE INTO `users` (role) VALUES ('ADMIN');",
    "REPLACE INTO users (role) VALUES ('ADMIN');",
    "UPDATE users SET role = 'ADMIN';"
  ]) assert.throws(()=>validateSchema(text+'\n'+line),/Unsafe initialization/);
  assert.throws(()=>validateSchema(text.replace("DEFAULT 'BUYER'","DEFAULT 'ADMIN'")),/Unsafe initialization/);
  assert.throws(()=>validateSchema(text+'\n-- synthetic drift'),/Unexpected schema revision/);
});

test('in-memory role model starts empty, first signup stays buyer, reinitialization preserves rows',()=>{
  // Only the constrained role declaration is projected. Never execute a MariaDB dump.
  const match=/`role` ENUM\(('BUYER','SELLER','ADMIN')\) NOT NULL DEFAULT ('BUYER')/.exec(sql.toString());
  assert.ok(match);
  const db=new DatabaseSync(':memory:');
  try {
    const init='CREATE TABLE users (id INTEGER PRIMARY KEY, role TEXT NOT NULL DEFAULT '+match[2]+' CHECK(role IN ('+match[1]+')))';
    db.exec(init);
    const roles=()=>db.prepare('SELECT role FROM users ORDER BY id').all().map(r=>r.role);
    assert.deepEqual(roles(),[]);
    db.exec('INSERT INTO users DEFAULT VALUES');
    assert.deepEqual(roles(),['BUYER']);
    db.exec("INSERT INTO users(role) VALUES ('SELLER'),('ADMIN')");
    assert.throws(()=>db.exec(init),/already exists/);
    assert.deepEqual(roles(),['BUYER','SELLER','ADMIN']);
  } finally { db.close(); }
});

test('frozen publication and closed plan match',()=>{
  checkPublication(source,m,tsv);
  assert.deepEqual(m.bindingNames,['ASSETS']);
  assert.deepEqual(m.secretNames,[]);
  assert.deepEqual(m.environmentNames,[]);
  assert.equal(Object.values(m.blockers).filter(f=>f.status==='OPEN').length,12);
});

test('publication list rejects duplicate, missing, traversal, altered digest and line ending rows',()=>{
  const rows=tsv.trimEnd().split('\n');
  const row=rows[1];
  for (const bad of [rows[2],'',row.replace('kwelq-public/','../'),row.replace(/^\w+/,'wrong'),row.replace('\tLF\t','\tCRLF\t')]) {
    assert.throws(()=>checkPublication(source,m,tsv.replace(row,bad)));
  }
});

function fixture(change) {
  const dir=mkdtempSync(join(scratch,'monorepo-'));
  for (const path of Object.keys(m.source)) {
    const item=join('kwelq-public',path);
    const data=change(path,readFileSync(join(source,item)));
    if (data) put(join(dir,item),data);
  }
  return dir;
}

test('changed configuration and missing files rejected before execution',()=>{
  for (const value of [null,'{"workers_dev":true}']) {
    const dir=fixture((path,bytes)=>path==='apps/agency/wrangler.jsonc'?value:bytes);
    assert.throws(()=>checkPublication(dir,m,tsv),/Unexpected or missing|digest mismatch/);
  }
});
test('extra workflow, SQL, private documents, restricted media, temporary files and exports rejected',()=>{
  for (const item of ['.github/workflows/test.yml','kwelq-public/database.sql','kwelq-public/.env',
    'kwelq-public/kwelq-admin/example.mjs','kwelq-public/uploads/synthetic.pdf',
    'kwelq-public/apps/media/employment.webp','kwelq-public/extra.tmp','kwelq-public/apps/docs/dist/index.js']) {
    const dir=fixture((_,data)=>data);
    put(join(dir,item),'synthetic marker');
    assert.throws(()=>checkPublication(dir,m,tsv),/Unexpected or missing/);
  }
});
test('reject a substitute manifest before interpreting paths',()=>{
  const dir=mkdtempSync(join(scratch,'manifest-'));
  put(join(dir,'release-manifest.json'),'{"publicationAuthorized":true}');
  assert.throws(()=>checkpoint(dir),/Unrecognized release/);
});
