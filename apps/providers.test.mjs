import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packageRoutes } from './catalogue-review.mjs';
import { routeFor, serviceRoutes, freeRoutes, reviewedDestination } from './providers.ts';
import inventory from '../storefront-local/inventory.json' with {type:'json'};
import { freeResources } from '../storefront-local/free.ts';

test('all 29 fixed price assignments reserve Tebex and have no active destination',()=>{
  const routes=packageRoutes();
  assert.equal(routes.length,29);
  for(const p of inventory.categories.flatMap(g=>g.products)){
    const id='n3x-'+p.packageId;
    assert.deepEqual(routes.find(r=>r.id===id),{id,packageId:p.packageId,scope:'designated',
      provider:'tebex',cents:p.priceCents,currency:p.currency,availability:'unavailable',href:null});
    assert.deepEqual(routeFor(id),{provider:'unavailable',href:null});
  }
  const changed=JSON.parse(JSON.stringify(inventory));
  changed.categories[0].products[0].priceCents+=1;
  assert.throws(()=>packageRoutes(changed));
});
test('service, unknown and free items cannot create a hosted checkout',()=>{
  assert.equal(Object.keys(serviceRoutes).length,6);
  for(const [id,r] of Object.entries(serviceRoutes)){
    assert.equal(r.intended,id==='games'?'scope-review':'stripe');
    assert.equal(routeFor(id).provider,'unavailable');
  }
  for(const id of ['unknown','__proto__','constructor','stripe','n3x-0']) assert.deepEqual(routeFor(id),{provider:'unavailable',href:null});
  assert.deepEqual(Object.keys(freeRoutes),freeResources.map(r=>r.slug));
  for(const r of freeResources) assert.deepEqual(routeFor(r.slug),{provider:'free',href:null});
});
test('offline destination validation binds product, provider, scope, price, evidence and exact pin',()=>{
  const {id,packageId,cents,currency,provider,scope}=packageRoutes()[0];
  const item={id,packageId,cents,currency,provider,scope};
  const destination=inventory.categories[0].products[0].url;
  const record={item,destination,owner:'test-owner',reviewer:'test-review',seller:'test-seller',rights:'test-rights',
    eligibility:'test-eligibility',policies:'test-policies',delivery:'test-delivery',expires:'2026-01-02T00:00:00Z'};
  const pin={id,provider,destination};
  const now=Date.parse('2026-01-01T00:00:00Z');
  const check=(row=item,approvals=[record],pins=[pin])=>reviewedDestination(row,approvals,pins,now);
  assert.ok(check()===destination);
  for(const key of Object.keys(record)) assert.equal(check(item,[{...record,[key]:undefined}]),null);
  for(const change of [{cents:1},{currency:'EUR'},{provider:'stripe'},{scope:'software'},{packageId:'0'}])
    assert.equal(check({...item,...change}),null);
  assert.equal(check(item,[],[]),null);
  assert.equal(check(item,[record,record]),null);
  assert.equal(check(item,[record],[pin,pin]),null);
  assert.equal(check(item,[{...record,reviewer:record.owner}]),null);
  assert.equal(reviewedDestination(item,[record],[pin],Date.parse(record.expires)),null);
  for(const link of [destination+'?tracking=1',destination+'#x',destination+'0','https://example.invalid/','javascript:void(0)'])
    assert.equal(check(item,[{...record,destination:link}],[{...pin,destination:link}]),null);
  for(const scope of ['designated','cfx','software','unknown']){
    const other={id,provider:'stripe',scope,cents,currency};
    assert.equal(check(other,[{...record,item:other}],[{...pin,provider:'stripe'}]),null);
  }
});
