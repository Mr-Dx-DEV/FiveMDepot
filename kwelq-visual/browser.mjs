/* global document,innerWidth,getComputedStyle */
import assert from 'node:assert/strict';
import {URL} from 'node:url';
import console from 'node:console';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {games} from './categories.mjs';
import {local} from './target.mjs';

const browser = await playwright.chromium.launch({channel:'chrome',headless:true,
  args:['--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1']});
const server = await local(8865);
const errors = [];
let pages = 0, links = 0, disclosures = 0;
try {
  for (const width of [320,360,390,481,500,600,601,640,768,851,940,941,1024,1280,1440]) {
    const reduced = width !== 1440;
    const p = await browser.newPage({viewport:{width,height:900},reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'});
    p.setDefaultTimeout(4500);
    await p.route('**/*',route=>{
      if (new URL(route.request().url()).origin === server.origin) return route.continue();
      errors.push('Outside request blocked');
      return route.abort();
    });
    p.on('pageerror',err=>errors.push(err.message));
    p.on('response',r=>{ if (r.status()>=400) errors.push([r.status(),new URL(r.url()).pathname]); });
    for (const path of ['agency/','agency/services','agency/quote','agency/contact','docs/','docs/troubleshooting','support/','support/agency','support/contact','store/free/fivem','store/free/redm','store/']) {
      const r = await p.goto(server.origin+'/'+path);
      assert.equal(r.status(),200);
      const issues = await p.evaluate(async reduced=>{
        await document.fonts.ready;
        const box = el=>el.getBoundingClientRect();
        const items = [...document.querySelectorAll('header .brand,header .tools,header .menu,header #navigation')]
          .filter(e=>box(e).width>0).sort((a,b)=>box(a).x-box(b).x);
        const problems = [];
        const logos=[...document.querySelectorAll('header .brand svg')];
        if(logos.length===2 && box(logos[0]).right+6>box(logos[1]).left)problems.push('brand overlap');
        if (document.documentElement.scrollWidth>innerWidth) problems.push('overflow');
        if (items.some((e,i)=>box(e).right>innerWidth+1 || i && box(e).left<box(items[i-1]).right-1)) problems.push('header');
        if (document.querySelectorAll('main h1').length!==1) problems.push('headings');
        if (reduced && document.getAnimations().some(a=>a.id==='kq-card'||a.id==='reveal')) problems.push('motion');
        return problems;
      },reduced);
      assert.deepEqual(issues,[],path+' '+width+' '+issues);
      pages++;
      if (width===320 && path.endsWith('/')) {
        await p.locator('.menu').click();
        assert.ok(await p.locator('#navigation').isVisible());
        await p.keyboard.press('Escape');
        assert.equal(await p.locator('.menu').getAttribute('aria-expanded'),'false');
        assert.ok(await p.locator('.menu').evaluate(el=>document.activeElement===el));
      }
    }
    if ([390,1440].includes(width)) {
      await p.goto(server.origin+'/docs/');
      const search=p.getByRole('searchbox',{name:'Search guides'});
      await search.fill('crash');
      await p.keyboard.press('Enter');
      await p.locator('.kq-results a').click();
      const check=p.getByRole('checkbox').first();
      await check.focus();
      await p.keyboard.press('Space');
      assert.ok(await check.isChecked());
      await p.getByRole('link',{name:'Agency support ↗',exact:true}).first().click();
      await p.waitForURL('**/agency/contact');
      await p.locator('a[href="/support/agency"]').first().click();
      await p.locator('.kq-help-links a[href="/support/orders"]').click();
      await p.waitForURL('**/support/orders');
      await p.goto(server.origin+'/store/');
      const pause=p.locator('.classic-display .hold');
      const forward=p.locator('.kq-steppers button').last();
      const back=p.locator('.kq-steppers button').first();
      const caption=p.locator('.art-caption');
      const directory=await p.locator('.game-stage').count()>0;
      const titles=directory?Object.values(games).map(entry=>entry[0]):['City drive','Red canyons','Alpine night'];
      assert.equal(await pause.isVisible(),!reduced);
      await p.locator('.classic-display').scrollIntoViewIfNeeded();
      if(reduced) {
        await p.waitForTimeout(3250);
        assert.ok((await caption.textContent()).includes(titles[0]));
      } else {
        await p.waitForFunction(title=>document.querySelector('.art-caption').textContent.includes(title),titles[1]);
        await pause.click();
        await p.waitForTimeout(3250);
        assert.ok((await caption.textContent()).includes(titles[1]));
      }
      await forward.focus();
      await p.keyboard.press('Enter');
      assert.ok((await caption.textContent()).includes(titles[reduced?1:2]));
      assert.equal(await p.locator(directory?'.game-frame:visible':'.classic-shot > :visible').count(),1);
      await p.keyboard.press('ArrowLeft');
      await p.locator('[data-view="code"]').click();
      if(!reduced) await pause.click();
      const position=()=>p.locator('.inert-code pre').evaluate(el=>el.scrollTop);
      await p.waitForTimeout(700);
      assert.equal((await position())>0,!reduced);
      if(!reduced) await pause.click();
      const before=await position();
      await p.waitForTimeout(250);
      assert.equal(await position(),before);
      await forward.click();
      assert.ok((await position())>before);
      await back.click();
      await p.locator('[data-view="showcase"]').click();
      await p.locator('.classic-cta').click();
      const filter=p.locator('.n3-filter input');
      await filter.fill('wagons');
      assert.equal(await p.locator('#games a[data-game]:visible').count(),1);
      assert.ok(await p.locator('#games a[data-game=redm]').isVisible());
      await filter.fill('');
      for (const [id,[name,labels]] of Object.entries(games)) {
        await p.locator('#games a[data-game="'+id+'"]').click();
        assert.equal(await p.locator('main h1').textContent(),name+' categories');
        links++;
        for (const [i,label] of labels.entries()) {
          const item = p.locator('.kq-options details').nth(i);
          const summary = item.locator('summary');
          assert.equal(await summary.locator('strong').textContent(),label);
          await summary.focus();
          await p.keyboard.press('Enter');
          assert.ok(await item.locator('p').isVisible());
          assert.ok(await summary.evaluate(el=>el.matches(':focus-visible') && parseFloat(getComputedStyle(el).outlineWidth)>=3));
          assert.equal(await p.locator('.kq-options details[open]').count(),1);
          disclosures++;
        }
        await p.locator('.kq-categories > a').first().click();
        await p.locator('#games').waitFor();
      }
      for (const site of ['store','agency']) {
        await p.goto(server.origin+'/'+site+'/');
        const faq = p.locator('.classic-faq details,.kq-help details').first();
        await faq.locator('summary').click();
        assert.ok(await faq.locator('p').isVisible());
        if (width===390) await p.locator('.menu').click();
        const link = p.locator('#navigation a[href$="#developers"]');
        await link.focus();
        await p.keyboard.press('Enter');
        await p.waitForURL('**/#developers');
        const panel = p.locator('#developers .kq-application');
        await panel.locator('summary').focus();
        await p.keyboard.press('Enter');
        await panel.locator('[data-field=experience]').fill('TEST DATA');
        await panel.locator('[data-field=cv]').fill('https://example.invalid/test');
        assert.ok(await panel.locator('input[type=file]').isDisabled());
        assert.ok(await panel.locator('button').first().isDisabled());
        await panel.locator('[data-field=specialization]').selectOption({index:1});
        await panel.locator('[data-field=rosterConsent]').check();
        await panel.locator('[data-clear-sample]').click();
        assert.equal(await panel.locator('[data-field=specialization]').inputValue(),'');
        assert.ok(!await panel.locator('[data-field=rosterConsent]').isChecked());
        assert.equal(await panel.locator('[data-field=experience]').inputValue(),'');
        assert.equal(await panel.locator('[data-field=cv]').inputValue(),'');
        await p.locator('.kq-submit summary').focus();
        await p.keyboard.press('Enter');
        assert.ok(await p.locator('.kq-submit [data-submit-review]').isVisible());
        assert.ok(await p.locator('.kq-submit [data-submit-review]').isDisabled());
        const rating=p.locator('.kq-stars input');
        await rating.first().focus();await p.keyboard.press('Space');await p.keyboard.press('ArrowRight');
        assert.ok(await rating.nth(1).isChecked());
        await p.locator('[data-clear-review]').click();
        assert.equal(await p.locator('.kq-stars :checked').count(),0);
        if (site==='agency') {
          await p.locator('main a[href="/agency/contact#meeting"]').first().click();
          await p.waitForURL('**/contact#meeting');
          assert.match(await p.locator('#meeting').textContent(),/Booking unavailable/);
          await p.locator('.kq-enquiry a').click();
          await p.waitForURL('**/agency/quote');
          const draft=p.locator('.draft');
          assert.equal(await draft.locator('[name],[type=submit]').count(),0);
          await draft.locator('select').selectOption({label:'Finish an AI-started site or app'});
          await draft.locator('textarea').fill('TEST DATA for a sample project draft');
          await draft.locator('button[type=button]').click();
          assert.match(await draft.locator('output').innerText(),/Nothing was sent/);
          await draft.locator('button[type=reset]').click();
          assert.equal(await draft.locator('textarea').inputValue(),'');
        }
      }
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
  console.log({pages,links,disclosures,errors});
} finally {
  await browser.close();
  await server.close();
}
