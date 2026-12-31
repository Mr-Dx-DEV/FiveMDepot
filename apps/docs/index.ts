import { freeResources } from '../../storefront-local/free';
import { resources } from '../../worker/src/domain/resources';
import { escapeHtml as esc } from '../../worker/src/domain/sanitize';
import { site } from '../site';
import { article, buttons, cards, link, url, type Pages } from '../ui';

const products:Pages={};
for (const r of freeResources) {
  const repo='https://github.com/Mr-Dx-DEV/'+r.repository;
  const ref=r.release??r.revision;
  products['/products/'+r.slug]=article(r.title,r.description,
    '<h2>Compatibility</h2><p>'+esc(r.compatibility)+'. '+esc(r.requirements)+'</p>'+
    '<h2>Installation & configuration</h2><p>'+esc(r.note)+'</p>'+
    '<h2>Version & licence</h2><p>'+esc(r.credit)+' · '+esc(r.release??'Revision '+ref.slice(0,7))+' · '+
    link(repo+'/blob/'+ref+'/LICENSE',r.licence)+'</p>'+
    (r.upstream?link('https://github.com/'+r.upstream,'Original project ↗'):'')+
    buttons(link(repo+'/tree/'+ref+'#readme','Source instructions ↗','button'),link(url('store','/resources/'+r.slug),'N3X listing ↗'))+
    buttons(link('/troubleshooting','Troubleshooting →'),link(url('support','/products'),'Product help ↗')),r.release?'phone':'box');
}
const pages:Pages={
  '/products':article('N3X products','Choose a resource for its setup notes, dependencies and source.',cards(products),'box'),
  ...products,
  '/installation':article('Installation','Check requirements and follow the matching source instructions.',
    '<h2>Before you install</h2><ol><li>Record your server and framework versions. Compare them with the product guide.</li><li>Keep a backup and test in a private environment.</li><li>Use the linked release or revision. Keep licence notices with any copies.</li></ol><h2>Employment for LB Phone</h2><p>Use the neon_employment folder. Confirm that LB Phone, ox_lib, oxmysql and OneSync are available. Keep payroll in observe mode for testing.</p><h2>Devyn Backitems</h2><p>Check the qb-spawn hook and the instructions for your clothing system before changing your server. Follow the pinned source for integration details.</p>'+cards(products),'code'),
  '/configuration':article('Configuration','Review payroll mode, job support and item placement.',
    '<h2>Employment</h2><p>Check observe mode in config/server.lua before testing payroll. For secondary jobs on QBCore, check the snipe-multijob dependency.</p><h2>Backitems</h2><p>Use BackItems.lua to adjust model placement. Test spawn and clothing changes on your private server. See the source for the exact settings.</p>'+cards(products),'adjust'),
  '/compatibility':article('Compatibility','Compare supported frameworks and required integrations.',
    '<h2>Employment</h2><p>The project reports tests with qb-core 1.3.0 and LB Phone 2.8.1. QBox support follows the documented API. Runtime behavior on QBox remains unverified.</p><h2>Backitems</h2><p>Requires QBCore. Review qb-spawn and any qb-clothing or fivem-appearance integration.</p><h2>Reading a listing</h2><p>'+esc(resources[3].body)+'</p>'+link('/products','See requirements →'),'nodes'),
  '/troubleshooting':article('Troubleshooting','Check a missing countdown, spawn issues or a version mismatch.',
    '<h2>No payday countdown?</h2><p>Employment updates the countdown after the first paycheck. Check whether that event has happened before changing settings.</p><h2>Items missing after spawn?</h2><p>Compare the qb-spawn hook and your clothing setup with the linked Backitems instructions. Reproduce on a private server.</p><h2>Still stuck?</h2><p>Note the resource revision, dependencies, expected result and first failing step. Remove personal details and keys from any examples.</p>'+link(url('support','/products'),'Product support ↗'),'support'),
  '/versions':article('Versions & changelogs','Find the exact source revision and published release notes.',
    freeResources.map(r=>'<h2>'+esc(r.title)+'</h2><p>'+esc(r.revision.slice(0,7))+' · '+
      (r.release?link('https://github.com/Mr-Dx-DEV/'+r.repository+'/releases/tag/'+r.release,'Release notes ↗'):'No tagged release or verified changelog available.')+'</p>').join('')+link('/products','Product guides →'),'receipt'),
};
// Highlight verified paths and revision identifiers only. No inferred settings.
for(const page of Object.values(pages)) page.body=page.body.replace(/config\/server\.lua|BackItems\.lua|neon_employment/g,name=>'<code>'+name+'</code>');
// Exploded technical drawing for the guide index.
const layers = `<svg class="layers" viewBox="0 0 260 210" fill="none" stroke="#bbcfff" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">
<path stroke-dasharray="3 5" d="M22 10v182M130 0v210M238 10v182M0 67l245 122M260 67 15 189"/>
<g><path fill="#284acf" d="m26 143 104-52 104 52v7l-104 52-104-52z"/><path d="m26 143 104 52 104-52m-104 52v7"/></g>
<g><path fill="#4c70ff" d="m26 100 104-52 104 52v7l-104 52-104-52z"/><path d="m26 100 104 52 104-52m-104 52v7"/></g>
<g><path fill="#aabfff" d="m26 57 104-52 104 52v7l-104 52L26 64z"/><path fill="white" d="m26 57 104-52 104 52-104 52z"/>
<path stroke="#2346d6" stroke-width="5" d="m127 39-30 3-6 15m42 18 30-3 6-15m-33-12-12 24"/></g></svg>`;
export default site('docs',article('Documentation','N3X resource guides, configuration and compatibility.',
  `<div class="intro"><section class="blueprint"><div><span class="overline">N3X / FiveM</span><h1>Resource guides</h1>
  <p class="lead">Check your server setup, install a resource and find the source for your version.</p></div>${layers}</section>
  <h2>Choose a resource</h2>${cards(products)}
  <h2>Set up your server</h2>${cards(pages,['/installation','/configuration','/compatibility','/troubleshooting','/versions'])}</div>`),pages);
