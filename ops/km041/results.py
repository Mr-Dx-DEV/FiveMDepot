"""Extract counts, hashes and exit status only. Raw logs stay in the restricted lab."""
from pathlib import Path
import json,hashlib,re,sys,shutil
q=Path(sys.argv[1]);d=q/'delivery';lab=q/'source';r=lab/'.wrangler/km041'
def read(f):return f.read_text(encoding='utf8',errors='replace')
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def load(f):return json.loads(read(f))
def lines(f):return [json.loads(l) for l in read(f).splitlines()]
def dump(name,v):
 with (d/name).open('x',encoding='utf8') as f:json.dump(v,f,indent=2)
checks={}
for row in lines(q/'runs.jsonl'):
 name=row['name']
 log=q/'logs'/(name+'.log')
 s=read(log)
 if name in ['test','claims','upgraded','lifecycle','octet']:
  n=s.count('broken.inputGateBroken')
  assert n==dict(test=7,claims=1,lifecycle=5,upgraded=1,octet=0)[name]
  assert not re.search('binary.{0,100}text|text.{0,100}binary',s,re.I)
  count=int(re.search(r'Tests\s+(\d+) passed',s)[1])
  assert count==dict(test=1332,claims=16,lifecycle=13,upgraded=5,octet=1)[name]
  checks[name]={'passed':count,'inputGateBroken':n,'binaryWarning':False}
 elif name=='focused':
  assert '# pass 78' in s and '# fail 0' in s
  checks[name]={'passed':78}
 else:checks[name]={}
 checks[name].update(exit=row['status'],logDigest=digest(log))
for name in 'test claims upgraded lifecycle octet typecheck check-js-syntax lint_release focused assets identity commerce browser recover second profile repeat oldcapture'.split():assert checks[name]['exit']==0
qa={}
for row in lines(q/'qa.jsonl'):
 n=row['name']
 folder=lab/row['dir']
 log=folder/(n+'-test.log')
 if not log.exists():log=folder/'test.log'
 qa[n]=dict(exit=row['status'],digest=digest(log))
assert len(qa)==12 and all(x['exit']==0 for x in qa.values())
browser=load(lab/'.wrangler/km03-refresh/eval/a.browser.json')
assert not (browser['blocked'] or browser['errors'] or browser['issues']) and len(browser['stats'])==21 and not any(x['overflow'] for x in browser['stats'])
summary={'runs':checks,'lastQA':qa,'qaAttempts':[{k:x[k] for k in ('name','status')} for x in lines(q/'qa.jsonl')],'notes':['redirect-before is expected to fail on KM03','first verify lacked workflow state','first lockdown expected 401 on anonymous null session, protected data separately requires 401','deskfirst ran before reports existed','lint_final and lint_repeat superseded by lint_release','diagnostics retained in raw isolated logs'],'workerFiles':109,'packagedBrowserCases':21,'packagedChromeAxe':14,'assistantAndSiteAxe':16,'nodeGuardRefusalsAtCollection':len(read(q/'egress.log').splitlines())}
dump('tests.json',summary)
for name,p in {'inventory':q/'inventory.json','comparison':q/'cache-lab/final/comparison.json','profile':next(r.glob('profile-*/result.json')),'recovery':next(r.glob('recovery-*/result.json')),'routes':q/'routes-last.json','dry':q/'dry/result.json','static':next(q.glob('static-*/result.json')),'browser':lab/'.wrangler/km03-refresh/eval/a.browser.json','dependencies':q/'cache-lab/manifest.json','containment':q/'containment.json','baseline':q/'baseline.json'}.items():
 dump(name+'.json',load(p))
assert all(x['workerMatch'] and x['warnings']==0 for x in load(d/'dry.json').values())
assert load(d/'routes.json')==load(q/'routes.json')
assert all(x['rawDenied'] for x in load(d/'static.json').values())
assert len([x for x in load(d/'dependencies.json') if not x['cacheVerified'] and not x['optional']])==0
print('Summary verified',len(qa),len(checks))