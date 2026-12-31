import { site } from '../site';
import { article, buttons, cards, icon, switcher, search, link, section, url, type Pages } from '../ui';
import { draft } from '../forms';

const tebex=link('https://www.tebex.io/support','Tebex Support ↗','button');
const help=buttons(tebex,link('/contact','Other contact options'));
const options=`<nav class="wrap help-routes" aria-label="Choose support">
  <a href="${url('agency','/contact')}">${icon('code')}<span><strong>Agency support</strong><small>New briefs and existing projects</small></span>${icon('arrow')}</a>
  <a href="/products">${icon('box')}<span><strong>N3X product help</strong><small>Resources and purchase guidance</small></span>${icon('arrow')}</a>
  <a href="${url('docs','/troubleshooting')}">${icon('book')}<span><strong>Troubleshooting</strong><small>Work through the server checklist</small></span>${icon('arrow')}</a>
</nav>`;
const topics:Pages={
  '/products':article('N3X product help','There are no published resources or downloads in this preview.',
    '<h2>Check the resource first</h2><p>Match the resource version, framework and dependencies to the original documentation. Reproduce crashes in a test copy and note the first error without personal data.</p>'+
    buttons(link(url('docs','/products'),'Product documentation ↗'),link('/contact#support-note','Prepare a support note →'))+
    buttons(link(url('docs','/troubleshooting'),'Troubleshooting checklist →'),link(url('store','/#games'),'Browse game categories ↗'))+
    '<h2>Purchased products</h2><p>Use the creator contact on your original listing. Have your resource version, framework and steps to reproduce ready. Do not post payment details publicly.</p>'+link('/delivery','Missing a purchase? →'),'box'),
  '/orders':article('Existing orders','Get help with a receipt or a payment made through Tebex.',
    '<h2>Find your receipt</h2><p>Check the purchase mailbox and spam folder for the Tebex confirmation. Use the help link on your receipt. If you cannot find one, go directly to Tebex Support.</p><h2>Pending payment</h2><p>Check with Tebex before paying again. This site cannot look up orders or take payment.</p>'+help,'receipt'),
  '/delivery':article('Delivery help','Check what to do if a resource has not arrived.',
    '<ol><li>Confirm the payment status on the original receipt.</li><li>Compare the recipient account and product with the listing. Never share login codes.</li><li>For a completed purchase, contact the creator through the original listing with the missing item and relevant version. Use receipt help for payment issues.</li></ol><p>This site cannot issue or transfer access.</p>'+help,'cloud'),
  '/refunds':article('Refund enquiries','Find the right channel for a billing dispute or refund request.',
    '<p>Use the help link on the original receipt or contact Tebex Support for a Tebex purchase. Explain what happened and when. Keep details in the provider’s private channel.</p><p>Refund decisions and timing cannot be confirmed here. For an agency engagement, reply in the original project thread.</p>'+help,'nodes'),
  '/agency':article('Agency enquiries','Plan a new brief or follow up on existing work.',
    '<h2>Already working with us?</h2><p>Reply in your original project thread. Include the last step that worked, what happened next and what you expected. Leave out private links and credentials.</p>'+
    buttons(link('/contact#support-note','Prepare a project support note →'),link(url('agency','/contact#meeting'),'Plan a meeting ↗'))+
    '<h2>Starting a project?</h2><p>New enquiries are closed. You can check a sample brief on your device without sending a message.</p>'+
    buttons(link(url('agency','/quote'),'Prepare an enquiry ↗','button'),link(url('agency','/contact'),'Agency support ↗'))+
    '<nav class="kq-help-links" aria-label="Related help">'+link(url('agency','/services'),'Explore services ↗')+link('/orders','N3X order help →')+'</nav>','code'),
  '/contact':article('Contact options','Reach Tebex about a purchase or prepare a local support note.',
    buttons(link('/agency','Agency enquiries →'),link('/products','N3X product help →'))+
    '<p>Use the original project or creator thread for existing work. Kwelq email and ticket submission are unavailable. This site cannot verify an identity, retrieve account data or process orders.</p>'+tebex+
    draft('Support note',['Setup','Compatibility','Delivery','Previous project','Other']).replace('<form ','<form id="support-note" '),'support')
};
const pages:Pages={...topics,
  '/knowledge':article('Knowledge base','Find a guide by topic.',search('Search help articles')+cards(topics)+buttons(link('/faq','Frequently asked questions →'))),
  '/faq':article('Frequently asked questions','Answers about products, purchases and support.',
    search('Search help articles')+[['Can I buy a package here?','No. Purchases are closed. Listings and downloads are closed.','/products'],
      ['Where is my receipt?','Check the mailbox used for checkout, including spam. Follow the Tebex help route for missing receipts.','/orders'],
      ['Can I request a refund here?','There is no refund form here. Start with the original receipt or provider.','/refunds'],
      ['What should I do if a resource crashes?','Reproduce the issue on a private test server. Record framework and resource versions, exact steps and the first error with private details removed.','/products'],
      ['Can I book an Agency meeting?','Meeting requests are closed. A proposed date and time would need owner approval before a meeting is confirmed.','/agency'],
      ['How do I follow up on a project?','Use your original project thread. Include the last successful step and the result you expected. Keep private details out of public channels.','/agency'],
      ['How do I open a ticket?','Intake is closed. A local note does not create a ticket or send an email.','/contact']]
      .map(([q,a,path])=>'<details><summary>'+q+'</summary><p>'+a+'</p>'+link(path!,'Read more →')+'</details>').join(''))
};
// Each ribbon uses a different curvature and pointer depth.
const landscape=`<svg class="landscape" viewBox="0 0 1440 500" preserveAspectRatio="none" aria-hidden="true">
 <path fill="#f7ebc7" d="M715 520Q1070 464 1136 184T1480-64V520Z"/>
 <path fill="#fec7aa" d="M769 520C1048 498 1171 418 1247 272S1397 117 1495 89V530Z"/>
 <path fill="#a7ddc7" d="M-55 388Q168 566 499 470C855 376 1097 604 1490 195V540H-55Z"/>
 <path fill="#5eb79f" d="M-50 445Q123 498 170 520H-50ZM830 530Q1344 484 1480 284V530Z"/>
 <path stroke="#126b59" stroke-width="1.4" fill="none" d="M-20 410Q148 558 476 485M961 506Q1278 496 1447 287"/>
</svg>`;
const conversation=`<svg aria-hidden="true" class="conversation" viewBox="0 0 420 310" fill="none" stroke="#102f32" stroke-linejoin="round" stroke-linecap="round" stroke-width="4">
<path d="M35 161q33 148 248 120t87-199Q295-28 97 47T35 161Z" stroke-width="2" stroke-dasharray="4 10"/>
<g transform="rotate(9 270 155)"><path fill="#153537" d="M162 112h174q35 0 35 35v61q0 26-23 33v44l-60-38H162Z"/>
<path fill="#ff926d" d="M156 104h174q35 0 35 35v61q0 26-23 33v44l-60-38H156Z"/>
<path d="M273 171v14m32-14v14m-35 13q20 19 39 0"/></g>
<g transform="rotate(-10 154 117)"><path fill="#123436" d="M62 49h146q44 0 44 44v63q0 33-34 33h-88l-61 45v-45q-39 0-39-37V84q0-35 32-35Z"/>
<path fill="#fff" d="M56 40h146q44 0 44 44v63q0 33-34 33h-88l-61 45v-45q-39 0-39-37V75q0-35 32-35Z"/>
<g fill="#126b59"><circle cx="93" cy="111" r="10"/><circle cx="135" cy="111" r="10"/><circle cx="177" cy="111" r="10"/></g></g>
<path d="M289 18q-2 32-28 35 28 2 28 31 1-29 30-31-29-4-30-35Z" fill="#fff"/><path d="m5 79 11 5M23 48l9 10m313 38 19-16m-35-2 6-16"/></svg>`;
export default site('support',article('Customer support','Help with existing purchases, projects and resources.',
  `<section class="tint">${landscape}<div class="wrap help"><div><span class="overline">Kwelq support</span>
    <h1>What can we<br>help you <em>with?</em></h1>${search('Search help articles')}
    <div class="popular">Quick links ${link(url('agency','/quote'),'Prepare an enquiry ↗')}${link('/orders','Find a receipt')}${link('/refunds','Refunds')}${link('/faq','FAQ')}</div></div>${conversation}</div></section>`+options+
  `<div class="wrap paths" data-switch="0"><div class="topic-menu"><h2>Choose a topic</h2>
    ${switcher('Support topics',['Orders & delivery','Products & services'])}
    ${link('/knowledge','View all help articles ↗')}</div>
    <div aria-live="polite"><section data-panel><h2>Orders & delivery</h2>${cards(topics,['/orders','/delivery','/refunds'])}</section>
    <section data-panel><h2>Products & services</h2>${cards(topics,['/products','/agency','/contact'])}</section></div></div>`+
  section('Common questions',pages['/faq']!.body.replace(search('Search help articles'),''),link('/knowledge','Knowledge base →'))),pages);
