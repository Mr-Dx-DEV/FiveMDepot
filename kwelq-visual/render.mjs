// Apply after managed visibility, catalogue and theme selection. No new public paths.
import {parseHTML} from '../.wrangler/km02f/node_modules/linkedom/esm/index.js';
import {readFileSync} from 'node:fs';
import {screen} from '../apps/asset-policy.mjs';
import {games,gameMenu} from './categories.mjs';
import {metadata} from './metadata.mjs';
import {reviewPanel} from './reviews.mjs';
import {contact} from './contact.mjs';
import {ribbons} from './ribbons.mjs';
import {developers} from './developers.mjs';
import {guidesPage,supportLinks} from './guides.mjs';
import {terrain} from './terrain.mjs';
import {showcase} from './showcase.mjs';
import {identity} from './identity.mjs';
import {expertise} from './services.mjs';

const shared = readFileSync('apps/site.css','utf8').split('/* Kwelq appearance */').at(1);
if (!shared) throw Error('Missing shared theme');
const styles = (...names)=>names.map(name=>readFileSync('kwelq-visual/'+name+'.css','utf8')).join('\n');
const css = shared+'\n'+styles('site','details','identity');
const storeCSS = styles('showcase','storefront');
const helpCSS = shared+'\n'+styles('identity','guides');
const motion = readFileSync('kwelq-visual/motion.js','utf8');

const reviews = reviewPanel();

function agency(d,key) {
  const main = d.querySelector('main');
  const tools = d.querySelector('.tools .ink');
  tools.href='/agency/quote';
  tools.textContent='Enquire ↗';
  const portfolio = d.querySelector('#navigation a[href="/agency/portfolio"]');
  if (portfolio) {
    portfolio.href='/agency/contact';
    portfolio.textContent='Support';
    portfolio.classList.remove('current');
  }
  if (key==='agency/contact') {
    main.innerHTML=contact;
    portfolio?.setAttribute('aria-current','page');
    portfolio?.classList.add('current');
  }
  if (key==='agency/about') main.querySelector('p:last-of-type').textContent='N3X is the game asset store from Kwelq. You can explore planned categories. There are no listings, purchases or downloads.';
  if (key==='agency/portfolio') {
    d.title='Portfolio | Kwelq';
    d.querySelector('meta[name=description]').content='No client case studies are published.';
    main.innerHTML='<article class="wrap copy"><h1>Portfolio</h1><p>No client case studies are published.</p><a href="/agency/services">Explore services ↗</a></article>';
  }
  if (key==='agency/search') {
    for (const link of main.querySelectorAll('a[href^="/agency/portfolio"]')) link.closest('p').remove();
  }
  if (key==='agency/quote') {
    main.querySelector('.lead').textContent='Describe what you need, even if you are unsure which service fits. New enquiries are closed. This preview only checks a draft on your device.';
    const form=main.querySelector('.draft');
    form.querySelector('h2').textContent='Your enquiry';
    form.querySelector('select').insertAdjacentHTML('beforeend','<option>Finish an AI-started site or app</option><option>Developer request</option><option>SEO or marketing enquiry</option><option>Website performance</option><option>Existing project support</option><option>Other need or problem</option>');
    form.querySelector('input[type=email]').removeAttribute('required');
    form.querySelector('input[type=email]').parentElement.firstChild.textContent='Sample reply email (optional)';
    form.querySelector('textarea').placeholder='What should happen? What is unfinished or going wrong? Use sample text only, 20 to 1,200 characters.';
    form.insertAdjacentHTML('afterend','<aside class="kq-next"><h2>How replies would work</h2><p>Once enquiries open, the owner would review your request and reply personally with questions, scope and next steps. Nothing here reaches the owner. No work, pricing or publication is agreed.</p><a href="/agency/contact">Agency support and meetings ↗</a></aside>');
  }
  if (['agency/','agency/services','agency/services/ai'].includes(key)) {
    const service='<section class="wrap kq-enquiry"><div><small>Project completion</small><h2>Started a site or app with AI?</h2><p>We can review what works, trace bugs and finish missing features. We can also help test and prepare a release. Publishing requires your separate approval.</p></div><a href="/agency/quote" class="button">Prepare an enquiry ↗</a></section>';
    if (key==='agency/') main.querySelector('.practice').insertAdjacentHTML('afterend',service);
    else main.insertAdjacentHTML('beforeend',service);
  }
  if (['agency/services','agency/services/games','agency/services/cloud'].includes(key)) main.append(expertise(d));
  if (key==='agency/') main.querySelector('.practice').after(expertise(d));
  d.querySelector('#navigation a[href="/agency/about"]').insertAdjacentHTML('afterend','<a href="/agency/#developers">Developers</a>');

  for (const link of d.querySelectorAll('a[href="/agency/quote"]')) {
    if (link.textContent.includes('Request a quote')) link.textContent = link.closest('header') ? 'Project brief' : 'Prepare a brief ↗';
  }
  const hero = d.querySelector('.studio .hero');
  if (!hero) return;
  d.querySelector('.studio').insertAdjacentHTML('afterbegin',ribbons);
  d.querySelector('main .project').closest('.band').remove();
  const meeting = hero.querySelector('.actions a[href="/agency/portfolio"]');
  meeting.href='/agency/contact#meeting';
  meeting.textContent='Plan a meeting ↗';
  hero.querySelector('.lead').textContent = 'Plan a web app, trace an AI error or automate a routine task. Explore the steps behind each project.';
  hero.querySelector('.selector')?.insertAdjacentHTML('afterbegin','<p class="kq-demo-label">Example workflows · No live actions</p>');
  hero.querySelector('.overline').textContent = 'Kwelq  /  Technology agency';
  d.querySelector('.practice h2').textContent = 'Services';
  d.querySelector('.endnote').insertAdjacentHTML('beforebegin',`
    <div class="wrap kq-help">
      <section><h2>Before you start</h2>
        <details><summary>What belongs in a project brief?</summary>
          <p>Describe who will use the project, what they need to do and how you’ll know it works. Leave out passwords, client data and private links.</p></details>
        <details><summary>Can I send my brief now?</summary>
          <p>No. The brief is a local draft. Copy it before you leave the page.</p></details>
        <details><summary>Where can I get help with existing work?</summary>
          <p>Reply in your original project thread. Include the step that failed, what you expected and what happened instead.</p></details>
        <a href="/agency/contact">Agency support ↗</a> · <a href="/support/agency">Help centre ↗</a>
      </section>${reviews}
    </div>`);
  d.querySelector('.endnote').insertAdjacentHTML('beforebegin',developers('agency'));
}

