/* global document,window */
// Shared by intercepted owner documents only. No browser storage or query parameters.
(()=>{
  const workspace=document.body.dataset.workspace,path=window.location.pathname;
  const main=document.querySelector('main');
  main.tabIndex=-1;
  const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
  const jump=node('button','Skip to content');jump.className='jump';jump.onclick=()=>main.focus();
  const rail=node('aside');rail.className='rail';
  const brand=node('strong','Kwelq');brand.prepend(document.getElementById('owner-mark').content.cloneNode(true));brand.append(node('small','Owner'));
  const nav=node('nav');nav.setAttribute('aria-label','Owner navigation');
  const destinations=[
    ['/overview','Overview','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
    ['/projects','Projects','M3 6q0-2 2-2h5l3 3h6q2 0 2 2v9q0 2-2 2H5q-2 0-2-2z M3 11h18'],
    ['/','Applications','M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 6 0 0 1 16 0'],
    ['/reviews','Customer reviews','M12 3l3 6 6 .9-4.5 4.5 1 6.6-5.5-3-5.5 3 1-6.6L3 9.9 9 9z'],
    ['/requests','Support','M3 6q0-2 2-2h14q2 0 2 2v9q0 2-2 2h-9l-6 4z M8 9h8 M8 13h5'],
    ['/meetings','Meetings','M4 6h16v15H4z M4 11h16 M8 3v5 M16 3v5']
  ];
  for(const [href,text,d] of destinations){
    const link=node('a',text),ns='http://www.w3.org/2000/svg';
    const icon=document.createElementNS(ns,'svg'),line=document.createElementNS(ns,'path');
    icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
    line.setAttribute('d',d);icon.append(line);link.prepend(icon);link.href=href;
    if(href==='/reviews'){
      const short=node('span','Reviews');short.className='compact';
      link.setAttribute('aria-label',text);link.replaceChildren(icon,node('span',text),short);
    }
    if(path===href)link.setAttribute('aria-current','page');
    nav.append(link);
  }
  const bar=node('div');bar.className='toolbar';
  const sites=node('div');sites.setAttribute('role','group');sites.setAttribute('aria-label','Selected workspace');
  function clear(){main.replaceChildren()}
  function deny(){
    clear();main.append(node('h1','Workspace unavailable'),node('p','Check owner access and reload this page.'));
    main.focus();
  }
  for(const site of ['agency','store']){
    const button=node('button',site==='agency'?'Agency':'Store');
    button.setAttribute('aria-pressed',String(site===workspace));
    button.onclick=async()=>{
      if(site===workspace)return;
      bar.inert=true;clear();
      try{
        if(!(await window.ownerSettings({site})).ok)throw Error();
        window.location.reload();
      }catch{deny()}
    };
    sites.append(button);
  }
  const theme=node('button');
  function appearance(){
    const dark=window.getComputedStyle(document.documentElement).colorScheme==='dark';
    theme.textContent=dark?'Light mode':'Dark mode';
    theme.onclick=async()=>{
      const mode=dark?'light':'dark';
      try{
        if(!(await window.ownerSettings({theme:mode})).ok)throw Error();
        document.documentElement.dataset.theme=mode;appearance();
      }catch{deny()}
    };
  }
  appearance();
  bar.append(sites,theme);
  rail.append(brand,nav,node('small','Private rehearsal · Synthetic data only'));
  const content=node('div');content.className='content';
  document.body.prepend(jump,rail,content);content.append(bar,main);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',e=>{if(e.persisted)window.location.reload()});
})();
