import {games} from './categories.mjs';

// These are proposed destinations, never permission to index or publish.
// Only distinct, reviewed page types receive share and discovery metadata.
const agencyPages = new Set([
  'agency/', 'agency/about', 'agency/services', 'agency/services/ai',
  'agency/services/web', 'agency/services/cloud', 'agency/services/automation',
  'agency/services/games', 'agency/services/consulting', 'agency/blog',
  'agency/blog/repair-brief', 'agency/blog/workflows'
]);

export function metadata(d,key) {
  const agency = key.startsWith('agency/');
  const site = agency ? 'Kwelq' : 'N3X by Kwelq';
  const root = agency ? 'https://kwelq.com/' : 'https://store.kwelq.com/';
  const path = key.slice(key.indexOf('/')+1);
  const game = /^free\/([a-z0-9-]+)$/.exec(path)?.[1];
  const gamePage = !agency && Object.hasOwn(games,game);
  const home = path === '';
  const discover = agency ? agencyPages.has(key) : home || gamePage;
  const description = d.querySelector('meta[name=description]');
  if (key === 'agency/') {
    d.title = 'Web development, AI troubleshooting & automation | Kwelq';
    description.content = 'Explore Kwelq’s approach to web apps, AI troubleshooting and workflow automation. Walk through an example and prepare a project brief locally.';
  } else if (key === 'agency/contact') {
    d.title = 'Agency support & meetings | Kwelq';
    description.content = 'Plan a project discussion or find support guidance. New messages and meeting bookings are unavailable.';
  } else if (key === 'agency/quote') {
    d.title = 'Prepare a project enquiry | Kwelq';
    d.querySelector('main h1').textContent = 'Prepare a project enquiry';
    const crumb = d.querySelector('.crumb');
    crumb.lastChild.textContent = ' / Project enquiry';
  } else if (key === 'store/') {
    d.title = 'Game asset categories | N3X by Kwelq';
    description.content = 'Explore proposed game asset categories for FiveM, RedM, Minecraft and more. This preview has no products, purchases or downloads.';
  } else if (gamePage) {
    const [name,labels] = games[game];
    d.title = name+' asset categories | N3X by Kwelq';
    description.content = 'Preview '+name+' categories including '+labels.slice(0,3).join(', ')+'. No products are listed. Purchases and downloads are closed.';
  } else if (!agency) {
    d.title = d.querySelector('main h1').textContent.trim()+' preview | N3X by Kwelq';
  }
  for (const node of d.querySelectorAll('link[rel=canonical],meta[property^="og:"],script[type="application/ld+json"]')) node.remove();
  if (!discover) return;
  const url = root+path;
  const canonical = d.createElement('link');
  canonical.rel = 'canonical';
  canonical.href = url;
  d.head.append(canonical);
  const share = {title:d.title,description:description.content,site_name:site,type:'website',url};
  if (agency) {
    share.image = root+'social.png';
    share['image:alt'] = 'Kwelq · Technology agency';
  }
  for (const [name,value] of Object.entries(share)) {
    const meta = d.createElement('meta');
    meta.setAttribute('property','og:'+name);
    meta.setAttribute('content',value);
    d.head.append(meta);
  }
  const schema = {'@context':'https://schema.org'};
  if (home) {
    Object.assign(schema,{'@type':'WebSite',name:site,url,description:description.content});
  } else {
    const trail = [[site,root]];
    if (path.startsWith('services/')) trail.push(['Services',root+'services']);
    if (path.startsWith('blog/')) trail.push(['Blog & resources',root+'blog']);
    trail.push([d.querySelector('main h1').textContent.trim(),url]);
    schema['@type'] = 'BreadcrumbList';
    schema.itemListElement = trail.map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}));
  }
  const script = d.createElement('script');
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(schema).replaceAll('<','\\u003c');
  d.head.append(script);
}