// Use names until permission for individual game marks is recorded.
function gameGrid(d) {
  const section = d.createElement('section');
  section.id = 'games';
  section.tabIndex = -1;
  section.className = 'wrap n3xdir-entry';
  section.innerHTML = `<div><span class="n3-kicker">Game directory</span><h2>Browse by game</h2></div>
    <label class="n3-filter" hidden><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
    <input aria-label="Filter games by game or category" type="search" placeholder="Find a game or category" maxlength="50" autocomplete="off"></label>
    <p role="status" class="n3-status">Category preview · 0 products</p>
    <nav class="n3xdir-tabs" aria-label="Games"></nav>`;
  let index=0;
  for (const [id,[name,labels]] of Object.entries(games)) {
    const link = d.createElement('a');
    link.href = '/store/free/'+id;
    link.dataset.game = id;
    link.dataset.keywords=labels.join(' ').toLowerCase();
    link.innerHTML=terrain(index++)+'<small>'+labels.length+' categories</small><strong>'+name+'</strong><span aria-hidden="true">↗</span>';
    section.querySelector('nav').append(link);
  }
  return section;
}

function storeHome(d,main) {
  const hero = main.querySelector('.classic-hero');
  const copy = hero.querySelector('.classic-copy');
  hero.querySelector('.horizon-line')?.remove();
  copy.querySelector('.depot-label').innerHTML='<i aria-hidden="true"></i>N3X &nbsp; / &nbsp; Catalogue preview';
  copy.querySelector('h1').innerHTML = 'Game assets.<br><strong>Server tools.</strong>';
  copy.querySelector('p').textContent = 'Explore categories across nine games. No products are listed and purchases are closed.';
  copy.querySelector('.classic-cta').outerHTML = `<div class="kq-actions">
    <a class="classic-cta" href="#games">Browse games <span aria-hidden="true">↓</span></a>
    <a href="#questions">How it works ↘</a></div>`;
  showcase(hero);
  main.replaceChildren(hero,gameGrid(d));
  main.insertAdjacentHTML('beforeend',`<section class="wrap kq-checklist"><div class="n3-intro"><span class="n3-kicker">Server checklist</span><h2>Before you install</h2></div>
    <div><h3>Check compatibility</h3><p>Compare the game version, framework and dependencies with your server setup.</p></div>
    <div><h3>Read the licence</h3><p>Check permissions for modification, redistribution and commercial use, even for free items.</p></div>
    <div><h3>Test in isolation</h3><p>Back up your configuration and test in a private environment before changing a live server.</p></div>
  </section>`);
  main.insertAdjacentHTML('beforeend',`<div class="wrap after-collection">
    <section class="classic-faq" id="questions" tabindex="-1"><div><span class="n3-kicker">Support</span><h2>Store FAQ</h2></div><div>
      <details><summary>Can I buy or download an asset?</summary>
        <p>No. All categories are empty. Checkout and downloads are closed, including free items.</p></details>
      <details><summary>What do the game names mean?</summary>
        <p>They help you navigate the proposed categories. They don’t indicate an affiliation, approval or permission to distribute content.</p></details>
      <details><summary>Where can I ask about an existing order?</summary>
        <p>See the <a href="/support/orders">order support guide</a>. Keep payment and account details private.</p></details>
      <a href="/support/">Visit support ↗</a>
    </div></section>${reviewPanel({site:'store'})}</div>`);
  main.insertAdjacentHTML('beforeend',developers('store'));
}

