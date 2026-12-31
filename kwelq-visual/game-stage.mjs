/* global console,document,window,URL,performance,MutationObserver,requestAnimationFrame */
import assert from 'node:assert/strict';
import playwright from '../.wrangler/p3qa/node_modules/playwright-core/index.js';
import {local} from '../apps/local.mjs';
import {games} from './categories.mjs';

const server=await local(0);
const browser=await playwright.chromium.launch({channel:'chrome',headless:true,args:[
  '--disable-background-networking','--no-first-run','--host-resolver-rules=MAP * ~NOTFOUND,EXCLUDE 127.0.0.1'
]});
const errors=[];
const entries=Object.entries(games);
const page=async (width,reducedMotion,colorScheme='dark')=>{
  const p=await browser.newPage({serviceWorkers:'block',viewport:{width,height:950},reducedMotion,colorScheme});
  p.setDefaultTimeout(5500);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    if(new URL(r.request().url()).origin===server.origin)return r.continue();
    errors.push('non-local request');return r.abort();
  });
  await p.goto(server.origin+'/store/');
  await p.evaluate(()=>document.fonts.ready);
  await p.locator('.game-stage').scrollIntoViewIfNeeded();
  return p;
};
const slide=p=>p.locator('.game-frame:visible');
const state=p=>p.locator('.game-stage').getAttribute('data-game');
const position=p=>p.locator('.game-stage pre').evaluate(el=>el.scrollTop);
const sample=p=>p.locator('.game-field').evaluate(canvas=>{
  const pixels=canvas.getContext('2d').getImageData(600,150,450,400).data;
  let result=0;
  for(let i=3;i<pixels.length;i+=32)result=(result*31+pixels[i])>>>0;
  return result;
});
async function rotation(){
  const p=await page(1440,'no-preference');
  const hold=p.locator('.game-stage .hold');
  assert.equal(await state(p),'fivem');
  await p.evaluate(()=>{
    window.changes=[];
    const hero=document.querySelector('.game-stage');
    new MutationObserver(()=>window.changes.push([hero.dataset.game,performance.now()]))
      .observe(hero,{attributes:true,attributeFilter:['data-game']});
  });
  const start=await sample(p);
  await p.mouse.move(1120,350);
  await p.waitForTimeout(90);
  const ripple=await sample(p);
  assert.notEqual(ripple,start,'pointer response');
  await p.waitForTimeout(620);
  // Repeated readbacks may change antialiasing. Check that motion stops
  // across two settled frames without requiring identical rasterizers.
  const settled=await sample(p);
  assert.notEqual(settled,ripple);
  await p.waitForTimeout(150);
  assert.equal(await sample(p),settled,'pointer settles');
  await p.waitForFunction(()=>window.changes.length===1);
  const middle=await sample(p);
  await p.waitForTimeout(220);
  assert.notEqual(await sample(p),middle,'dissolve moves');
  await p.waitForFunction(()=>window.changes.length===2);
  const changes=await p.evaluate(()=>window.changes);
  const ms=Math.round(changes[1][1]-changes[0][1]);
  assert.deepEqual(changes.map(row=>row[0]),['redm','minecraft']);
  assert.ok(ms>=2700&&ms<=3350,'3 second cadence '+ms);
  await hold.click();
  await p.waitForTimeout(3300);
  assert.equal(await state(p),'minecraft');
  await hold.click();
  await p.waitForFunction(()=>document.querySelector('.game-stage').dataset.game==='terraria');
  await slide(p).locator('a').focus();
  assert.equal(await hold.innerText(),'Play');
  await p.emulateMedia({reducedMotion:'reduce'});
  await hold.waitFor({state:'hidden'});
  const fixed=await sample(p);
  await p.mouse.move(1100,370);await p.waitForTimeout(140);
  assert.equal(await sample(p),fixed);
  console.log({ms,paused:true,resumed:true,particles:true});
  await p.close();
}
async function loop(){
  const p=await page(1280,'no-preference','light');
  const hold=p.locator('.game-stage .hold');
  await p.locator('[data-view=code]').click();
  const pre=p.locator('.inert-code pre');
  await p.waitForFunction(()=>document.querySelector('.inert-code pre').scrollTop>12);
  await hold.click();
  const y=await position(p);
  await p.waitForTimeout(400);
  assert.equal(await position(p),y);
  await hold.click();
  // Observe a real complete cycle without advancing the clock or seeking.
  const result=await p.evaluate(()=>new Promise(resolve=>{
    const el=document.querySelector('.inert-code pre');
    const [a,b]=el.querySelectorAll('code');
    const start=performance.now(),period=a.offsetHeight;
    let prev=el.scrollTop,maxStep=0,wrapped=false;
    function observe(now){
      const next=el.scrollTop;
      if(next<prev)wrapped=true;
      maxStep=Math.max(maxStep,next<prev?next+period-prev:next-prev);
      prev=next;
      if((wrapped&&next>=12)||now-start>36000){
        resolve({wrapped,period,maxStep,elapsed:Math.round(now-start),same:a.textContent===b.textContent,hidden:b.getAttribute('aria-hidden')});
      }else requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  }));
  console.log(result);
  assert.ok(result.wrapped&&result.same&&result.hidden==='true'&&result.maxStep<=5);
  await pre.focus();
  assert.equal(await hold.innerText(),'Play');
  assert.equal(await pre.locator('code:visible').count(),1);
  await p.keyboard.press('End');
  await p.waitForFunction(()=>{const el=document.querySelector('pre');return el.scrollTop+el.clientHeight>=el.scrollHeight-2});
  await p.close();
}
async function manual(){
  const p=await page(390,'reduce','light');
  await p.waitForTimeout(3400);
  assert.equal(await state(p),'fivem');
  assert.equal(await p.locator('.hold').isVisible(),false);
  assert.match(await p.locator('.kq-still').innerText(),/Reduced motion/);
  const next=p.locator('.kq-steppers button').last();
  assert.equal(await p.locator('.game-stage img,.game-stage svg').count(),0);
  let layouts=0;
  for(const width of [320,375,390,400,480,768,850,851,940,1024,1280,1440,1920]){
    await p.setViewportSize({width,height:950});
    await next.focus();await p.keyboard.press('Home');
    for(const [i,[id,[name,labels]]] of entries.entries()){
      const card=slide(p);
      assert.equal(await card.count(),1);
      assert.equal(await card.locator('h2').innerText(),name);
      assert.deepEqual(await card.locator('p span').allTextContents(),labels);
      assert.equal(await card.locator('a').getAttribute('href'),'/store/free/'+id);
      assert.equal(await p.locator('.art-caption').innerText(),name);
      assert.equal(await p.locator('.kq-steppers span').innerText(),(i+1)+' / '+entries.length);
      assert.ok(await card.evaluate(el=>{
        const box=q=>el.querySelector(q).getBoundingClientRect();
        const stage=document.querySelector('.game-stage');
        return box('p').bottom+4<=box('a').top && box('a').bottom<=el.getBoundingClientRect().bottom &&
          stage.querySelector('.modes').getBoundingClientRect().right<=stage.querySelector('.motion-actions').getBoundingClientRect().left &&
          document.documentElement.scrollWidth<=window.innerWidth && !document.getAnimations().length;
      }),id+' '+width);
      layouts++;
      await p.keyboard.press('ArrowRight');
    }
    assert.equal(await state(p),'fivem');
    const heading=()=>p.locator('h1').evaluate(el=>[el.offsetTop,el.offsetWidth,el.offsetHeight]);
    const before=await heading();
    await p.locator('[data-view=showcase]').focus();await p.keyboard.press('End');
    assert.deepEqual(await heading(),before);
    assert.ok(await p.locator('.inert-code pre').evaluate(el=>el.scrollWidth===el.clientWidth&&el.clientHeight<el.scrollHeight));
    if(width===320){
      await p.waitForTimeout(3300);
      assert.equal(await position(p),0);
      await next.click();assert.ok(await position(p)>0);
      await p.keyboard.press('Home');assert.equal(await position(p),0);
    }
    await p.locator('[data-view=code]').focus();await p.keyboard.press('Home');
  }
  for(const [id,[name]] of entries){
    await next.focus();
    await slide(p).locator('a').click();
    assert.equal(new URL(p.url()).pathname,'/store/free/'+id);
    assert.equal(await p.locator('h1').innerText(),name+' categories');
    assert.ok(await p.locator('.kq-options summary span').evaluateAll(counts=>counts.length>0&&counts.every(el=>el.textContent==='0 items')));
    await p.goto(server.origin+'/store/');
    await next.focus();
    for(let j=0;j<=entries.findIndex(entry=>entry[0]===id);j++)await p.keyboard.press('ArrowRight');
  }
  console.log({layouts,links:entries.length,reduced:true});
  await p.close();
}
try{
  await Promise.all([loop(),rotation(),manual()]);
  assert.deepEqual(errors,[]);
}finally{await browser.close();await server.close()}
