/* global document,window,__RESOURCES__ */
// Read the same editorial pins for every placement. No discovery at runtime.
(()=>{
 const $=s=>document.querySelector(s);
 const link=(href,label)=>{const a=document.createElement('a');a.href=href;a.textContent=label;return a;};
 const url=(site,path)=>$('footer [data-site="'+site+'"]').href.replace(/\/$/,'')+path;
 const path=window.location.pathname;
 const candidates=__RESOURCES__;
 const resource=candidates.find(r=>path.endsWith('/'+r.slug));
 const slot=$('.agency')&&path.endsWith('/portfolio')||$('.docs')&&path.endsWith('/troubleshooting')||$('.store')&&path.endsWith('/c/scripts');
 if(slot||resource){
  const list=document.createElement('section');
  list.className='source-index wrap';
  const head=document.createElement('h2');
  head.textContent=resource?'Source & attribution':$('.agency')?'Open-source work':$('.store')?'Free FiveM scripts':'Resource instructions';
  list.append(head);
  for(const r of resource?[resource]:candidates){
    const row=document.createElement('div'),project='https://github.com/Mr-Dx-DEV/'+r.repository;
    const label=document.createElement('b');label.textContent=r.title;
    const note=document.createElement('span');note.textContent=r.credit+' · '+r.licence+' · '+r.compatibility;
    row.append(label,note,link(project+(r.release?'/releases/tag/'+r.release:'/tree/'+r.revision),r.release?'Release ↗':'Pinned source ↗'));
    if(r.upstream)row.append(link('https://github.com/'+r.upstream,'Original project ↗'));
    if(!$('.store')||!resource)row.append(link(url('store','/resources/'+r.slug),'N3X resource ↗'));
    if(!$('.docs')||!resource)row.append(link(url('docs','/products/'+r.slug),'Guide ↗'));
    list.append(row);
  }
  ($('.reading')||$('main')).append(list);
 }
 const product=window.n3xWorkbench?.find(p=>p.cents&&path.endsWith('/'+p.slug));
 if(!product||!$('.listing h1'))return;
 const title=$('.listing h1'),banner=document.createElement('section');
 banner.className='editorial-cover';
 const small=document.createElement('small');small.textContent='N3X  /  '+product.slug.toUpperCase()+'   ·   Collection artwork';
 const desc=document.createElement('p');desc.textContent=product.compatibility+'  ·  Tebex  ·  Unavailable';
 title.before(banner);banner.append(small,title,desc);
 const notes=document.createElement('section');notes.className='release-check';
 const heading=document.createElement('h2');heading.textContent='Before installation';
 const note=document.createElement('p');note.textContent='Dependencies, release history, media rights and delivery are awaiting confirmation. Check the original resource documentation before installation.';
 notes.append(heading,note,link(url('docs','/compatibility'),'Compatibility guide ↗'),link(url('support','/products'),'Product support ↗'));
 $('.work-related')?.before(notes);
})();