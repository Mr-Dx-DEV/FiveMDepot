/* global document, performance, matchMedia, IntersectionObserver, navigator, window, CustomEvent */
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Only an explicit appearance choice is stored, scoped to this origin.
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const preferenceKey = 'kwelq.appearance';
  const valid = value => value === 'light' || value === 'dark' ? value : null;
  let choice = null;
  try { choice = valid(window.localStorage.getItem(preferenceKey)); } catch { /* Private browser */ }
  const theme = document.querySelector('header .kq-theme') || document.createElement('button');
  theme.type = 'button';
  theme.className = 'kq-theme';
  theme.setAttribute('role','switch');
  theme.setAttribute('aria-label','Dark mode');
  theme.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 13A9 9 0 1 1 11 3a7.5 7.5 0 0 0 10 10Z"/><g><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g></svg>';
  const applyTheme = () => {
    const mode = choice || (scheme.matches ? 'dark' : 'light');
    document.documentElement.dataset.appearance = mode;
    theme.setAttribute('aria-checked',String(mode === 'dark'));
    theme.title = mode === 'dark' ? 'Use light mode' : 'Use dark mode';
  };
  theme.addEventListener('click', () => {
    choice = document.documentElement.dataset.appearance === 'dark' ? 'light' : 'dark';
    applyTheme();
    try { window.localStorage.setItem(preferenceKey,choice); } catch { /* Keep the in-page choice */ }
  });
  scheme.addEventListener('change',applyTheme);
  window.addEventListener('storage', event => {
    if (event.key !== preferenceKey && event.key !== null) return;
    choice = valid(event.newValue);
    applyTheme();
  });
  applyTheme();
  if (!theme.isConnected) document.querySelector('header .launcher').after(theme);
  theme.hidden = false;
  const menu = document.querySelector('.menu');
  menu.hidden = false;
  document.querySelectorAll('.guidance').forEach(panel => {
    panel.hidden = false;
    const choices = panel.querySelectorAll('button');
    const answers = panel.querySelectorAll('[role=status]>div');
    choices.forEach((choice,index) => choice.addEventListener('click', () => {
      choices.forEach((item,i) => {
        item.setAttribute('aria-pressed',String(i === index));
        answers[i].hidden = i !== index;
      });
    }));
  });
  const launcher = document.querySelector('.launcher');
  const setMenu = open => {
    if (open) launcher.open = false;
    menu.setAttribute('aria-expanded', String(open));
  };
  launcher.addEventListener('toggle', () => { if (launcher.open) setMenu(false); });
  for (const type of ['pointerdown','focusin']) {
    document.addEventListener(type, e => { if (!launcher.contains(e.target)) launcher.open = false; });
  }
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape' && launcher.open) {
      launcher.open = false;
      launcher.querySelector('summary').focus();
    }
  });
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('focusin',e => {
    if (e.target!==menu && !e.target.closest('#navigation')) setMenu(false);
  });
  document.addEventListener('pointerdown',e => {
    if (!e.target.closest('header')) setMenu(false);
  });
  const navigation=document.getElementById('navigation');
  navigation?.addEventListener('click',e=>{
    if(e.target.closest('a'))setMenu(false);
  });
  // The browser may blur a hidden control before it dispatches the media change.
  const compact=matchMedia('(max-width:940px)');
  const transferFocus=focused=>{
    if(compact.matches && navigation?.contains(focused)) menu.focus({preventScroll:true});
    if(!compact.matches && focused===menu) navigation?.querySelector('a')?.focus({preventScroll:true});
  };
  document.addEventListener('focusout',e=>{
    if(!e.relatedTarget && (e.target===menu || navigation?.contains(e.target)) &&
       !e.target.getClientRects().length) transferFocus(e.target);
  });
  compact.addEventListener('change',()=>{
    const focused=document.activeElement;
    setMenu(false);
    transferFocus(focused);
  });
  const guide = document.querySelector('.guide-toggle');
  if (guide) {
    const media = matchMedia('(max-width: 850px)');
    const adapt = () => { guide.open = !media.matches; };
    media.addEventListener('change', adapt);
    adapt();
  }
  const checklist=document.querySelector('.guide-layout fieldset');
  if(checklist){
    const inputs=[...checklist.querySelectorAll('input[type=checkbox]')];
    const count=document.createElement('span');
    count.setAttribute('role','status');
    const clear=document.createElement('button');
    clear.type='button';
    clear.textContent='Clear checks';
    const tools=document.createElement('div');
    tools.className='guide-count';
    tools.append(count,clear);
    checklist.querySelector('p').after(tools);
    const tally=()=>{
      const total=inputs.filter(el=>el.checked).length;
      count.textContent=total+' of '+inputs.length+' checked';
      tools.style.setProperty('--progress',String(total/inputs.length));
      clear.hidden=!total;
    };
    clear.addEventListener('click',()=>{
      inputs.forEach(el=>{el.checked=false});
      inputs[0].focus();
      tally();
    });
    checklist.addEventListener('change',tally);
    window.addEventListener('pageshow',tally);
    tally();
  }
  const modal = document.querySelector('dialog[aria-label="Catalogue search"]');
  if (modal?.showModal) {
    document.querySelector('.quick').hidden = false;
    document.querySelector('.quick').addEventListener('click', () => {
      setMenu(false);
      modal.showModal();
      modal.querySelector('input').focus();
    });
    modal.querySelector('.close').addEventListener('click', () => modal.close());
  }
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,select,textarea')) return;
    const input = document.querySelector('main input[type=search]');
    if (input || modal?.showModal) {
      e.preventDefault();
      if (input) input.focus();
      else document.querySelector('.quick').click();
    }
  });
  for (const form of document.querySelectorAll('.draft')) {
    // Do not keep sample contact information in the browser's back/forward cache.
    window.addEventListener('pagehide',()=>form.reset());
    const counter=document.createElement('small');
    const text=form.querySelector('textarea');
    const tally=()=>{counter.textContent=text.value.length+' / 1,200 characters';};
    text.after(counter);
    text.addEventListener('input',tally);
    form.addEventListener('reset',()=>window.requestAnimationFrame(tally));
    tally();
    const check = form.querySelector('[type=button]');
    const message = form.querySelector('textarea');
    const result = form.querySelector('output');
    let next = 0;
    check.disabled = false;
    form.addEventListener('submit', e => e.preventDefault());
    for (const event of ['input', 'reset']) form.addEventListener(event, () => {
      result.textContent = '';
      form.removeAttribute('data-state');
      form.querySelectorAll('[aria-invalid]').forEach(el => {el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');});
      message.setCustomValidity('');
    });
    check.addEventListener('click', () => {
      if (form.querySelector('[tabindex="-1"]').value || performance.now() < next) {
        form.dataset.state = 'error';
        result.textContent = 'Check paused. Wait a moment before trying again.';
        return;
      }
      message.setCustomValidity(message.value.trim().length < 20 || message.value.length > 1200 ? 'Use 20 to 1,200 characters.' : '');
      const field = form.querySelector(':invalid');
      if (field) {
        field.setAttribute('aria-invalid','true');
        field.setAttribute('aria-describedby',result.id);
        form.dataset.state = 'error';
        result.textContent = field.parentElement.firstChild.textContent + ' — ' + field.validationMessage;
        field.focus();
        return;
      }
      form.dataset.state = 'checked';
      next = performance.now() + 3000;
      result.textContent = 'Draft checked locally. Nothing was sent.';
    });
  }

  for (const group of document.querySelectorAll('[data-switch]')) {
    const controls = group.querySelector('.switcher');
    const panels = [...group.querySelectorAll('[data-panel]')];
    const row = Number(group.dataset.columns) || (group.matches('.paths') ? 1 : 0);
    const choose = index => {
      panels.forEach((panel,i) => {
        panel.hidden = i !== index;
        controls.children[i].setAttribute('aria-pressed',String(i === index));
      });
      group.dataset.switch = index;
      group.dispatchEvent(new CustomEvent('selection',{detail:index}));
    };
    controls.hidden = false;
    choose(0);
    [...controls.children].forEach((button,i) => {
      button.addEventListener('click', () => {
        if (group.dataset.switch !== String(i)) choose(i);
      });
      button.addEventListener('keydown', e => {
        const delta = {ArrowRight:1,ArrowLeft:-1,ArrowDown:row,ArrowUp:-row}[e.key];
        if (!delta) return;
        e.preventDefault();
        const next = (i+delta+panels.length)%panels.length;
        controls.children[next].focus();
        choose(next);
      });
    });
  }

  const jumps=document.querySelector('.guide-jumps[aria-label="On this page"]');
  if(jumps){
    const highlight=()=>{
      for(const a of jumps.querySelectorAll('a')){
        if(a.hash===window.location.hash)a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      }
    };
    window.addEventListener('hashchange',highlight);highlight();
  }

  const reading = document.querySelector('.reading .copy');
  if (reading && reading.querySelectorAll('h2').length>1) {
    const outline=document.createElement('nav');
    outline.className='outline-guide';
    outline.setAttribute('aria-label','On this page');
    const title=document.createElement('b');
    title.textContent='On this page';
    outline.append(title);
    const headings=[...reading.querySelectorAll('h2')];
    const links=headings.map((heading,i)=>{
      const a=document.createElement('a');
      heading.id='section-'+(i+1);
      heading.tabIndex=-1;
      a.textContent=heading.textContent;
      a.href='#'+heading.id;
      outline.append(a);
      return a;
    });
    reading.querySelector('.lead').after(outline);
    let scheduled=false;
    const follow=()=>{
      scheduled=false;
      const current=Math.max(0,headings.findLastIndex(h=>h.getBoundingClientRect().top<=165));
      for (const [i,a] of links.entries()) {
        if (i===current) a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      }
    };
    follow();
    window.addEventListener('scroll',()=>{
      if (!scheduled) { scheduled=true; window.requestAnimationFrame(follow); }
    },{passive:true});
  }

  for (const code of document.querySelectorAll('.docs .copy>p code, .guide-example code')) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-path';
    button.setAttribute('aria-live','polite');
    button.textContent = 'Copy';
    const example=code.closest('.guide-example');
    button.title = example?'Copy JSON worksheet':'Copy '+code.textContent;
    button.setAttribute('aria-label',button.title);
    const clone=example?code:code.cloneNode(true);
    if(example)example.firstElementChild.append(button);
    else{
      const block=document.createElement('div');
      block.className='code-line';
      code.closest('p').after(block);
      block.append(clone,button);
    }
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = 'Copied ✓';
        button.setAttribute('aria-label',example?'Copied JSON worksheet':'Copied '+code.textContent);
      } catch {
        const range = document.createRange();
        range.selectNodeContents(clone);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = 'Selected · copy manually';
        button.removeAttribute('aria-label');
      }
    });
    button.addEventListener('blur', () => {button.textContent = 'Copy';button.setAttribute('aria-label',button.title);});
  }

  // Suggest only same-site article links already supplied by the server.
  for (const form of document.querySelectorAll('.docs .finder,.support .finder')) {
    const field = form.querySelector('input');
    const shortcut = document.createElement('kbd');
    shortcut.textContent = '/';
    shortcut.setAttribute('aria-hidden','true');
    field.setAttribute('aria-keyshortcuts','/');
    field.after(shortcut);
    const source = document.querySelectorAll('.kq-index a, .guide-layout aside nav a, .reader aside nav a, .reading .card, .paths a.card, .support .copy a.card, .support-results a.card, .popular a, .support .help-routes a');
    if (!source.length) continue;
    const tray = document.createElement('div');
    tray.className = 'suggestions';
    tray.id='search-suggestions';
    field.setAttribute('aria-controls',tray.id);
    const count=document.createElement('span');
    count.className='spoken';
    count.setAttribute('role','status');
    tray.hidden = true;
    form.append(tray,count);
    const suggest = () => {
      const term = field.value.trim().toLowerCase();
      const matches = new Map();
      const words = term.split(/\s+/);
      for (const a of source) {
        if (words.every(word=>a.textContent.toLowerCase().includes(word))) matches.set(a.href,a);
      }
      tray.replaceChildren();
      for (const a of [...matches.values()].slice(0,5)) {
        const item = document.createElement('a');
        item.href = a.href;
        item.textContent = (a.querySelector('strong') || a).textContent;
        tray.append(item);
      }
      tray.hidden = !term || !tray.childElementCount;
      count.textContent=!term?'':tray.hidden?'Press Enter to search all articles.':tray.childElementCount+' suggested links. Use the arrow keys to explore.';
    };
    field.addEventListener('input',suggest);
    field.addEventListener('focus',suggest);
    form.addEventListener('focusout',e => { if (!form.contains(e.relatedTarget)) tray.hidden = true; });
    form.addEventListener('keydown',e => {
      if (tray.hidden) return;
      if (e.key === 'Escape') {e.preventDefault();field.focus(); tray.hidden = true;count.textContent='';}
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const options = [field,...tray.children];
        if (!options.includes(e.target)) return;
        options[(options.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+options.length)%options.length].focus();
      }
    });
  }
  for (const form of document.querySelectorAll('form[role=search]')) {
    form.addEventListener('submit', () => form.setAttribute('aria-busy','true'));
    window.addEventListener('pageshow', () => form.removeAttribute('aria-busy'));
  }
  // Small, bounded responses to deliberate input. No idle animation loop.
  const pointer = matchMedia('(hover:hover) and (pointer:fine)');
  for (const el of document.querySelectorAll('.actions .button,.bar .ink,.feature,.resource,.conversation,.blueprint,.project-cover,.tint,.horizon,.kq-signature')) {
    let pending = 0, x = 0, y = 0;
    function position(){
      pending = 0;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const offset = (pos,size) => Math.max(-1,Math.min(1,2*pos/size-1)).toFixed(3);
      el.style.setProperty('--px',offset(x-rect.left,rect.width));
      el.style.setProperty('--py',offset(y-rect.top,rect.height));
    }
    function reset(){
      window.cancelAnimationFrame(pending);
      pending = 0;
      el.style.removeProperty('--px');
      el.style.removeProperty('--py');
    }
    el.addEventListener('pointermove',e => {
      if (!pointer.matches || reduced.matches || e.pointerType!=='mouse') return;
      x=e.clientX; y=e.clientY;
      if (!pending) pending=window.requestAnimationFrame(position);
    });
    el.addEventListener('pointerleave',reset);
    el.addEventListener('pointercancel',reset);
    reduced.addEventListener('change',reset);
    pointer.addEventListener('change',reset);
  }
  // No delay or interception of ordinary navigation.
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');
    if(!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
      a.origin!==window.location.origin || a.hash || a.target) return;
    document.body.classList.add('leaving');
    window.setTimeout(()=>document.body.classList.remove('leaving'),1800);
  });
  window.addEventListener('pageshow',()=>document.body.classList.remove('leaving'));
  // A single pass for all four sites. Never hide content while waiting for scroll.
  if ('IntersectionObserver' in window && !document.body.matches('.static-classic')) {
    const pause=document.querySelector('.classic-display .hold');
    const active=new Set();
    const stop=()=>{for(const animation of active) animation.cancel();active.clear();};
    const observer = new IntersectionObserver(entries => {
      let order=0;
      for (const {target,isIntersecting,boundingClientRect} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (reduced.matches || pause?.getAttribute('aria-pressed')==='true' ||
            target.matches(':focus-within,:target') || document.hidden) continue;
        if (target.matches('.kq-signature')) {
          target.classList.add('kq-visible');
          continue;
        }
        if (!target.animate || boundingClientRect.top<0) continue;
        const opacity=target.matches('.kq-reviews,.kq-specialties details,.kq-contact-grid section,.guide-layout fieldset')?1:.84;
        const animation=target.animate([{opacity,transform:'translateY(8px)'},{opacity:1,transform:'none'}],
          {id:'reveal',duration:330,delay:Math.min(2,order++)*38,fill:'backwards',easing:'cubic-bezier(.2,.7,.2,1)'});
        active.add(animation);
        animation.onfinish=animation.oncancel=()=>active.delete(animation);
      }
    });
    for (const el of document.querySelectorAll([
      '.directory a,.spotlight,.endnote h2,.home .resource,.reading .card,.copy>h2,.spec>div,.response',
      '.kq-signature,.kq-specialties details,.kq-developers > div,.kq-contact-grid section,.agency-journey li',
      '.market-topic,.market-card,.n3xdir-entry nav a,.kq-options details,.kq-help section,.after-collection .kq-reviews',
      '.support .card,.help-routes a,.kq-index a,.guide-layout fieldset,.site-end nav'
    ].join(','))) {
      if (el.matches('.kq-signature') || el.getBoundingClientRect().top>=window.innerHeight) observer.observe(el);
    }
    reduced.addEventListener('change',stop);
    pause?.addEventListener('click',stop);
    document.addEventListener('focusin',stop);
    document.addEventListener('visibilitychange',stop);
  }
})();
