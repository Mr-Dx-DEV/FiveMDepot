import {publicMedia} from './public-media.mjs';
import { Hono } from 'hono';
import { z } from 'zod';
import { escapeHtml as esc } from '../worker/src/domain/sanitize';
import { article, cards, favicon, layout, link, plans, prose, search, url, type Article, type Site, type Pages } from './ui';
import { agencyRedirect } from './hosts.mjs';

export type Bindings = Pick<CloudflareBindings,'ASSETS'>;
type Extension = {
  paths:string[];
  search?:(q:string,hits:string[])=>Article;
  searchText?:(path:string)=>string;
  render:(request:Request,env:Bindings)=>Promise<Response|Article|null>;
};
const query=z.strictObject({q:z.string().trim().min(1).max(80)});
export const headers={
  'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
  'Permissions-Policy':'microphone=(), camera=(), geolocation=()',
};
export function site(id:Site, home:Article, pages:Pages, extra?:Extension) {
  const app = new Hono<{Bindings:Bindings}>();
  const sitemap=['/',...Object.keys(pages),...extra?.paths??[]].map(path=>'<url><loc>'+esc(url(id,path))+'</loc></url>').join('');
  app.onError((_,c)=>c.text('Page unavailable',503,headers));
  app.all('*',async c=>{
    for(const [k,v] of Object.entries(headers)) c.header(k,v);
    const req=c.req.raw;
    const u=new URL(req.url);
    const path=u.pathname;
    if(!['GET','HEAD'].includes(req.method)) return c.text('Method not allowed',405,{Allow:'GET, HEAD'});
    const alias=id==='agency' && agencyRedirect(req.url,req.method);
    if(alias) return c.redirect(alias.location,301);
    if(u.origin!==plans[id].origin) return c.text('Unknown host',404);
    if(path==='/index.html') return c.redirect('/',301);
    if(path==='/favicon.svg') return c.body(favicon(id),200,{'Content-Type':'image/svg+xml'});
    if(path==='/robots.txt') return c.text('User-agent: *\nDisallow: /\n');
    if(path==='/sitemap.xml') return c.body('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+sitemap+'</urlset>',200,{'Content-Type':'application/xml'});
    if(publicMedia[id].some(file=>'/'+file===path)||['/site.css','/site.js','/appearance.js'].includes(path)) {
      const asset=await c.env.ASSETS.fetch(new Request(url(id,path)));
      return asset.status===200 && asset.body?c.body(asset.body,200,{'Content-Type':asset.headers.get('content-type')!}):c.text('Missing asset',404);
    }
    if(u.searchParams.size && (u.searchParams.size!==new Set(u.searchParams.keys()).size || u.search.length>1500)) return c.text('Invalid query',400);
    if(path==='/search' && (id==='docs'||id==='support')){
      const parsed=query.safeParse(Object.fromEntries(u.searchParams));
      if(!parsed.success) return c.text('Enter a search term up to 80 characters.',400);
      const terms=parsed.data.q.toLowerCase().split(/\s+/);
      const hits=Object.entries(pages).flatMap(([path,p])=>{
        const heading=(path+' '+p.title).toLowerCase();
        const guide=extra?.searchText?.(path)??p.body.replace(/<[^>]*>/g,' ');
        const text=[heading,p.summary,guide].join(' ').toLowerCase();
        if(!terms.every(term=>text.includes(term)))return [];
        return [{path,weight:terms.filter(term=>heading.includes(term)).length}];
      }).sort((a,b)=>b.weight-a.weight).map(hit=>hit.path);
      if(extra?.search) return c.html(layout(id,path,extra.search(parsed.data.q,hits)));
      const body=search('Search again',parsed.data.q)+(hits.length?'<p role="status">'+hits.length+' matching article'+(hits.length===1?'':'s')+'</p>'+cards(pages,hits):
        '<p role="status">No matches. Try a shorter phrase or choose a help topic.</p><div class="actions">'+
        link('/agency','Agency enquiries')+link('/products','N3X product help')+link('/knowledge','Knowledge base')+'</div>');
      return c.html(layout(id,path,article('Search','Search results','<section class="wrap band support-results"><h1>Results for “'+esc(parsed.data.q)+'”</h1>'+body+'</section>')));
    }
    const page=Object.hasOwn(pages,path)?pages[path]:undefined;
    if(path==='/' || page) {
      if(u.search) return c.text('Invalid query',400);
      if(!page)return c.html(layout(id,path,home));
      const custom=id==='docs'||(id==='agency'&&path==='/contact');
      const label={agency:'Kwelq',store:'N3X',docs:'Documentation',support:'Support'}[id];
      return c.html(layout(id,path,custom?page:{...page,body:prose(label,page)}));
    }
    const result=await extra?.render(req,c.env);
    if(result instanceof Response) {
      const copy=new Headers(result.headers);
      for(const [k,v] of Object.entries(headers)) copy.set(k,v);
      return new Response(result.body,{status:result.status,headers:copy});
    }
    if(result) return c.html(layout(id,path,result));
    return c.html(layout(id,'/404',article('Page unavailable','Page unavailable','<div class="wrap copy"><h1>Page unavailable</h1>'+link('/','Back home →','button')+'</div>')),404);
  });
  return app;
}
