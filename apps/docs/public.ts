import { guides, guideArticle, guideTerms, directory } from '../../kwelq-visual/guides.mjs';
import { escapeHtml as esc } from '../../worker/src/domain/sanitize';
import { site } from '../site';
import { article, guidance, icon, link, url, type Pages } from '../ui';

const index=directory().replaceAll('href="/docs/','href="/');
const library=(body:string)=>'<div class="wrap kq-library">'+body+index+'</div>';
const finder=(term='')=>`<form class="finder" action="/search" role="search">
  ${icon('search')}<input name="q" value="${esc(term)}" type="search" maxlength="80" required aria-label="Search guides"
  ${term?'aria-describedby="query-summary"':''} placeholder="Search guides" autocomplete="off"><button>Search</button></form>`;
const title='Server planning guides';
const summary='Check compatibility, plan configuration changes and diagnose problems before updating a server.';
const home=article(title,summary,library(`<div class="kq-library-intro"><span>Kwelq Docs</span>
  <h1>${title}</h1><p>${summary}</p>${finder()}<small>Use topic keywords only. Avoid personal details.</small></div>`)+
  `<div class="wrap doc-paths"><section><h2>Working on an app?</h2><p>Learn how to describe a failing AI feature or handle duplicate events in an automation.</p>
    ${link(url('agency','/blog'),'Read the engineering notes ↗')}</section>
  <section><h2>Looking for a resource?</h2><p>Product guides and downloads are on hold. For an existing purchase, use your receipt and product support guidance.</p>
    ${link('/products','Product documentation →')} ${link(url('support','/products'),'Find N3X help ↗')}</section></div>`);
const pages:Pages={};
const terms:Record<string,string>={};
guides.forEach((row,i)=>{
  const [slug,name,description]=row as [string,string,string,string[]];
  terms['/'+slug]=guideTerms(i);
  const adjacent=(offset:number)=>{
    const target=guides[i+offset];
    return target?link('/'+target[0],(offset<0?'← Previous · ':'Next · ')+target[1]):'';
  };
  const body=guideArticle(i,adjacent(-1)+adjacent(1)).replaceAll('href="/docs/','href="/').replace('/agency/contact',url('agency','/contact'));
  const rail=guides.map(([key,label],j)=>link('/'+key,String(j+1).padStart(2,'0')+'   '+label,j===i?'current':'')).join('');
  pages['/'+slug]=article(name,description,`<div class="wrap guide-layout">
    <aside>${finder()}<details class="guide-toggle"><summary>Guide navigation</summary>
    <nav aria-label="Server planning guides">${rail}</nav></details></aside>
    <div class="guide-content">${body}${guidance('docs')}</div></div>`);
});
pages['/products']=article('Product guides on hold','There are no published resources or downloads in this preview.',
  `<article class="wrap kq-guide"><nav class="guide-crumb" aria-label="Breadcrumb">${link('/','All guides')} / <span aria-current="page">Products</span></nav>
    <h1>Product guides on hold</h1><p>There are no published resources or downloads in this preview. Installation commands and product-specific requirements remain unavailable.</p>
    <h2>Check an existing resource</h2><ol>
      <li>Find the release and version on your original listing. Use the author’s instructions for that version.</li>
      <li>${link('/compatibility','Compare dependencies')} before changing a server. Pause if the framework or start order is undocumented.</li>
      <li>${link('/installation','Plan a test installation')} with a restore point. Record a failure in the ${link('/troubleshooting#worksheet','troubleshooting worksheet')}.</li>
    </ol>
    <nav class="guide-jumps" aria-label="Help options">${link(url('support','/products'),'Product assistance ↗')}${link(url('support','/orders'),'Existing order help ↗')}</nav></article>`);
terms['/products']='product resource release dependencies downloads manual instructions order purchase';
export default site('docs',home,pages,{
  paths:[],searchText:path=>terms[path]??'',async render(){return null},
  search(term,hits){
    const results=hits.map(path=>'<p>'+link(path,pages[path]!.title)+'<small>'+esc(pages[path]!.summary)+'</small></p>').join('')||'<p>No matches. Try a topic like compatibility, rollback or crash. You can also browse all guides.</p>';
    return article('Search guides','Find a server planning guide by topic.',library(`<div>${finder(term)}
      <section class="kq-results" aria-label="Guide results"><h1>Search results</h1>
      <p id="query-summary" class="kq-query" role="status">${hits.length} result${hits.length===1?'':'s'} for “<bdi>${esc(term)}</bdi>”</p>
      ${results}</section></div>`));
  }
});
