import agency from './agency';
import docs from './docs/public';
import store from './store/public';
import support from './support';
import { headers, type Bindings } from './site';
import { plans, url, type Site } from './ui';

const sites={agency,store,docs,support};
function mapped(id:Site,value:string) {
  if(value.startsWith('/')&&!value.startsWith('//')) return '/'+id+value;
  for(const [key,plan] of Object.entries(plans)){
    if(value.startsWith(plan.origin+'/')) return '/'+key+value.slice(plan.origin.length);
  }
  return value;
}
// Only called after Access verification or by the separate loopback adapter.
export async function route(request:Request,env:Bindings) {
  const u=new URL(request.url);
  const match=u.pathname.match(/^\/(agency|store|docs|support)(\/.*)?$/);
  if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers});
  if(!match) return new Response(null,{status:u.pathname==='/'?302:404,headers:{...headers,Location:'/agency/'}});
  const id=match[1] as Site;
  const path=match[2]??'/';
  const response=await sites[id].fetch(new Request(url(id,path)+u.search,{method:request.method}),env);
  const loc=response.headers.get('location');
  if(loc) return new Response(null,{status:response.status,headers:{...headers,Location:mapped(id,loc)}});
  if(!response.headers.get('content-type')?.startsWith('text/html')||request.method==='HEAD') return response;
  const rewrite=new HTMLRewriter();
  for(const [selector,key] of [['a','href'],['form','action'],['link[rel=stylesheet]','href'],['link[rel=icon]','href'],['link[rel=preload]','href'],['script','src'],['img','src']] as const) {
    rewrite.on(selector,{element(el){
      const value=el.getAttribute(key);
      if(value) el.setAttribute(key,mapped(id,value));
    }});
  }
  return rewrite.transform(response);
}
