/* global window */
// Synthetic DOM test only. Every browser request is fulfilled in memory.
// Neither the admin server, sign-in flow nor any real session is used.
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {URL} from 'node:url';
import console from 'node:console';
import assert from 'node:assert/strict';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {can} from '../kwelq-admin/schema.mjs';

const css=readFileSync('kwelq-admin/admin.css','utf8');
const html=readFileSync('kwelq-admin/index.html','utf8');
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
const errors=[];
const origin='http://127.0.0.1:8874';
let screens=0;
try{
  for(const [role,site,width] of [['Owner','agency',1440],['Reviewer','store',390],['Support Agent','support',320],['Documentation Editor','docs',768],['Read-only Auditor','agency',1280]]){
    const bundle=await build({stdin:{contents:`import {auth} from './kwelq-admin/ui.js';
      import {boot} from './kwelq-admin/desk.js';
      Object.assign(auth,${JSON.stringify({role,sites:[site]})});boot();`,resolveDir:'.'},
      write:false,bundle:true,platform:'browser',define:{__PORT__:'8874'}});
    const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
    p.setDefaultTimeout(3200);
    p.on('pageerror',err=>errors.push(err.message));
    const records=['Page','Review','Testimonial','Feedback','Ticket','Enquiry','Article'].filter(k=>can(role,site,k)).map((kind,i)=>({
      kind,site,id:'test'+i,status:'Draft',v:1,data:{title:'TEST DATA '+kind,moderation:'Pending',stage:'New'}
    }));
    await p.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin&&r.request().method()==='GET'){
        if(u.pathname==='/')return r.fulfill({contentType:'text/html',body:html});
        if(u.pathname==='/panel.js')return r.fulfill({contentType:'text/javascript',body:bundle.outputFiles[0].text});
        if(u.pathname==='/panel.css')return r.fulfill({contentType:'text/css',body:css});
        if(u.pathname==='/dm.woff2')return r.fulfill({contentType:'font/woff2',body:readFileSync('apps/media/dm.woff2')});
        if(u.pathname==='/api/view'&&u.searchParams.get('site')===site)return r.fulfill({json:{data:{site,role,records,products:[],trail:[],library:{},counters:[],scratch:{}}}});
      }
      errors.push('Unexpected request');return r.abort();
    });
    await p.goto(origin+'/');
    const scope=p.locator('.workbench');
    await scope.waitFor();
    assert.equal(await p.locator('main').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,role);
    assert.equal(await scope.getByRole('button',{name:/Enquiries|Tickets/}).count(),Number(['Owner','Support Agent'].includes(role)));
    assert.equal(await scope.getByRole('button',{name:/Feedback/}).count(),1);
    assert.equal(await scope.getByText(/TEST DATA/).count(),0);
    await p.getByRole('button',{name:'Toggle theme'}).click();
    const group=role==='Owner'?/Enquiries/:role==='Support Agent'?/Tickets/:/Feedback/;
    const q=scope.getByRole('button',{name:group});
    await q.focus();await p.keyboard.press('Enter');
    await p.locator('tbody').waitFor();
    assert.equal(await p.locator('tbody tr').count(),role==='Read-only Auditor'?2:1);
    const filter=p.getByRole('searchbox');
    await filter.fill('TEST DATA private');
    await p.getByRole('button',{name:'Save filter'}).click();
    assert.ok(await p.evaluate(()=>!JSON.stringify(window.localStorage).includes('TEST DATA')));
    await p.close();screens++;
  }
  assert.deepEqual(errors,[]);
  console.log({screens,errors});
}finally{await browser.close()}
