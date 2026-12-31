// Build reviewed replacements without materializing the exposed SQL or printing matches.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import console from 'node:console';
const main='5427eab334b8f41efd624ab593e4783bf031b1fd';
const develop='dc6c14d4a45cd9c8f6c8e904dc61b641f01e1761';
const read=(ref,f)=>execFileSync('git',['show',ref+':'+f],{encoding:'utf8'});
const sha=v=>createHash('sha256').update(v).digest('hex');
const root='.wrangler/km03-local';
assert.equal(resolve(root),fs.realpathSync.native(root));
const repository=JSON.parse(fs.readFileSync(root+'/github.json'));
assert.equal(repository.tips.main,main);
assert.equal(repository.tips.develop,develop);
const out=fs.mkdtempSync(root+'/containment-');
fs.mkdirSync(out+'/core');
const old=read(main,'database.sql'),clean=read(develop,'database.sql');
const seed=/insert\s+into\s+[\x60"']?users\b/i;
assert(seed.test(old)&&!seed.test(clean),'Reassess SQL baseline');
assert(old.split('\n').slice(0,289).join('\n')===clean.split('\n').slice(0,289).join('\n'));
assert(old.split('\n').slice(295).join('\n')===clean.split('\n').slice(290).join('\n'));
const config=read(main,'config.php'),catalog=read(main,'core/catalog.php');
assert(config===read(develop,'config.php')&&catalog===read(develop,'core/catalog.php'));
const settings=config.split('\n'),business=catalog.split('\n');
assert(settings[34].startsWith("define('SITE_EMAIL'")&&settings[23].includes("'DB_USER'"));
assert(settings[27].includes("'DB_PASS'")&&settings[28].trim()==='}');
settings[34]="defined('SITE_EMAIL') || define('SITE_EMAIL', '');";
settings.splice(23,6,
 "if (!defined('DB_USER') || !defined('DB_PASS') || trim((string)DB_USER) === '' || (string)DB_PASS === '') {",
 "  http_response_code(503);",
 "  exit('Service unavailable.');",
 "}");
for(const [i,key] of ['legal_name','business_address','support_email'].entries()){
 assert(business[176+i].includes("'"+key+"'"));
 business[176+i]="    '"+key+"' => trim((string)($v['"+key+"'] ?? '')),";
}
const replacements={'database.sql':clean,'config.php':settings.join('\n'),'core/catalog.php':business.join('\n')};
const report={main,develop,replacements:{},media:{}};
for(const [path,data] of Object.entries(replacements)){
 assert(!seed.test(data)&&!/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\$2[aby]\$\d\d\$/i.test(data));
 assert(!/define\('DB_(USER|PASS)'/.test(data));
 fs.writeFileSync(out+'/'+path,data,{flag:'wx'});
 report.replacements[path]={before:sha(read(main,path)),after:sha(data)};
}
for(const ref of [main,develop]){
 const paths=execFileSync('git',['ls-tree','-r','--name-only',ref,'--','images/products','images/articles'],{encoding:'utf8'}).trim().split('\n');
 report.media[ref]=paths.length;
}
fs.writeFileSync(out+'/summary.json',JSON.stringify(report,null,2)+'\n');
console.log(out,'Verified SQL delta, removed personal fallbacks and disabled missing database credentials in review copies.',report.media);
