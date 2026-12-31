"""Verify only lock-referenced blobs. Never read npm config, credentials, or unrelated cache objects."""
from pathlib import Path
import json,base64,hashlib,sys,shutil
root=Path(sys.argv[1]); records=json.loads((root/'package-lock.json').read_bytes())['packages']
cache=Path(sys.argv[2])/'_cacache/content-v2/sha512'
out=Path(sys.argv[3]);out.mkdir()
report=[]
for path,item in records.items():
 if not path:continue
 assert item['resolved'].startswith('https://registry.npmjs.org/') and item['integrity'].startswith('sha512-')
 h=base64.b64decode(item['integrity'][7:],validate=True).hex()
 loc=Path(h[:2],h[2:4],h[4:])
 blob=cache/loc;installed=root/path/'package.json'
 if installed.exists():assert json.loads(installed.read_bytes())['version']==item['version']
 if blob.is_file():
  assert hashlib.sha512(blob.read_bytes()).hexdigest()==h
  copy=out/'cache/_cacache/content-v2/sha512'/loc
  copy.parent.mkdir(exist_ok=True,parents=True)
  if not copy.exists():shutil.copyfile(blob,copy)
 report.append(dict(path=path,url=item['resolved'],version=item['version'],sha512=h,optional=item.get('optional',False),installed=installed.exists(),cacheVerified=blob.is_file()))
(out/'manifest.json').write_text(json.dumps(report,indent=2))
for f in ['package.json','package-lock.json']:shutil.copyfile(root/f,out/f)
print(len(report),'locked',sum(x['cacheVerified'] for x in report),'verified blobs',sum(x['installed'] and not x['cacheVerified'] for x in report),'installed without blob')