// All store views start from the same reviewed shell. Hidden product pages,
// search indexes and old per-product metadata never feed the empty catalogue.
function store(d,key) {
  const main = d.querySelector('main');
  for (const el of d.querySelectorAll('dialog,.quick')) el.remove();
  const nav = d.querySelector('#navigation');
  nav.innerHTML = `<a href="/store/">Home</a><a href="/store/#games">Games</a>
    <a href="/store/#developers">Developers</a><a href="/store/#questions">FAQ</a><a href="/agency/">Kwelq agency ↗</a><a href="/agency/contact">Contact ↗</a>`;
  const home = key === 'store/';
  const current = nav.children[home ? 0 : 1];
  current.classList.add('current');
  current.setAttribute('aria-current',home ? 'page' : 'location');
  d.querySelector('meta[name=description]').content = 'Preview game asset categories. No listings, downloads or purchases.';
  if (home) return storeHome(d,main);
  // The shared store client also provides local directory filtering.
  d.body.className = 'store inner classic';
  const id = /^store\/(?:free|games)\/([a-z0-9-]+)(?:\/.*)?$/.exec(key)?.[1];
  if (Object.hasOwn(games,id)) {
    main.replaceChildren(gameMenu(d,id));
    d.querySelector('script[src="/store/classic.js"]')?.remove();
    d.querySelector('link[href="/store/free/ui.css"]')?.remove();
  } else {
    main.innerHTML = '<div class="wrap kq-closed"><h1>Game catalogue</h1><p>No products are listed. Purchases and downloads are closed.</p></div>';
    main.append(gameGrid(d));
  }
}

export function render(key, source) {
  if (!/^(agency|store)\//.test(key)) {
    // The original docs build embeds resource links even in shared guide pages.
    if (key.endsWith('/integration.css')) return source+'\n'+helpCSS;
    if (!source.includes('<main')) return source;
    const {document:d} = parseHTML(source);
    d.querySelector('script[src$="/__guide.js"]')?.remove();
    identity(d,key);
    if (key.startsWith('docs/') || key==='support/products') guidesPage(d,key);
    if (key.startsWith('support/')) supportLinks(d,key);
    const html=d.toString();
    screen(html,key);
    return html;
  }
  let result;
  if (key.endsWith('/integration.css')) result = source+'\n'+css+(key.startsWith('store/')?'\n'+storeCSS:'');
  else if (key.endsWith('/network.js')) result = source+'\n;'+motion;
  else if (key === 'store/site.js') result = readFileSync('apps/site.js','utf8');
  else if (source.includes('<main')) {
    const {document:d} = parseHTML(source);
    if (key.startsWith('agency/')) agency(d,key);
    else store(d,key);
    // The local review has no guide service. Avoid loading the client and polling it.
    d.querySelector('script[src$="/__guide.js"]')?.remove();
    identity(d,key);
    metadata(d,key);
    result = d.toString();
  } else return source;
  screen(result,key);
  return result;
}
