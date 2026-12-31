import {all,root} from './db.mjs';
import {writeFileSync} from 'node:fs';
const text=s=>s.replaceAll('|','\\|').replaceAll('\n',' ');
const amount=p=>p.currency+' '+(p.priceCents/100).toFixed(2);
const data=[
 '# N3X · Private reconciliation ledger',
 '',
 '19 December 2026 · **Recorded inventory only. Live coverage unresolved.** [Interactive comparison](http://127.0.0.1:8834/#reconcile)',
 '',
 'The source is the 18 December public observation. Seven historical inventory copies match it byte for byte. Direct attempts at the store, Scripts and one package returned a challenge page. No current Headless payload or Creator export was available. Prices are the recorded USD values, independent of any later discount, sale or tax.',
 '',
 '| Group | Public record | Verified subcategories | Active / disabled / hidden |',
 '| --- | ---: | --- | --- |',
 '| Scripts | 29 | Unknown | Unknown |',
 '| Props | 0 | Unknown | Unknown |',
 '| Vehicles | 0 | Unknown | Unknown |',
 '| Maps | 0 | Unknown | Unknown |',
 '',
 'All rows carry a Tebex assignment and unavailable status. For **every row**, current base and total price, visibility, product dependencies, approved media, discounts, subscription terms, Cfx.re asset mapping, fulfilment and distribution authority require source evidence. A reference count does not establish ownership. No recorded package was dropped. The live difference cannot be calculated.',
 '',
 '| Package ID | Script | Recorded price | Seller framework claim | Image references | Current status |',
 '| --- | --- | --- | --- | ---: | --- |',
 ...all.map(p=>'| ['+p.packageId+'](http://127.0.0.1:8834/#product/'+p.packageId+') | '+text(p.title)+' | '+amount(p)+' | '+text(p.compatibility||'Missing')+' | '+p.images.length+' | Held · unverified |'),
 '',
 '## Description and evidence index',
 '',
 ...all.flatMap(p=>['### '+p.packageId+' · '+p.title,'',p.description,'',p.issue||'Shared evidence gaps apply.','',
 '[Private preview](http://127.0.0.1:8833/store/products/n3x-'+p.packageId+') · [Listing]('+p.url+') · '+p.images.map((url,i)=>'[Media '+(i+1)+']('+url+')').join(' · '),''])
];
writeFileSync(root+'inventory.md',data.join('\n'),{flag:'wx'});