// General planning only. No inventory, package metadata or installation claims.
// The directory contains only reviewed, static guide text and paths.
export const guides = [
  ['installation','Plan an installation','Choose a test environment and define a safe way back.',[
    'List the game, server build, framework and database versions you have today.',
    'Use a separate test environment with sample data. Record what a successful start and player connection look like before making changes.',
    'Identify who can restore the previous version. Rehearse restoring a backup before changing live data.']],
  ['compatibility','Check compatibility','Compare requirements before changing a server.',[
    'Match the supported game and server build to the versions you recorded. Treat an undocumented combination as unverified.',
    'Check framework versions, dependencies, permissions and start order against the author’s documentation.',
    'Test a clean start, a reconnect and the main player action. Keep a note of any warnings and their timing.']],
  ['configuration','Review configuration','Separate settings from credentials and test one change at a time.',[
    'Record the current settings without passwords, tokens or private URLs.',
    'Compare the documented defaults with the values needed in your test environment. Change one setting at a time.',
    'Repeat the same test after each change. If the result is unexpected, restore the previous setting before continuing.']],
  ['troubleshooting','Isolate a problem','Turn a crash or unexpected result into a reproducible report.',[
    'Write down the smallest sequence that produces the failure. Include what you expected and what happened instead.',
    'In a private test copy, repeat the steps with the last known working configuration. Note what changed between runs.',
    'Prepare a short report with versions and the first relevant error. Remove player identifiers, credentials and private links.']],
  ['versions','Keep a change log','Track versions, decisions and rollback steps.',[
    'Record the previous and proposed versions, the date, the reason for the change and its owner.',
    'Note the source, licence, required notices and permission to use each component. Pause when permission is unclear.',
    'List the checks performed and the conditions for rolling back. Record the actual result after a test.']]
];

function directory() {
  return '<nav class="kq-index" aria-label="Server planning guides">'+guides.map(([slug,title,desc],i)=>
    `<a href="/docs/${slug}"><span aria-hidden="true">0${i+1}</span><div><strong>${title}</strong><p>${desc}</p></div><span aria-hidden="true">↗</span></a>`).join('')+'</nav>';
}
// Blank JSON records are planning aids, never installation instructions or runtime settings.
const worksheets=[
  ['Before you install','Keep the current build and the proposed build separate. Stop if you cannot identify a safe restore point.',
    ['game','serverBuild','framework','databaseVersion','testEnvironment','restorePoint']],
  ['When requirements are unclear','Compare each dependency with the documentation for your exact release. Ask the author about missing versions before testing.',
    ['resourceVersion','requiredFramework','installedFramework','dependencies','startOrder','result']],
  ['One setting per test','Record the name of the setting and what changed in behaviour. Keep connection strings, tokens and private values out of the notes.',
    ['settingName','testCase','expectedBehaviour','observedBehaviour','rollbackStep']],
  ['Narrow down the failure','If the unchanged test copy also fails, check the baseline first. If only the modified copy fails, isolate the smallest change that reproduces the issue.',
    ['serverBuild','framework','resourceVersion','steps','expectedResult','actualResult','firstRedactedError']],
  ['Before a rollback','Compare the recorded test result with the original acceptance conditions. Note who can restore the known working version.',
    ['previousVersion','proposedVersion','reason','licenceChecked','testResult','rollbackCondition']]
];
export function guideTerms(i){
  return [guides[i][3].join(' '),worksheets[i][0],worksheets[i][1],...worksheets[i][2]].join(' ');
}
function article(i,related) {
  const [,title,desc,steps]=guides[i];
  const next=guides[i+1];
  const [heading,advice,keys]=worksheets[i];
  const template=JSON.stringify(Object.fromEntries(keys.map(key=>[key,''])),null,2);
  return `<article class="kq-guide">
    <nav class="guide-crumb" aria-label="Breadcrumb"><a href="/docs/">All guides</a><span aria-hidden="true">/</span><span aria-current="page">${title}</span></nav>
    <h1>${title}</h1><p>${desc}</p>
    <nav class="guide-jumps" aria-label="On this page"><a href="#checklist">Checklist</a><a href="#worksheet">JSON worksheet</a><a href="#next">Related help</a></nav>
    <fieldset id="checklist" tabindex="-1"><legend>Planning checklist</legend><p>Check off steps as you go. Progress stays on this page.</p>
    ${steps.map(step=>'<label><input type="checkbox"><span>'+step+'</span></label>').join('')}</fieldset>
    <h2 id="worksheet" tabindex="-1">${heading}</h2><p>${advice}</p>
    <div class="guide-example"><div><strong>JSON worksheet</strong></div><pre><code>${template}</code></pre></div>
    <p>Copy this blank template into your own notes. It is not a server configuration file.</p>
    <nav id="next" tabindex="-1" aria-label="Related help">${related??(next?'<a href="/docs/'+next[0]+'">Next · '+next[1]+' →</a>':'<a href="/docs/">Back to all guides →</a>')}
    <a href="/agency/contact">Agency support ↗</a></nav></article>`;
}

