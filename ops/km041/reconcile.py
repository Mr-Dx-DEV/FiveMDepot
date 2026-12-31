import re,hashlib,json,zipfile,collections
from pathlib import Path
P=Path('../FiveMDepot')
r=Path('source')
z=P/'.wrangler/km03-refresh/handoff/review'
f=r/'.wrangler'
def js(p):return json.loads(p.read_text(encoding='utf8'))
def h(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def vals(k,t):return [str(x[k]) for x in t]
def group(k,t):return dict(collections.Counter(vals(k,t)))
a=js(f/'km02h/reconciliation.json')
base=js(f/'km02h/acceptance.json')
assert all((P/k).is_file() and h(P/k)==v for k,v in base.items())
with zipfile.ZipFile(P/'.wrangler/km02h/km02h-source.zip') as history:
 assert history.testzip()==None
 for name in history.namelist():assert hashlib.sha256(history.read(name)).hexdigest()==base[name]
i=js(z/'evidence/identity.json')
matched={k:h(P/k)==v for k,v in i['inputs'].items()}
assert all(matched.values())
tools={k:h(P/'ops/refresh'/k)==v for k,v in i['tools'].items()}
assert all(tools.values())
old=P/'.wrangler/km03-local/review-uAqL0u'
assert h(old/'checkpoint.zip')==i['preserved']['archive'] and h(old/'manifest.json')==i['preserved']['manifest']
assert h(f/'km02h/acceptance.json')==i['priorInputIndex']
assert h(P/'.wrangler/km03-refresh/handoff/review.zip')=='37f1ca06f5ddc73e82e4685030e5572e67fd9ab1ca3af3d0bc382e4173803d57'
x=f/'km03-refresh/baseline/input'
def hashes(d):return {p.relative_to(d).as_posix():h(p) for p in d.rglob('*') if p.is_file()}
assert hashes(x)==hashes(z/'input')==js(r/'ops/refresh/approved.json')['files']
mapping=js(x/'files.json')
pages={k:(x/'objects'/v['hash']).read_text(encoding='utf8') for k,v in mapping.items() if v['mime']=='text/html' and not k.startswith('admin/')}
assert all(h(x/'objects'/v['hash'])==v['hash'] for v in mapping.values())
for m in js(r/'apps/media.json'):
 for s in m['sites']:assert mapping[s+'/'+m['file']]['hash']==m['sha256']
owner=js(f/'owner/kwelq-selection.json')['repositories']
remote=js(f/'selection/verified.json')['remote']
assert len(owner)==len(remote)==len(set(vals('id',owner)))==72
assert set(vals('id',owner))==set(vals('id',remote))==set(vals('id',a['owners']))
assert all(x['visibility']=='public' and x['owner']=='Mr-Dx-DEV' for x in remote)
for row in owner:
 y=next(y for y in a['owners'] if str(y['id'])==str(row['id']))
 assert y['site']==(row['site'] if row['keep'] else 'Excluded')
assert group('site',a['owners'])==i['counts']['owner']
private=[v['name'] for v in js(f/'km02e1/repos.json')['rows'] if v['private']]
assert len(private)==19
assert not set(private).intersection(vals('name',owner))
community=a['community']
c=js(f/'km02f1b/catalogue.json')['items']
assert set(c)==set(vals('id',community))
assert group('status',community)==i['counts']['community']
active=[x for x in community if x['status']=='Active']
assert len(set(vals('canonical',active)))==len(active)==52
for row in active:
 assert row['url'].startswith('https://github.com/') and row['url'] in pages['store/free/resource/'+str(row['id'])]
 assert not c[str(row['id'])]['archived'] and not c[str(row['id'])]['disabled']
prices=[v for item in js(r/'storefront-local/inventory.json')['categories'] for v in item['products']]
assert len(set(vals('packageId',prices)))==len(prices)==len(a['packages'])==29
for item,review in zip(prices,a['packages']):
 assert str(item['packageId'])==str(review['id']) and item['currency']=='USD'
 assert f"{item['priceCents']//100}.{item['priceCents']%100:02d} USD"==review['price']
 assert item['rights']==review['status']=='pending-owner-verification'
public=f/'km03-refresh/eval/a'
body=b'\n'.join(p.read_bytes() for d in ['store','docs','agency','support','preview'] for p in (public/d).rglob('*') if p.suffix in ['.bin'] or p.name=='worker.mjs').lower()
def count(terms):return sum(t.lower().encode() in body for t in terms)
screen=dict(heldRoutes=count(['/free/resource/'+str(v['id']) for v in community if v['status']!='Active']),privateRepoURLs=count(['github.com/Mr-Dx-DEV/'+name for name in private]),ownerExcluded=count(['github.com/Mr-Dx-DEV/'+x['name'] for x in owner if not x['keep']]),paidLinks=count([v['url'] for v in prices]),paidIDs=count(vals('packageId',prices)),markers=count(['owner.key','/api/command','.dev.vars','__N3X_DRAFTS__','review-demo','synthetic review','BEGIN PRIVATE KEY','"aggregateRating"','/images/products/','/images/articles/']))
pins=[x for x in a['owners'] if x['status']=='Approved pin only']
assert len(pins)==2
result=dict(HHashes=len(base),inputPins=len(matched),toolPins=len(tools),oldChecks=True,logicalPaths=len(mapping),projectionFiles=len(hashes(x)),approvedMedia=len(js(r/'apps/media.json')),owner=group('site',a['owners']),privateExcluded=len(private),pins=vals('name',pins),community=group('status',community),licenses=group('license',active),Tebex={'count':len(prices),'allMatched':True,'currency':'USD','hold':True},screen=screen)
assert sum(screen.values())==0
prior=hashes(P/'.wrangler/km03-refresh/sealed/a')
new=hashes(public)
assert set(prior)==set(new)
delta=[k for k in new if new[k]!=prior[k]]
assert not any(n.endswith('.bin') for n in delta)
result.update(unchangedAssets=sum(n.endswith('.bin') for n in new),changes=delta,pricesDigest=hashlib.sha256(json.dumps([[v['packageId'],v['currency'],v['priceCents']] for v in prices]).encode()).hexdigest())
with open('inventory.json','x') as out:json.dump(result,out,indent=2)
print('Checks complete',screen)