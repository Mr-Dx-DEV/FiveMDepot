/* global document, location */
(() => {
  const viewer = document.querySelector('.viewer');
  if (viewer?.showModal) {
    const expand = document.querySelector('.expand');
    expand.hidden = false;
    expand.addEventListener('click', () => viewer.showModal());
    viewer.querySelector('button').addEventListener('click', () => viewer.close());
  }
  for (const link of document.querySelectorAll('.chips a,.tabs a')) {
    if (link.pathname === location.pathname) link.setAttribute('aria-current','page');
  }
  for (const stage of document.querySelectorAll('.reel,.media figure')) {
    let start;
    stage.addEventListener('touchstart',e => { start=e.touches.length===1?e.touches[0]:null; },{passive:true});
    stage.addEventListener('touchend',e=>{
      if (!start || e.touches.length) return;
      const delta=start.clientX-e.changedTouches[0].clientX;
      if(Math.abs(delta)<50 || Math.abs(delta)<2*Math.abs(start.clientY-e.changedTouches[0].clientY)) return;
      const parent=stage.closest('[data-switch]');
      const options=parent.querySelectorAll('.switcher button');
      options[(Number(parent.dataset.switch)+Math.sign(delta)+options.length)%options.length].click();
    },{passive:true});
  }
  // Retain server validation and the GET history. Preview pending filter choices.
  const form = document.querySelector('.listing form[role=search]');
  if (!form) return;
  const label = document.createElement('output');
  label.className = 'pending';
  label.setAttribute('aria-live','polite');
  form.after(label);
  const selects = [...form.querySelectorAll('select')];
  const input = form.querySelector('input');
  const button = form.querySelector('button');
  const original = selects.map(el => el.value);
  // Live narrowing only when all free rows are present. Never infer paid results.
  const rows = [...document.querySelectorAll('.results [data-terms]')];
  const count = form.parentElement.querySelector('.results')?.previousElementSibling;
  const normalize = value => value.toLowerCase().replaceAll('qb-core','qbcore');
  form.addEventListener('input', () => {
    const changed = input.value !== input.defaultValue || selects.some((el,i) => el.value !== original[i]);
    if (rows.length && count) {
      const {category,kind,framework} = form.elements;
      const terms = normalize(input.value).trim().split(/\s+/);
      let total = 0;
      for (const row of rows) {
        const compatible = framework.value === 'all' || normalize(row.dataset.framework).includes(framework.value);
        const found = terms.every(term => normalize(row.dataset.terms).includes(term));
        row.hidden = !compatible || !found || kind.value === 'paid' || !['all','free-assets'].includes(category.value);
        if (!row.hidden) total++;
      }
      count.hidden = changed;
      label.textContent = !changed ? '' : total ? total+' matching resource'+(total === 1 ? '' : 's') : 'No matches. Change the filters or use Reset.';
      return;
    }
    const chosen = selects.filter(el => el.value !== 'all').map(el => el.selectedOptions[0].textContent);
    button.textContent = changed ? 'Apply filters' : 'Search';
    label.textContent = changed ? 'Ready to apply · '+(chosen.join(' / ') || 'All resources') : '';
  });
})();
