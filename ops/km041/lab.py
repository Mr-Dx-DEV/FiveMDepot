from pathlib import Path
import shutil, re,sys, subprocess, json
repo=Path.cwd()
dest=Path(sys.argv[1]).resolve()
assert (dest/'baseline.json').is_file() and not (dest/'source').exists()
lab=dest/'source'
for d in ['source','logs','tmp','home','home/appdata','cache']:(dest/d).mkdir()
def clone(src,target):
 shutil.copytree(src,target,ignore=shutil.ignore_patterns('.env*','.dev.vars*','*.key','*.pem','.git','.cache','.vite','.wrangler','*.log','coverage'),symlinks=True)
clone(repo/'.wrangler/32b/node22',dest/'node22')
for d in ['node_modules','worker','scripts','ops','apps','storefront-local']+[p.name for p in repo.glob('kwelq-*') if p.is_dir()]:
 clone(repo/d,lab/d)
for p in ['package.json','package-lock.json','wrangler.jsonc','tsconfig.json','tsconfig.node.json','eslint.config.mjs','vitest.config.ts','.node-version']:
 shutil.copyfile(repo/p,lab/p)
assets=json.loads(subprocess.check_output([str(dest/'node22/node.exe'),'-e',"import('./scripts/asset-policy.mjs').then(m=>console.log(JSON.stringify([...m.LOCAL_IDENTITY,...m.PUBLIC_FILES])))"],cwd=lab))
def cp(name):
 p=repo/name;q=lab/name
 assert not p.is_symlink() and not p.is_junction()
 if p.is_dir():shutil.copytree(p,q,ignore=shutil.ignore_patterns('.env*','*.key','.dev.vars*','*.log','.wrangler','*.pem'),dirs_exist_ok=True)
 else:q.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,q)
for n in assets+['.git/HEAD','.gitignore','js/account.js']:cp(n)
for n in ['refs','objects']:(lab/'.git'/n).mkdir(exist_ok=True)
sql=(repo/'database.sql').read_bytes()
assert not re.search(rb'default admin|INSERT\s+(?:IGNORE\s+)?INTO\s+.?users\b|\$2[aby]\$\d{2}\$',sql,re.I)
assert not re.search(rb'INSERT\s+(?:IGNORE\s+)?INTO\s+.?(orders|payments|customers)\b',sql,re.I)
cp('database.sql')
for n in ['km02f1b/cache.json','km02h/qa-runtime','km02f/node_modules','km02g/qa-runtime','km02f2/qa-runtime','km02h/runtime','km02h/acceptance.json','km02h/routes.json','km02h/reconciliation.json','km02e/paths.json','km02e1/repos.json','km02e1/media.json','km02e2/results.json','owner/kwelq-selection.json','selection/verified.json','selection/inspection','km02f1b/catalogue.json','km03-local/packages-W5BFJx','km03-refresh/browser.cjs','p3qa/node_modules/playwright-core','preview-review/perf/node_modules/axe-core/axe.min.js']:
 if (repo/'.wrangler'/n).exists():cp('.wrangler/'+n)
for file in (repo/'.wrangler/selection').glob('history-*.json'):cp(file.relative_to(repo))
for folder in ['km02g','km02f1b','km02f2','km02h']:
 for name in ['controls.json','qa-controls.json']:
  f=repo/'.wrangler'/folder/name
  if f.is_file():cp(f.relative_to(repo))
(lab/'.wrangler/km03-refresh/eval').mkdir(exist_ok=True)
print('Isolated supporting files prepared')
for t in ['roles','security','boundaries','control-center','workflow','hide','special','kinds','ux','accessibility','verify','admin']:
 cp('.wrangler/km02h/'+t+'.cjs')
for n in ['offline.cjs','test.cjs']:
 shutil.copyfile(repo/'../K10-lab-20261219'/n,dest/n)
for name in ['chrome','qa']:
 (dest/name).mkdir()
print('Staged at',dest)
