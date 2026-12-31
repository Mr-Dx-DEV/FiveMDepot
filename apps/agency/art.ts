import { icon, switcher, type Pages } from '../ui';
import { escapeHtml as esc } from '../../worker/src/domain/sanitize';

// Each study traces one example from input to a checkable outcome.
const projects=[
  ['Web apps','web',[
    ['Booking form','A visitor picks a time for a call.'],
    ['Check availability','Check that the slot is still open.'],
    ['Confirm slot','Show the time in the visitor’s time zone.']
  ]],
  ['AI repair','ai',[
    ['Wrong answer','Flag an answer that invents a stock level.'],
    ['Check sources','Look for the missing quantity in the catalogue.'],
    ['Repeat test','Check that the answer now flags missing data.']
  ]],
  ['Automation','automation',[
    ['New signup','Start with one sample signup.'],
    ['Check duplicates','Check for a matching contact before saving.'],
    ['Add contact','Replay the signup and verify there is one record.']
  ]],
  ['Cloud','cloud',[
    ['Back up data','Take a backup before moving a database.'],
    ['Rehearse migration','Test the move on an isolated copy.'],
    ['Check recovery','Restore the backup and compare records.']
  ]],
  ['Games','games',[
    ['Player action','Reproduce a delay when opening an inventory.'],
    ['Trace server load','Find which resource slows the response.'],
    ['Retest in game','Repeat the action under the same load.']
  ]],
  ['Consulting','consulting',[
    ['Define the issue','Identify the step where a task fails.'],
    ['Compare options','Weigh the risks of each proposed fix.'],
    ['Verify the fix','Repeat the original task and check the result.']
  ]]
] as const;
const walkthrough=`<div class="walkthrough" hidden>
  <button type="button">Start example →</button>
  <span role="status" aria-atomic="true"></span></div>`;
export function processExample(path:string){
  const item=projects.find(([,slug])=>path==='/services/'+slug);
  if(!item) throw Error('Missing service example');
  return '<figure class="process"><figcaption>Example workflow</figcaption><ol>'+
    item[2].map(([label,note],i)=>'<li data-step="'+esc(note)+'"><span>0'+(i+1)+'</span>'+esc(label)+'</li>').join('')+'</ol>'+walkthrough+'</figure>';
}
export const sculpture = `<div class="sculpture" data-switch="0" data-columns="3">
  <div class="drawing"><img src="/agency.webp" width="1254" height="1254" alt="" loading="lazy"><canvas width="1100" height="840" hidden aria-hidden="true"></canvas></div>
  <div class="selector"><p class="kq-demo-label">Example workflows · No live actions</p>${switcher('Explore a service',projects.map(s=>s[0]))}
  <div aria-live="polite">${projects.map(([title,path,steps],i)=>
    '<div data-panel'+(i?' hidden':'')+'><a class="flow" href="/services/'+path+'" title="'+esc('View '+title)+'">'+
    steps.map(([label,note])=>'<span data-step="'+esc(note)+'">'+esc(label)+'</span>').join('')+icon('arrow')+'</a></div>').join('')}</div>
  ${walkthrough}</div></div>`;
export function directory(items:Pages){
  return '<div class="directory">'+Object.entries(items).map(([path,p],i)=>
    `<a href="${path}"><small>0${i+1}</small>${icon(p.icon)}<strong>${esc(p.title)}</strong><p>${esc(p.summary)}</p>${icon('arrow')}</a>`
  ).join('')+'</div>';
}
