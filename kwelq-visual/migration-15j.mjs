// Offline fixture, never a database migration tool. No connection options or caller-supplied SQL.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import process from 'node:process';
import console from 'node:console';
import {validateSchema} from './preflight-15f/seed.mjs';

const base='5427eab334b8f41efd624ab593e4783bf031b1fd';
const git=(...args)=>execFileSync('git',['--no-optional-locks','--no-replace-objects',...args],
  {env:{...process.env,GIT_NO_LAZY_FETCH:'1',GIT_TERMINAL_PROMPT:'0'},encoding:'utf8',stdio:['ignore','pipe','pipe']});
assert.equal(git('rev-parse',base+':migrations').trim(),'3ffe3ba59cec9963d65cc88264c1afd062cefd6d');
const migration=name=>git('show',base+':migrations/'+name+'.sql').replace(/^\s*--.*$/gm,'');
const schema=readFileSync('.wrangler/prompt15f-seed-Tuqtie/database.sql');
validateSchema(schema);
const one=migration('001_store_rebuild');
const alterations=[one,migration('002_admin'),migration('008_discord')].flatMap(
  s=>s.match(/ALTER TABLE `(?:products|users)`[^;]*;/g)??[]);
assert.equal(alterations.length,8);
const ddl=one.match(/CREATE TABLE IF NOT EXISTS `(?:migrations|tags|tag_groups|product_tags)`[^;]*;/g);
assert.equal(ddl?.length,4);
const nine=migration('009_paddle');
const demote=nine.match(/UPDATE `users` SET `role` = 'BUYER' WHERE `role` = 'SELLER';/)?.[0];
const ledger=(text,name)=>{
  const row="INSERT IGNORE INTO `migrations` (`name`) VALUES ('"+name+"');";
  assert.ok(text.includes(row));
  return row;
};
assert.ok(demote);
const ten=migration('010_products');
// Keep the original statement shape and join relationships. Replace all product values and tags.
const prefix=ten.match(/INSERT INTO `products` \([^)]*\) VALUES/)?.[0];
const suffix=ten.match(/ON DUPLICATE KEY UPDATE [^;]+;/)?.[0];
assert.ok(prefix && suffix && !suffix.includes('user_id'));
const slots=[...ten.matchAll(/^\('([^']+)', \((SELECT id FROM users WHERE role = 'ADMIN' ORDER BY created_at LIMIT 1)\),/gm)];
assert.equal(slots.length,24);
const index=new Map(slots.map(([,key],i)=>[key,i]));
assert.equal(index.size,24);
const rows=slots.map(([, ,selector],i)=>
  "('p"+i+"',("+selector+"),'slot-"+i+"','Fixture',NULL,NULL,1,NULL,'standard','DRAFT',0,'1',NULL,NULL,NULL,NULL,NULL,NOW(),NULL)");
const aliases=new Map(), joins=new Map();
for(const [,key,list] of ten.matchAll(/INSERT IGNORE INTO `product_tags` \(`product_id`, `tag_id`\) SELECT '([^']+)', id FROM `tags` WHERE slug IN \(([^)]+)\);/g)){
  assert.ok(index.has(key));
  const i=index.get(key);
  const tags=[...list.matchAll(/'([^']+)'/g)].map(([,tag])=>{
    if(!aliases.has(tag))aliases.set(tag,'t'+aliases.size);
    return aliases.get(tag);
  });
  assert.ok(tags.length && !joins.has(i));
  joins.set(i,tags);
}
assert.equal(joins.size,24);
const tagInserts=[...aliases.values()].map(t=>"INSERT INTO tags(id,name,slug) VALUES ('"+t+"','Fixture','"+t+"');");
const tagLinks=[...joins].map(([i,tags])=>"INSERT IGNORE INTO product_tags(product_id,tag_id) SELECT 'p"+i+
  "',id FROM tags WHERE slug IN ('"+tags.join("','")+"');");
const linkCount=[...joins.values()].reduce((n,t)=>n+new Set(t).size,0);
const check=condition=>"INSERT INTO assertions VALUES (IF(("+condition+"),1,NULL));";
const settings=["SET NAMES utf8mb4;","SET SESSION sql_mode='STRICT_ALL_TABLES';"];
const start=[...settings,'USE fivemdepot;'];
const buyer="INSERT INTO users(id,name,email) VALUES ('ordinary','Fixture','ordinary@example.invalid');";
// The synthetic designation is explicit, separate from registration, with no secret or login provider.
const designated="INSERT INTO users(id,name,email,role,email_verified_at) VALUES ('designated','Fixture','designated@example.invalid','ADMIN',NOW());";
const other="INSERT INTO users(id,name,email,role,email_verified_at) VALUES ('other','Fixture','other@example.invalid','ADMIN',NOW());";
const setup=[...settings,schema.toString(),...alterations,...ddl,
 'CREATE TABLE assertions (verified INT NOT NULL) ENGINE=InnoDB;',
 'CREATE TABLE stop_gate (authorization_required INT NOT NULL) ENGINE=InnoDB;',
 'CREATE TABLE interruption (simulated_stop INT NOT NULL) ENGINE=InnoDB;',
 buyer,"INSERT INTO users(id,name,email,role) VALUES ('former','Fixture','former@example.invalid','SELLER');",
 demote,ledger(nine,'009_paddle'),...tagInserts];