export function guidesPage(d,key) {
  const main=d.querySelector('main');
  const index=guides.findIndex(([slug])=>'docs/'+slug===key);
  let title='Server planning guides';
  let desc='Practical checklists for configuration, testing and troubleshooting. Product guides and downloads are on hold.';
  const search='<form class="finder" action="/docs/search" role="search"><input name="q" type="search" maxlength="80" required aria-label="Search guides" placeholder="Search guides" autocomplete="off"><button>Search</button></form>';
  const home=`<div class="kq-library-intro"><span>Kwelq Docs</span><h1>${title}</h1><p>${desc}</p>${search}<small>Use topic keywords only. Avoid personal details.</small></div>`;
  if(index>=0) {
    [,title,desc]=guides[index];
    main.innerHTML='<div class="wrap kq-library">'+article(index)+directory()+'</div>';
  } else if(key==='docs/search'){
    main.classList.remove('reading');
    title='Search guides';
    desc='Find a server planning guide by topic.';
    main.innerHTML='<div class="wrap kq-library"><div>'+search+'<section class="kq-results" aria-label="Guide results"><h1>Search results</h1><p>Enter a topic to search.</p></section></div>'+directory()+'</div>';
  } else if(key==='docs/products'||key==='support/products'){
    title=key==='docs/products'?'Product guides on hold':'N3X product help';
    desc='There are no published resources or downloads in this preview.';
    main.innerHTML=`<article class="wrap kq-guide"><h1>${title}</h1><p>${desc}</p>
      <h2>Already have a resource?</h2><p>Use the documentation for your exact version. For an existing purchase, check the receipt and contact the original provider if you need access.</p>
      <nav aria-label="Help options"><a href="/docs/troubleshooting">Troubleshooting checklist →</a>
      <a href="/support/orders">Existing order help ↗</a><a href="/store/#games">Browse game categories ↗</a></nav></article>`;
  } else if(key==='docs/') main.innerHTML='<section class="wrap kq-library">'+home+directory()+'</section>';
  else throw Error('Unreviewed documentation page');
  d.title=title+' | Kwelq '+(key.startsWith('docs/')?'Docs':'Support');
  d.querySelector('meta[name=description]').content=desc;
  for(const el of d.querySelectorAll('meta[property^="og:"],link[rel=canonical]'))el.remove();
}

export function supportLinks(d,key){
  const main=d.querySelector('main');
  if(key==='support/'||key==='support/agency'){
    const paths='<nav class="wrap kq-help-links" aria-label="Choose support"><a href="/agency/contact">Agency support ↗</a><a href="/agency/quote">Prepare an enquiry ↗</a><a href="/support/orders">N3X order help →</a></nav>';
    main.insertAdjacentHTML('afterbegin',paths);
  }
  for(const card of main.querySelectorAll('a[href="/support/products"]')){
    const p=card.querySelector('p');
    if(p)p.textContent='Find general troubleshooting steps or help with an existing purchase.';
  }
  for(const p of main.querySelectorAll('p')){
    if(p.textContent.includes('Free resources link to')) {
      const link=p.querySelector('a');
      p.textContent='No. Listings, downloads and purchases are closed. ';
      if(link)p.append(link);
    }
  }
  for(const a of main.querySelectorAll('a[href="/agency/quote"]'))a.textContent='Prepare an enquiry ↗';
  const form=main.querySelector('form.draft');
  if(form){
    const email=form.querySelector('input[type=email]');
    email.removeAttribute('required');
    email.parentElement.firstChild.textContent='Sample reply email (optional)';
  }
}

// The local worker fills its result list first. Echo only the bounded query,
// escaping for both double-quoted attributes and ordinary text. No inline script.
export function searchSummary(html,query) {
  const term=(query||'').trim().slice(0,100);
  if(!term)return html;
  const escaped=term.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'","&#39;");
  const results=html.split('<h1>Search results</h1>')[1]?.split('</section>')[0]||'';
  const count=(results.match(/<a href=/g)||[]).length;
  const summary='<p class="kq-query" id="query-summary" role="status">'+count+
    (count===1?' result':' results')+' for “<bdi>'+escaped+'</bdi>”</p>';
  return html.replace('<input name="q"',()=>'<input value="'+escaped+'" aria-describedby="query-summary" name="q"')
    .replace('<h1>Search results</h1>',heading=>heading+summary);
}
export {article as guideArticle,directory};
