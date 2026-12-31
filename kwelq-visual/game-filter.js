/* global document,window */
(() => {
  const filter=document.querySelector('.n3-filter');
  if(filter){
    filter.hidden=false;
    const links=[...document.querySelectorAll('#games [data-game]')];
    const status=document.querySelector('.n3-status');
    const field=filter.querySelector('input');
    const clear=document.querySelector('[data-clear-filter]');
    const update=()=>{
      const term=field.value.toLowerCase().trim();
      const words=term.split(/\s+/);
      if(clear)clear.hidden=!term;
      let matches=0;
      for(const link of links){
        const text=link.dataset.game+' '+link.querySelector('strong').textContent.toLowerCase()+' '+link.dataset.keywords;
        link.hidden=!words.every(word=>text.includes(word));
        if(!link.hidden)matches++;
      }
      status.textContent=!term?'Category preview · 0 products':matches?matches+(matches===1?' game':' games')+' · 0 products':'No matching categories. Try another game or a shorter term.';
    };
    field.addEventListener('input',update);
    clear?.addEventListener('click',()=>{field.value='';update();field.focus()});
    window.addEventListener('pageshow',update);
  }
})();
