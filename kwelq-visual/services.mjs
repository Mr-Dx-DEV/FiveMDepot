// Service scope supplied by the owner. No client history or performance claims.
export const areas = [
  ['Crash diagnosis & bug fixing','Reproduce a crash, isolate a failing Lua resource and check a proposed fix against the original steps.','FiveM FXServer · txAdmin · Lua'],
  ['Server & infrastructure engineering','Plan a VPS setup, inspect reverse proxy rules and review a server configuration before a change.','Linux and Windows VPS · Cloudflare · NGINX'],
  ['Database optimization & migration','Investigate slow queries, review indexes and plan a migration with backups and a restore rehearsal.','MySQL · MariaDB · Backup and recovery'],
  ['In-game apps, interfaces & mechanics','Scope a game mechanic, design a browser-based NUI interface or connect a Lua resource to a REST API or webhook.','FiveM · Qbox · QBCore · ESX']
];
export function expertise(d) {
  const section=d.createElement('section');
  section.className='wrap kq-expertise';
  section.id='server-work';
  section.innerHTML=`<div><span class="overline">Technical services</span>
    <h2>Game servers &amp; infrastructure</h2>
    <a href="/agency/contact#meeting">Plan a meeting ↗</a></div><div class="kq-specialties"></div>`;
  for (const [i,[name,scope,stack]] of areas.entries()) {
    const item=d.createElement('details');
    item.innerHTML=`<summary><span>0${i+1}</span><strong></strong></summary><p></p><small></small>`;
    item.querySelector('strong').textContent=name;
    item.querySelector('p').textContent=scope;
    item.querySelector('small').textContent=stack;
    if (!i) item.setAttribute('open','');
    section.lastElementChild.append(item);
  }
  return section;
}
