// Transform only the verified 15D publication tree. Keep the integrated preview intact.
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {join} from 'node:path';
import {digest,read} from './verify-15b.mjs';

const notice='THIRD-PARTY-NOTICES.txt';
const pin='1a7d879136e795540de7ad7d2c774a7c2b4e9f705eba529f6f6e39756991da9e';
const policies=`
  '/contact':article('Contact Kwelq','Email Kwelq about website support, privacy or content. Booking and project intake are closed.',anchors(contact)),
  '/privacy':article('Privacy','How information moves through Kwelq Agency, Store, Docs and Support. Updated 20 December 2026.',
    '<h2>Visiting and searching</h2><p>Cloudflare handles web requests to serve and protect these sites. A request includes your IP address, browser headers and the address you visit. Search and filter terms in a URL travel with the request and may appear in browser history and hosting logs. Keep names, account details and private links out of searches.</p>'+
    '<h2>What stays in your browser</h2><p>When you choose an appearance, this site saves that preference under <code>kwelq.appearance</code> in local storage. Clear site data for each host to remove it. The site code does not set tracking cookies or load advertising or analytics scripts.</p>'+
    '<p>Sample briefs, meeting plans, reviews and support notes stay on the page. Use fictional details and clear your draft when finished. Your browser may restore form fields. The sites do not open an account, accept uploads or create a customer record from these drafts.</p>'+
    '<h2>Email and retention</h2><p>Email is separate from the site. If you write to us, your address, message and any attachments pass through mail providers so we can read and respond to your request. Messages can remain in mailboxes and backups. Hosting and mail providers may keep technical records for operations and security. The site code keeps no search database.</p>'+
    '<h2>Your choices</h2><p>To ask about access, correction or deletion, email <strong>support@kwelq.com</strong> with the site and approximate date. Leave out sensitive information. We may need to verify the request. Following a link to another service takes you to its own privacy practices.</p>'+link('/contact','Contact Kwelq →')),
  '/legal':article('Legal information','Kwelq publishes these four informational sites under the Kwelq name. Updated 20 December 2026.',
    '<h2>Scope</h2><p>Kwelq Agency describes services, Kwelq Store illustrates game categories, Kwelq Docs provides guides and Kwelq Support explains where to get help. These pages do not take orders, collect payment or deliver products.</p>'+
    '<h2>Credits and rights</h2><p>Game and service names identify topics and belong to their respective owners. Their appearance does not imply sponsorship, partnership or endorsement. Kwelq is independent of Rockstar Games and Cfx.re.</p>'+
    '<p>DM Sans and Barlow Condensed are distributed under the SIL Open Font License. The site software includes Hono and Zod under the MIT License. The respective notices accompany the files.</p>'+
    '<h2>Report a concern</h2><p>For a content correction or rights concern, send the page address, a description and your connection to the material to <strong>support@kwelq.com</strong>. Do not attach identity documents or private project files.</p>'+buttons(link('/privacy','Privacy'),link('/terms','Terms'))),
  '/terms':article('Terms of use','These terms cover browsing the four Kwelq sites. Updated 20 December 2026.',
    '<h2>Using the examples</h2><p>Service descriptions, code and guides are for information. Check an example against your own environment and permissions before using it. Respect the rights of authors and the licences that accompany third-party materials.</p>'+
    '<h2>Limits of the previews</h2><p>A draft does not request a quote, reserve a meeting, submit a job application, post a review or open a ticket. Do not enter real personal data, upload files, interfere with other visitors or try to bypass access controls.</p>'+
    '<h2>Orders and other services</h2><p>No purchase, subscription or service agreement is made here. For an existing purchase, consult the receipt and the original seller or payment provider for support and refund terms. These pages do not change existing agreements or mandatory consumer rights. External services set their own terms.</p>'+
    buttons(link(url('support','/orders'),'Existing order help ↗'),link('/contact','Contact Kwelq')))
`;
export function revision(base,m){
  const files=new Map();
  for(const [path,sha] of Object.entries(m.source)){
    const data=read(join(base,path));
    assert.equal(digest(data),sha);
    files.set(path,data);
  }
  const notices=read('kwelq-visual/THIRD-PARTY-NOTICES-15L.txt');
  assert.equal(digest(notices),pin);
  assert.ok(!notices.includes('*/'));
  files.set(notice,notices);
  function change(path,from,to){
    const before=files.get(path).toString();
    const after=before.replace(from,()=>to);
    assert.ok(before!==after,path);
    files.set(path,Buffer.from(after));
  }
  change('apps/build.mjs','const code=result.outputFiles[0].text;',`safe('${notice}');
  const notices=readFileSync('${notice}');
  if(sha(notices)!=='${pin}')throw Error('Incorrect dependency notices');
  const code='/*!\\n'+notices.toString('utf8')+'\\n*/\\n'+result.outputFiles[0].text;`);
  change('apps/agency/index.ts',/\r?\n {2}'\/contact':article[\s\S]*?(?=\r?\n};\r?\nexport default)/,policies.trimEnd());
  change('apps/agency/index.ts','in N3X, the gaming showcase at Kwelq Store','in the Kwelq Store showcase');
  change('apps/agency/index.ts','Company information','Legal information');
  change('apps/support/index.ts','Kwelq email and ticket submission are unavailable.','For website support, privacy or content questions, email <strong>support@kwelq.com</strong>. Ticket submission is closed.');
  change('apps/agency/theme.js',/\/\/ The public Worker renders this fieldset closed\.[\s\S]*$/,'');
  change('kwelq-visual/contact.mjs',/<h1>Agency support<\/h1>\s*<p>.*?<\/p>/,`<h1>Contact Kwelq</h1>
  <p>For website support, privacy requests and content corrections, email <strong>support@kwelq.com</strong>. Include the page address and a short description. Leave out passwords, payment details and private files.</p>
  <p>New project enquiries, applications and bookings are closed. For an existing purchase, see <a href="/support/orders">order help ↗</a>. Read our <a href="/agency/privacy">privacy notice</a> before writing.</p>`);
  change('kwelq-visual/contact.mjs',/ {4}<option>Asia\/Dhaka.*$/m,'    <option>UTC−05:00</option><option>UTC+01:00</option><option>UTC+05:30</option>');
  change('kwelq-visual/contact.mjs','New messages closed','Existing projects');
  change('kwelq-visual/developers.mjs',/<fieldset>/g,'<fieldset disabled>');
  change('kwelq-visual/developers.mjs','Preview with fictional details only.','This example is read-only.');
  change('kwelq-visual/developers.mjs','Kwelq Store · N3X gaming','Kwelq Store');
  const ui='apps/ui.ts';
  // Reuse the original Kwelq signature with the Store particle reveal.
  const [,path]=files.get('apps/identity.ts').toString().match(/translate\(436 181\)"><path fill="white" fill-rule="evenodd" d="([^"]+)"/);
  change(ui,/^const n3x = .*$/m,'const wordmark = \'<svg width="112" height="40" viewBox="0 0 125 45" aria-hidden="true"><g transform="scale(.268)"><path fill="currentColor" fill-rule="evenodd" d="'+path.replace(/\s+/g,' ')+'"/></g></svg>\';');
  change(ui,/^ {2}const symbol=.*\r?\n {4}/m,'  const symbol=');
  change(ui,'mark+n3x.replace','mark+wordmark.replace');
  change(ui,"'<small>'+esc(store.brand)+'</small>'","'<small>Store</small>'");
  change(ui,'Business enquiries','Contact Kwelq');
  change(ui,'Email delivery is unverified. Please keep private details out of messages.','For support, privacy and content questions. Please omit sensitive details.');
  change(ui,'N3X · Kwelq Store gaming showcase','Kwelq Store');
  change(ui,"$"+"{link(url('agency','/legal'),'Legal & company information')}",["Privacy","Legal","Terms","Contact"].map(title=>"$"+"{link(url('agency','/"+title.toLowerCase()+"'),'"+title+"')}").join(''));
  change('apps/site.css','.fine a{white-space:nowrap}', '.fine{flex-wrap:wrap;gap:12px 20px}.fine a{white-space:nowrap}.kq-contact strong{overflow-wrap:anywhere}');
  for(const [name,data] of files){
    if(/\.(css|ts|mjs|js)$/.test(name)&&name!=='apps/asset-policy.mjs'&&/\bN3X\b/.test(data.toString()))change(name,/\bN3X\b/g,'Kwelq Store');
  }
  return files;
}
