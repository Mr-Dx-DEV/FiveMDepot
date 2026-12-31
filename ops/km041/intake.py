"""Read-only input checks for KM04.1. Run with Python 3.12+ at the project root."""
from pathlib import Path
from hashlib import sha256
import json,zipfile,sys
def digest(p):return sha256(p.read_bytes()).hexdigest()
def load(p):return json.loads(p.read_bytes())
def tree(d):
 result={}
 for p in sorted(d.rglob('*')):
  assert not p.is_symlink() and not p.is_junction()
  if p.is_file():result[p.relative_to(d).as_posix()]=digest(p)
 return result
def check():
 h=Path('.wrangler/km03-refresh')
 z=h/'handoff/review.zip'
 assert digest(z)=='37f1ca06f5ddc73e82e4685030e5572e67fd9ab1ca3af3d0bc382e4173803d57'
 with zipfile.ZipFile(z) as arc:
  assert arc.testzip() is None and len(set(arc.namelist()))==len(arc.namelist())==208
  assert tree(h/'handoff/review')=={k:sha256(arc.read(k)).hexdigest() for k in arc.namelist()}
 original=tree(h/'sealed/a')
 assert original==tree(h/'sealed/b') and len(original)==402
 pin=sha256((json.dumps(original,sort_keys=True,indent=2)+'\n').encode()).hexdigest()
 assert pin=='b7a4e5914967103fda3c105d47260d691a623e5f7f3871a28c18657df33939e1'
 q=Path('../K10-lab-20261219')
 assert digest(q/'KM04-preliminary.zip')=='ae1d047f638a3a8de4db176fdb2325a2a329f437127ec2697d99def1f3f370e4'
 with zipfile.ZipFile(q/'KM04-preliminary.zip') as arc:
  assert all(digest(q/'deliverables'/k)==sha256(arc.read(k)).hexdigest() for k in arc.namelist())
 i=load(h/'handoff/review/evidence/identity.json')
 for k,v in i['tools'].items():assert digest(Path('ops/refresh')/k)==v,k
 for k,v in i['inputs'].items():assert digest(Path(k))==v,k
 accepted=load(Path('.wrangler/km02h/acceptance.json'))
 for k,v in accepted.items():assert digest(Path(k))==v,k
 m=Path('.wrangler/km03-local')
 for k,v in load(m/'local-record.json')['record']['files'].items():assert digest(Path(k))==v,k
 for k,v in load(m/'containment-Ad57uQ/summary.json')['replacements'].items():assert digest(m/'containment-Ad57uQ'/k)==v['after']
 return dict(review=digest(z),count=len(original),aggregate=pin,km04=digest(q/'KM04-preliminary.zip'),h=len(accepted),source=len(i['inputs']),baselineTools=len(i['tools']))
if __name__=='__main__':
 result=check()
 with open(sys.argv[1],'x') as f:json.dump(result,f,indent=2)
 print(result)
