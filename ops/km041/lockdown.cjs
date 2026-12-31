// Disposable synthetic QA profile only.
/* global fetch, console */
(async()=>{
const {default:assert}=await import('node:assert/strict'),{default:fs}=await import('node:fs');
const {default:path}=await import('node:path'),{createHash,randomUUID}=await import('node:crypto');
const __dirname=path.dirname(globalThis.process.argv[1]);
const base='http://127.0.0.1:18841',admin='http://127.0.0.1:18840';
const local=dir=>path.join(__dirname,'qa',dir);
 assert.match(path.basename(__dirname),/^k41-lockdown-/);
 const tab=randomUUID(),headers={'X-Guide':'local','X-Guide-Tab':tab,'Sec-Fetch-Site':'same-origin',Origin:base};
 const route=base+'/agency/__guide';
 const first=await fetch(route,{headers});assert.equal(first.status,200);
 const value=first.headers.get('set-cookie').split(';')[0].split('=')[1];
 const secret=(await first.json()).data.csrf;
 const history=async t=>{
  const cookie='__Host-kq_agency_'+createHash('sha256').update(t).digest('hex').slice(0,12)+'='+value;
  return (await fetch(route,{method:'POST',headers:{...headers,'Content-Type':'application/json','X-Guide-Tab':t,'X-Guide-Key':secret,Cookie:cookie},body:JSON.stringify({op:'history'})})).status;
 };
 assert.equal(await history(tab),200);assert.equal(await history(randomUUID()),403);
 fs.writeFileSync(local('disable-guide'),'');
 assert.equal(await history(tab),503);fs.unlinkSync(local('disable-guide'));assert.equal(await history(tab),503);
 assert.equal((await fetch(base+'/agency/')).status,200);
 assert.deepEqual(await (await fetch(admin+'/session')).json(),{data:null});
 assert.equal((await fetch(admin+'/api/view?site=store')).status,401);
 fs.writeFileSync(local('shutdown'),'');
 assert.equal((await fetch(admin+'/session')).status,503);
 fs.unlinkSync(local('shutdown'));
 assert.equal((await fetch(admin+'/')).status,503);
 for(const site of ['store','agency','support','docs'])assert.equal((await fetch(base+'/'+site+'/')).status,200);
 console.log('tab replay rejected, shutdown latched, four websites available');
})()