const intact=[check("SELECT COUNT(*)=2 FROM users WHERE id IN ('ordinary','former') AND role='BUYER'"),
  check("SELECT COUNT(*)=0 FROM users WHERE password IS NOT NULL OR google_id IS NOT NULL OR discord_id IS NOT NULL"),
  check("SELECT COUNT(*)=0 FROM sessions")];
const empty=[check("SELECT COUNT(*)=0 FROM products"),check("SELECT COUNT(*)=0 FROM product_tags"),
  check("SELECT COUNT(*)=0 FROM migrations WHERE name='010_products'")];
const owner="SELECT COUNT(*)=1 FROM users WHERE BINARY id='designated' AND BINARY email='designated@example.invalid' AND role='ADMIN' AND is_banned=0 AND email_verified_at IS NOT NULL AND password IS NULL AND google_id IS NULL AND discord_id IS NULL";
const application=['START TRANSACTION;',
 "INSERT INTO stop_gate VALUES (IF((SELECT COUNT(*) FROM users WHERE role='ADMIN')=1 AND ("+owner+
 ") AND (SELECT COUNT(*) FROM migrations WHERE name='009_paddle')=1 AND NOT EXISTS(SELECT 1 FROM migrations WHERE name='010_products') AND NOT EXISTS(SELECT 1 FROM products) AND NOT EXISTS(SELECT 1 FROM product_tags),1,NULL));",
 prefix,rows.join(',\n'),suffix,...tagLinks,ledger(ten,'010_products')];
const assigned=[...intact,check(owner),check("SELECT COUNT(*)=1 FROM users WHERE role='ADMIN'"),
  check('SELECT COUNT(*)=24 FROM products'),check('SELECT COUNT(*)='+linkCount+' FROM product_tags'),
  check("SELECT COUNT(*)=1 FROM migrations WHERE name='010_products'"),
  ...slots.map((_,i)=>check("SELECT COUNT(*)=1 FROM products WHERE id='p"+i+"' AND slug='slot-"+i+
    "' AND BINARY user_id='designated' AND status='DRAFT'")),
  ...[...joins].map(([i,tags])=>check("SELECT COUNT(*)="+new Set(tags).size+
    " FROM product_tags WHERE product_id='p"+i+"' AND tag_id IN ('"+tags.join("','")+"')"))];

const home='C:/Program Files/MariaDB 13.0';
const bin=join(home,'bin/mariadbd.exe');
assert.match(execFileSync(bin,['--no-defaults','--version'],{encoding:'utf8'}),/13\.0\.2-MariaDB/);
assert.equal(realpathSync.native('.wrangler'),resolve('.wrangler'));
const root=mkdtempSync(resolve('.wrangler','prompt15j-migration-'));
let runs=0;
function fixture(){
  const dir=mkdtempSync(join(root,'fixture-'));
  return (lines,expected)=>{
    assert.equal(realpathSync.native(dir),dir);
    const r=spawnSync(bin,['--no-defaults','--bootstrap','--skip-networking','--skip-named-pipe',
      '--skip-log-bin','--skip-slave-start','--basedir='+home,'--datadir='+dir,'--tmpdir='+dir,
      '--secure-file-priv='+dir,'--innodb-buffer-pool-size=16M','--console'],
    {cwd:dir,windowsHide:true,encoding:'utf8',input:lines.join('\n')+'\n',timeout:30000});
    runs++;
    if(r.error || r.status!==(expected?1:0) || (expected&&!r.stderr.includes("Column '"+expected+"' cannot be null"))){
      const code=r.stderr?.match(/ERROR\s+\d+|syntax error|cannot be null|doesn't exist|Unknown column|Data truncated|default value/i)?.[0];
      throw Error('Unexpected fixture result at run '+runs+' ('+(code??r.status)+')');
    }
  };
}
const gate='authorization_required';
const rejected={
  missing:[],wrong:[other],multiple:[other,designated],
  banned:[designated,"UPDATE users SET is_banned=1 WHERE id='designated';"],
  unverified:[designated,"UPDATE users SET email_verified_at=NULL WHERE id='designated';"],
  mismatch:[designated,"UPDATE users SET email='different@example.invalid' WHERE id='designated';"],
  occupied:[designated,"INSERT INTO products(id,user_id,slug,title,price,status) VALUES ('p0','ordinary','slot-0','Existing',1,'DRAFT');"]
};
for(const [name,identities] of Object.entries(rejected)){
  const db=fixture();
  db([...setup,...identities,...application,'COMMIT;'],gate);
  db([...start,...intact,...(name==='occupied'?
    [check("SELECT COUNT(*)=1 FROM products WHERE id='p0' AND user_id='ordinary'"),...empty.slice(1)]:empty),
    check("SELECT COUNT(*)="+identities.filter(x=>x.startsWith('INSERT INTO users')).length+" FROM users WHERE role='ADMIN'")]);
}
const recover=fixture();
recover([...setup,...application,'COMMIT;'],gate);
recover([...start,...empty,...intact,designated,...application,...assigned,
  'INSERT INTO interruption VALUES (NULL);','COMMIT;'],'simulated_stop');
recover([...start,...empty,...intact,check(owner),...application,...assigned,'COMMIT;']);
recover([...start,...assigned,...application,'COMMIT;'],gate);
recover([...start,...assigned]);
console.log(JSON.stringify({folder:basename(root),runs,denied:Object.keys(rejected),slots:slots.length,linkCount,
  committedOwners:1,replay:'blocked',recovery:'verified after reopening'}));
