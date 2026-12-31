/* global document,innerWidth,getComputedStyle,URL,console */
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {localDatabase,clientPreview,ownerPage,chrome,capture} from './enquiry-local.mjs';

const dir=mkdtempSync(join(tmpdir(),'kq-journey-'));
let db=localDatabase(dir),ownerDB;
const transport=capture();
let server=await clientPreview(db,0,{transport});
const browser=await chrome();
const errors=[];
let checks=0;
const layout=async p=>{
  const report=await p.evaluate(async()=>{
    await document.fonts.ready;
    return [document.documentElement.scrollWidth-innerWidth,
      [...document.querySelectorAll('input,select,textarea,button')].filter(el=>{
        const b=el.getBoundingClientRect();
        return b.width>0&&(b.right>innerWidth+1||b.left<0);
      }).length];
  });
  assert.deepEqual(report,[0,0]);
};
async function client(width,colorScheme,lose=false){
  const p=await browser.newPage({colorScheme,viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
  p.setDefaultTimeout(4200);
  p.on('pageerror',e=>errors.push(e.message.slice(0,80)));
  let posts=0;
  await p.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin!==server.origin){errors.push('External request blocked');return r.abort()}
    if(u.pathname==='/enquiries'){
      posts++;
      if(lose&&posts===1){
        assert.equal(r.request().headers().origin,server.origin);
        // route.fetch is a test HTTP client, outside browser Fetch Metadata.
        const response=await r.fetch({headers:{...r.request().headers(),'sec-fetch-site':'same-origin'}});
        assert.equal(response.status(),201);
        await p.waitForTimeout(150);
        return r.abort();
      }
    }
    return r.continue();
  });
  await p.goto(server.origin+'/quote');
  const form=p.locator('.kq-intake form'),control=k=>form.locator('[name='+k+']');
  const submit=form.locator('button'),message=form.locator('output');
  assert.equal(await p.locator('html').getAttribute('data-appearance'),colorScheme);
  await layout(p);
  await submit.focus();await p.keyboard.press('Enter');
  assert.ok(await control('name').evaluate(e=>document.activeElement===e));
  await p.keyboard.type('Test Client');
  await p.keyboard.press('Tab');
  assert.ok(await control('email').evaluate(e=>document.activeElement===e&&parseFloat(getComputedStyle(e).outlineWidth)>=3));
  await control('email').fill('client'+width+'@example.invalid');
  await control('description').fill('Sample custom requirement '+width+' '+colorScheme+' <b>literal</b>');
  await submit.click();
  assert.equal(await control('privacy').getAttribute('aria-invalid'),'true');
  assert.equal(posts,0);
  await p.keyboard.press('Space');
  await p.keyboard.press('Tab');
  assert.ok(await submit.evaluate(e=>e===document.activeElement));
  await p.keyboard.press('Enter');
  if(lose){
    await p.waitForFunction(()=>document.querySelector('.kq-intake form').getAttribute('aria-busy')==='true');
    await p.getByText('Retry sample submission',{exact:true}).waitFor();
    assert.doesNotMatch(await message.innerText(),/Saved in/);
    assert.equal(await control('name').inputValue(),'Test Client');
    await submit.click();
  }
  await p.getByText('Sample saved',{exact:true}).waitFor();
  assert.match(await message.innerText(),/Saved in local test storage.*KQ-/);
  assert.equal(await control('email').inputValue(),'');
  assert.equal(posts,lose?2:1);
  await layout(p);
  const ref=(await message.innerText()).match(/KQ-[a-f0-9-]+/)[0];
  await p.close();checks++;
  return ref;
}
try{
  const ref=await client(400,'light',true);
  assert.equal(transport.messages.length,1);
  await server.close();db.close();
  db=localDatabase(dir);
  server=await clientPreview(db,0,{transport});
  for(const width of [320,400,1440])for(const theme of ['light','dark']){
    if(width!==400||theme!=='light')await client(width,theme);
  }
  ownerDB=localDatabase(dir);
  const owner=await ownerPage(browser,ownerDB,{transport},'dark',1280);
  owner.setDefaultTimeout(4200);
  owner.on('pageerror',e=>errors.push(e.message.slice(0,80)));
  owner.on('dialog',d=>d.accept());
  const click=name=>owner.getByRole('button',{name,exact:true}).click();
  const label=name=>owner.getByLabel(name,{exact:true});
  await label('Search enquiries').fill(ref);
  await click('Search');
  await owner.getByText('Showing 1–1').waitFor();
  await owner.locator('.inbox-record').click();
  await label('Reply to client').waitFor();
  assert.equal(await owner.locator('main b').count(),0);
  assert.match(await owner.locator('main').innerText(),/<b>literal<\/b>/);
  assert.equal(await label('Accepted developer').count(),0);
  await label('Internal note').fill('Private test note');
  await click('Save note');
  await owner.getByText('Private test note',{exact:true}).waitFor();
  await label('Reply to client').fill('Sample private response to the client');
  await click('Capture reply');
  await owner.getByText('Sample private response to the client',{exact:true}).waitFor();
  assert.equal(transport.messages.at(-1).kind,'reply');
  assert.doesNotMatch(JSON.stringify(transport.messages),/Private test note/);
  await label('Next status').selectOption('Accepted');
  await click('Update status');
  await owner.getByText('Saved · Accepted').waitFor();
  await label('Scope').fill('Sample plan');
  await label('Price').fill('320.55');
  await label('Currency').selectOption('EUR');
  await label('Project timeline').fill('Sample month');
  await label('Delivery details').fill('Sample handover');
  await click('Save plan');
  await label('Accepted developer').selectOption('sample-agency-developer');
  await click('Assign internally');
  await owner.getByText('Assigned developer · sample-agency-developer').waitFor();
  await layout(owner);
  await owner.setViewportSize({width:375,height:850});
  await click('Dark mode');await layout(owner);
  await label('Filter status').selectOption('Declined');
  await click('Search');
  await owner.getByText('No matching enquiries.').waitFor();
  assert.deepEqual(errors,[]);
  assert.equal(transport.messages.length,7);
  console.log({clientCases:checks,reopened:true,ownerJourney:true,captures:transport.messages.length,errors});
} finally {
  await browser.close();await server.close();ownerDB?.close();db.close();
}
