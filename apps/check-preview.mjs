// In-memory Access assertions for local verification. No live trust or network.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { Buffer } from 'node:buffer';

export async function checkPreview(createRuntime){
  const host='https://preview.kwelq.com';
  const get=(mf,url,options)=>mf.dispatchFetch(url,{redirect:'manual',...options});
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const issuer='https://synthetic-test.cloudflareaccess.com';
  const now=Math.floor(Date.now()/1000);
  const trust={issuer,audience:'fixture',reviewedAt:now-60,validUntil:now+600,
    keys:[{...publicKey.export({format:'jwk'}),kid:'local',alg:'RS256'}]};
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const fixture=overrides=>{
    const content=encode({kid:'local',alg:'RS256'})+'.'+encode({iss:issuer,aud:['fixture'],exp:now+60,iat:now-1,type:'app',sub:'test',...overrides});
    return {headers:{'Cf-Access-Jwt-Assertion':content+'.'+sign('sha256',Buffer.from(content),privateKey).toString('base64url')}};
  };
  for(const patch of [{validUntil:now-1},{reviewedAt:now+300},{validUntil:now+86400},
    {keys:[]},{keys:[...trust.keys,...trust.keys]},{validUntil:null},{unexpected:true}]){
    const denied=await createRuntime({ACCESS_TRUST:{...trust,...patch}});
    try{
      for(const path of ['/store/','/agency/site.js']){
        assert.equal((await get(denied,host+path,fixture())).status,403);
      }
    }finally{await denied.dispose();}
  }
  const mf=await createRuntime({ACCESS_TRUST:trust});
  try {
    for(const override of [{exp:now-1},{iss:'other'},{aud:['other']},{nbf:now+180},{type:'org'},
      {iat:now+120,exp:now+240},{iat:now-60,exp:now+86400},{sub:' '},{sub:'x'.repeat(181)}])
      assert.equal((await get(mf,host+'/store/',fixture(override))).status,403);
    assert.equal((await get(mf,host+'/',{headers:{'Cf-Access-Jwt-Assertion':'invalid'}})).status,403);
    for(const other of ['https://kwelq.com','https://admin.kwelq.com','https://alternate.invalid','http://preview.kwelq.com']){
      for(const path of ['/','/agency/site.js'])assert.equal((await get(mf,other+path,fixture())).status,403);
    }
    for(const path of ['/store/images/products/cayo-perico-bridge-1.webp','/store/images/articles/account-and-security.webp',
      '/store/inventory.json','/agency/admin','/support/api','/docs/.dev.vars',
      '/agency/owner.js','/agency/cv/1','/store/reviews','/support/tickets','/docs/assistant','/store/checkout']){
      assert.equal((await get(mf,host+path,fixture())).status,404);
    }
    assert.equal((await get(mf,host+'/support/contact',{...fixture(),method:'POST'})).status,405);
    for(const id of ['agency','store','docs','support']){
      const r=await get(mf,host+'/'+id+'/',fixture());
      assert.equal(r.status,200);
      const html=await r.text();
      assert.ok(html.includes('href="/'+id+'/site.css"'));
      assert.ok(html.includes('href="/support/"'));
      assert.ok(!/<a [^>]*href="https:\/\/(?:\w+\.)?kwelq\.com/.test(html));
      assert.equal((await get(mf,host+'/'+id+'/site.css',fixture())).status,200);
    }
  }finally{await mf.dispose();}
}
