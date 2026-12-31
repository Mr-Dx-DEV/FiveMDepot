/* global window,document,URL,getComputedStyle,console,requestAnimationFrame */
// Isolated source Workers. No saved user profiles or network access.
import assert from 'node:assert/strict';
import {local} from '../apps/local.mjs';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';

const server=await local(0);
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1'
]});
const issues=[];
const pages=async (colorScheme,reducedMotion)=>{
  const page=await browser.newPage({colorScheme,reducedMotion,serviceWorkers:'block',viewport:{width:1280,height:720}});
  page.setDefaultTimeout(3200);
  page.on('pageerror',e=>issues.push(e.message));
  await page.route('**/*',route=>{
    if(new URL(route.request().url()).origin===server.origin)return route.continue();
    issues.push('Non-local request');return route.abort();
  });
  await page.addInitScript(()=>{
    window.effects=[];
    document.addEventListener('animationstart',e=>window.effects.push(e.animationName));
  });
  return page;
};
const frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));
const property=(locator,key)=>locator.evaluate((el,k)=>getComputedStyle(el).getPropertyValue(k),key);
const sites=['agency','docs','support','store'];
let journeys=0,transfers=0;
try {
  for(const scheme of ['dark','light']){
    for(const motion of ['no-preference','reduce']){
      const p=await pages(scheme,motion);
      const still=motion==='reduce';
      for(const site of sites){
        console.log(site,scheme,motion);
        await p.goto(server.origin+'/'+site+'/');
        await p.evaluate(()=>document.fonts.ready);
        await p.evaluate(frame);
        const logo=p.locator('header .brand');
        const orbit=logo.locator('.kq-monogram .orbit');
        if(!still)await p.waitForFunction(()=>window.effects.includes('kq-tail'));
        const effects=await p.evaluate(()=>window.effects);
        for(const key of ['kq-arc','kq-seat','kq-tail'])assert.equal(effects.includes(key),!still,key);
        await logo.hover();
        await p.waitForTimeout(still?30:340);
        assert.equal(await property(logo.locator('.kq-monogram'),'transform'),'none');
        assert.equal(await property(orbit,'rotate'),still?'none':'-9deg');
        await p.mouse.move(4,4);
        await p.keyboard.press('Tab');await p.keyboard.press('Tab');
        assert.ok(await logo.evaluate(el=>el===document.activeElement && el.matches(':focus-visible')));
        assert.ok(parseFloat(await property(logo,'outline-width'))>=3);
        await p.locator('#navigation a').first().focus();
        for(const [width,selector] of [[400,'.menu'],[1280,'#navigation a']]){
          await p.setViewportSize({width,height:720});
          await p.waitForFunction(s=>document.activeElement.matches(s),selector);
          transfers++;
        }
        const toggle=p.locator('.kq-theme');
        await toggle.hover();await p.mouse.down();
        assert.equal(await property(toggle,'scale'),still?'none':'0.98');
        await p.mouse.move(4,4);await p.mouse.up();
        if(site==='agency'){
          const plate=p.locator('.sculpture canvas');
          assert.ok(await plate.isVisible());
          const buttons=p.locator('.sculpture .switcher button');
          await buttons.first().focus();
          await p.keyboard.press('ArrowRight');
          assert.equal(await buttons.nth(1).getAttribute('aria-pressed'),'true');
          await p.evaluate(frame);
          await plate.evaluate(el=>{window.sample=el.toDataURL()});
          await p.waitForTimeout(780);
          assert.equal(await plate.evaluate(el=>window.sample===el.toDataURL()),still);
        }
        if(site==='agency'||site==='store'){
          const banner=p.locator('.kq-signature');
          await banner.evaluate(el=>el.scrollIntoView({block:'center'}));
          await p.evaluate(frame);
          if(!still)await p.waitForFunction(()=>window.effects.includes('kq-tide'));
          assert.equal(await banner.evaluate(el=>el.classList.contains('kq-visible')),!still);
          await banner.locator('a').first().focus();
          if(!still)await p.waitForFunction(()=>window.effects.includes('kq-return'));
          assert.equal(await p.evaluate(()=>window.effects.includes('kq-return')),!still);
        }
        await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
        await p.evaluate(frame);
        const reveals=()=>p.evaluate(()=>document.getAnimations().filter(a=>a.id==='reveal').length);
        if(still)assert.equal(await reveals(),0);
        await p.locator('.site-end nav a').first().focus();
        assert.equal(await reveals(),0);
        if(still)assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
        journeys++;
      }
      await p.goto(server.origin+'/docs/compatibility');
      // Compare settled geometry, independent of the page entrance transform.
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await Promise.allSettled(document.getAnimations().map(effect=>effect.finished));
      });
      const checkbox=p.getByRole('checkbox').first();
      await checkbox.focus();
      const status=p.locator('.guide-count');
      const top=await checkbox.evaluate(el=>el.getBoundingClientRect().top);
      await p.keyboard.press('Space');
      assert.equal(Number(await property(status,'--progress')),1/3);
      assert.equal(await checkbox.evaluate(el=>el.getBoundingClientRect().top),top);
      await status.getByRole('button').click();
      assert.equal(Number(await property(status,'--progress')),0);
      await p.close();
    }
  }
  const p=await pages('dark','no-preference');
  await p.goto(server.origin+'/agency/');
  await p.locator('.practice').evaluate(el=>el.scrollIntoView());
  await p.waitForFunction(()=>document.getAnimations().some(a=>a.id==='reveal'));
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.evaluate(frame);
  assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
  await p.close();
  console.log({journeys,transfers,liveReduction:true,issues});
  assert.deepEqual(issues,[]);
}finally{await browser.close();await server.close()}
