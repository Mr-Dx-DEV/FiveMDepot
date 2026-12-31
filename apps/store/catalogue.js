/* global document,window */
(() => {
  if(!document.body.classList.contains('store'))return;
  for(const button of document.querySelectorAll('.market-card [aria-haspopup=dialog]')){
    const dialog=document.getElementById(button.getAttribute('aria-controls'));
    if(!dialog?.showModal)continue;
    button.hidden=false;
    button.addEventListener('click',()=>dialog.showModal());
    dialog.querySelector('.market-dismiss').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('close',()=>button.focus({preventScroll:true}));
  }
  function revealCategory(){
    const item=[...document.querySelectorAll('.kq-options details')].find(el=>'#'+el.id===window.location.hash);
    if(item){
      item.open=true;
      item.querySelector('summary').focus({preventScroll:true});
    }
  }
  window.addEventListener('hashchange',revealCategory);
  revealCategory();
  const form=document.querySelector('.market-tools');
  if(!form)return;
  const toggle=form.querySelector('.market-toggle');
  const compact=window.matchMedia('(max-width:740px)');
  function update(){
    const count=[...form.querySelectorAll('select,input[type=number]')].filter(el=>
      el.value&&!['all','directory'].includes(el.value)).length;
    toggle.textContent='Filters & sort'+(count?' ('+count+')':'');
  }
  function resize(){
    toggle.hidden=!compact.matches;
    if(compact.matches&&form.contains(document.activeElement))toggle.setAttribute('aria-expanded','true');
  }
  toggle.addEventListener('click',()=>toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true')));
  form.addEventListener('invalid',()=>toggle.setAttribute('aria-expanded','true'),true);
  form.addEventListener('input',update);
  window.addEventListener('pageshow',update);
  compact.addEventListener('change',resize);
  resize();
  update();
})();
