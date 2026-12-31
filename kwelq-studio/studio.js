/* global document,window */
const $=s=>document.querySelector(s);
const steps=[
  ['Booking request received','Look for an open time','Return a confirmation'],
  ['Flag the incorrect answer','Trace it to a source','Run the same question again'],
  ['Read a new signup','Look for an existing record','Save one contact'],
  ['Back up the current data','Test a migration in isolation','Restore and compare records'],
  ['Reproduce a player action','Trace the load on the server','Check the change in game'],
  ['Define a reproducible issue','Compare fixes and risks','Test against the original case']
];
function walkthrough(box,service,plot){
  const demo=document.createElement('div');
  demo.className='runbook';
  const replay=document.createElement('button');
  const note=document.createElement('span');
  note.setAttribute('role','status');
  let stage=-1;
  function select(){
    const pos=service();
    note.textContent=stage<0?'Example workflow':`Demo 0${stage+1} / 03 · ${steps[pos][stage]}`;
    replay.textContent=stage<0?'Run demo →':stage===2?'Reset ↺':'Next step →';
    plot?.dispatchEvent(new window.CustomEvent('workflow',{detail:[0,5,8][stage]??-1}));
    const nodes=plot?plot.querySelectorAll('[data-panel]:not([hidden]) span'):box.querySelectorAll('li');
    nodes.forEach((n,i)=>n.classList.toggle('tracing',i===stage));
  }
  replay.onclick=()=>{stage=stage===2?-1:stage+1;select();};
  plot?.addEventListener('selection',()=>{stage=-1;select();});
  demo.append(note,replay);box.append(demo);select();
}
export function studio(){
  if(!$('.agency'))return;
  const plot=$('.sculpture');
  if(plot){
    const rail=$('.selector .switcher');
    const base=$('.selector [data-panel]');
    for(const [name,path,...labels] of [
      ['Cloud','cloud','Back up data','Rehearse migration','Check recovery'],
      ['Games','games','Player action','Trace server load','Retest in game'],
      ['Consulting','consulting','Define the issue','Compare options','Verify the fix']
    ]){
      const button=rail.firstElementChild.cloneNode(true);
      button.textContent=name;
      rail.append(button);
      const panel=base.cloneNode(true);
      const link=panel.querySelector('a');
      link.href=link.href.replace(/web$/,path);link.title='View '+name;
      panel.querySelectorAll('span').forEach((node,i)=>node.textContent=labels[i]);
      panel.hidden=true;
      base.parentNode.append(panel);
    }
    // One roving sequence for all six, replacing the original three-button rail.
    const expanded=rail.cloneNode(true);
    rail.replaceWith(expanded);
    const choices=[...expanded.children];
    const panels=plot.querySelectorAll('[data-panel]');
    const choose=i=>{
      choices.forEach((btn,j)=>{btn.setAttribute('aria-pressed',String(i===j));panels[j].hidden=i!==j;});
      plot.dataset.switch=i;
      plot.dispatchEvent(new window.CustomEvent('selection',{detail:i}));
    };
    choices.forEach((btn,i)=>{
      btn.onclick=()=>choose(i);
      btn.onkeydown=e=>{
        const d={ArrowLeft:-1,ArrowRight:1,ArrowDown:3,ArrowUp:-3}[e.key];
        if(!d)return;
        e.preventDefault();const n=(i+d+6)%6;
        choices[n].focus();choose(n);
      };
    });
    choose(0);
    walkthrough($('.selector'),()=>Number(plot.dataset.switch),plot);
  }
  const process=$('.process');
  const service=['web','ai','automation','cloud','games','consulting'].indexOf(window.location.pathname.split('/').pop());
  if(process&&service>=0)walkthrough(process,()=>service);
  const work=$('.spotlight');
  if(work){
    const strip=document.createElement('div');
    strip.className='portfolio-strip';
    const caption=document.createElement('p');
    caption.setAttribute('role','status');
    for(const [label,note] of [
      ['Jobs','Switch jobs in LB Phone. Secondary jobs on QBCore use snipe-multijob.'],
      ['Duty','Clock in and check duty status from the phone.'],
      ['Payslips','Filter payments by status and date. The first paycheck starts the countdown.']
    ]){
      const b=document.createElement('button');
      b.textContent=label;
      b.onclick=()=>{
        caption.textContent=note;
        for(const el of strip.querySelectorAll('button'))el.setAttribute('aria-pressed',String(el===b));
        work.dataset.view=label;
      };
      strip.append(b);
    }
    strip.append(caption);work.after(strip);strip.firstChild.click();
  }
}