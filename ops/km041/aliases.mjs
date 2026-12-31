// Approved destinations only. Discard legacy query strings, including tracking and return URLs.
const mappings=new Map([
 ['/docs',['docs','/']],['/docs/product-details',['docs','/compatibility']],
 ['/compatibility',['support','/']],['/contact',['support','/']],['/support',['support','/']],
 ['/services',['agency','/services/games']],['/server-packs',['store','/c/server-packs']]
]);
export function destination(route,preview){
 const row=mappings.get(route.replace(/\/$/,''));
 if(!row)return null;
 const [site,path]=row;
 if(preview)return '/'+site+path;
 return ({agency:'https://kwelq.com',docs:'https://docs.kwelq.com',support:'https://support.kwelq.com',store:''})[site]+path;
}
