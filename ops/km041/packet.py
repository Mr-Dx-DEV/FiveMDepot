"""Write a new review only. No recursive inclusion of labs or working trees."""
from pathlib import Path
import hashlib,json,zipfile,re,sys,shutil,subprocess
from intake import check,digest,tree,load
q=Path(sys.argv[1]).resolve()
lab=q/'source';d=q/'delivery';root=d/'review'
assert check()==load(d/'baseline.json')
tools=Path('ops/km041')
build=q/'cache-lab/final'
projection=lab/'.wrangler/km03-refresh/baseline/input'
assert tree(projection)==tree(lab/'.wrangler/km03-refresh/repeat/input')==load(tools/'approved.json')['files']
assert tree(build/'a')==tree(build/'b')
def aggregate(items):return hashlib.sha256((json.dumps(items,sort_keys=True,indent=2)+'\n').encode()).hexdigest()
assert aggregate(tree(build/'a'))==load(d/'comparison.json')['packages']
assert len(tree(build/'a'))==402
assert not root.exists()
root.mkdir()
def add(f,where):
 assert f.is_file() and not f.is_symlink() and f.stat().st_nlink==1
 p=root/where
 p.parent.mkdir(parents=True,exist_ok=True)
 assert not p.exists()
 shutil.copyfile(f,p)
def put(where,x):
 with (root/where).open('x',encoding='utf8',newline='\n') as f:json.dump(x,f,indent=2,sort_keys=True);f.write('\n')
for path in tree(projection):add(projection/path,'input/'+path)
for n in 'common.mjs guard.mjs access.source aliases.mjs gateway.source authority.mjs worker.source approved.json pack.mjs double.mjs verify-routes.mjs dry-run.mjs check.mjs wrangler-local.mjs ci.proposed.yml requirements.json'.split():
 assert digest(tools/n)==digest(lab/tools/n)
 add(tools/n,'tools/'+n)
for n in 'comparison dependencies profile recovery inventory routes dry static containment tests baseline browser dashboard managed findings'.split():add(d/(n+'.json'),'evidence/'+n+'.json')
for n in ['KM04.1.md','OWNER.md','REVERIFY.md','Findings.csv']:add(d/n,n)
for site in ['agency','store','docs','support','admin','preview']:
 for f in ['manifest.json','wrangler.jsonc']:add(build/'a'/site/f,'manifests/'+site+'/'+f)
put('evidence/packages.json',tree(build/'a'))
assert len(load(d/'managed.json')['checks'])==254 and not load(d/'managed.json')['issues']
assert load(d/'dashboard.json')['links']
assert digest(lab/'ops/km041/verify-routes.mjs')==digest(tools/'verify-routes.mjs')
add(Path('package-lock.json'),'package-lock.json')
p=load(Path('package.json'))
put('package.json',{k:p[k] for k in ['name','version','private','engines','dependencies','devDependencies']})
# Pin private harnesses by hash only. Do not convey administrative data.
helpers={n:digest(q/n) for n in ['test.cjs','offline.cjs','node22/node.exe']}
supplement=['km03-refresh/browser.cjs','preview-review/perf/node_modules/axe-core/axe.min.js','km02f1b/cache.json','km02f1b/catalogue.json','owner/kwelq-selection.json','km02h/reconciliation.json','km02h/acceptance.json']
for n in supplement:helpers[n]=digest(lab/'.wrangler'/n)
for n in ['km02h','km041']:
 for f in (lab/'.wrangler'/n).glob('*.cjs'):helpers[n+'/'+f.name]=digest(f)
 for sub in ['runtime','qa-runtime']:helpers[n+'/'+sub]=tree(lab/'.wrangler'/n/sub)
for n in ['km02f/node_modules','p3qa/node_modules/playwright-core']:
 helpers[n]=aggregate(tree(lab/'.wrangler'/n))
for folder in ['apps','worker','scripts','storefront-local']+[p.name for p in lab.glob('kwelq-*') if p.is_dir()]:
 helpers[folder]=aggregate(tree(lab/folder))
for name in ['baseline','repeat']:
 p=lab/'.wrangler/km03-refresh'/(name+'-projection.mjs')
 helpers[p.name]=digest(p)
for exe in ['ffmpeg.exe','ffprobe.exe']:helpers[exe]=digest(Path(shutil.which(exe)))
base=load(Path('.wrangler/km03-refresh/handoff/review/evidence/identity.json'))
tests='worker/test/workers/commerce-operations.test.ts'
assert digest(lab/tests)==digest(Path(tests))
identity=dict(version='KM04.1-local.1',status='unsigned local review',sourcePins=base['inputs'],previousTools=base['tools'],km041=tree(tools),packetTools=tree(root/'tools'),supplemental=helpers,changedTest={tests:digest(Path(tests))},prior=check(),input=aggregate(tree(projection)),packageTree=aggregate(tree(build/'a')),lock=digest(Path('package-lock.json')),sourcePackage=digest(Path('package.json')),node='22.24.0',python=sys.version.split()[0],previousFindings=digest(Path('../K10-lab-20261219/deliverables/Findings.csv')))
put('evidence/identity.json',identity)
m=tree(root)
for name in m:
 assert not re.search(r'(^|/)(\.env|\.wrangler|\.git|\.dev\.vars|owner\.key|node_modules|\.npmrc)|\.(pem|db|log|sqlite|sql|php|key|mp4|bak)$',name,re.I)
 data=(root/name).read_bytes()
 assert not re.search(rb'-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:sk_live_|gh[pousr]_|github_pat_|AKIA|AIza)[\w-]{14,}|\b[a-z]+://[^/\s:@"<>]{1,120}:[^/\s@"<>]{1,200}@',data,re.I),name
put('SHA256.json',m)
z=d/'review.zip'
with zipfile.ZipFile(z,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as a:
 for n in tree(root):
  info=zipfile.ZipInfo(n,(2026,12,19,0,0,0))
  info.compress_type=zipfile.ZIP_DEFLATED
  a.writestr(info,(root/n).read_bytes())
with zipfile.ZipFile(z) as a:
 assert a.testzip() is None and len(set(a.namelist()))==len(a.namelist())==len(m)+1
 assert {n:hashlib.sha256(a.read(n)).hexdigest() for n in a.namelist()}==tree(root)
 a.extractall(q/'cache-lab/recheck')
with (d/'review.sha256').open('x') as f:f.write(digest(z)+'  review.zip\n')
print(len(m)+1,digest(z))
